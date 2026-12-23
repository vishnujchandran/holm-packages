"""Prepare a fresh, untracked archive for an opt-in member build; never edit a checkout.

Usage: python3 holm/workspace/prepare.py NEW_DIRECTORY
Then install/build with the pinned Yarn from that archive's root.
"""
from pathlib import Path
import subprocess
import sys
import tarfile

root = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1]).resolve()
if out.is_relative_to(root):
    sys.exit('Choose a new build directory outside the repository')
out.mkdir(exist_ok=False)
with subprocess.Popen(['git', '-C', str(root), 'archive', 'HEAD'], stdout=subprocess.PIPE) as proc:
    with tarfile.open(fileobj=proc.stdout, mode='r|') as archive:
        archive.extractall(out, filter='data')
    if proc.wait() != 0:
        sys.exit('Could not export upstream tree')

def replace(file, old, new):
    p = out / file
    source = p.read_text()
    if source.count(old) != 1:
        sys.exit(f'Review the member adapter against updated upstream {file}')
    p.write_text(source.replace(old, new))

client = 'packages/desktop-client/src/'
core = 'packages/loot-core/src/'
replace(client + 'browser-preload.js', 'const storageBackend = resolveStorageBackend();', '''const workspace = document.querySelector('meta[name="workspace-binding"]')?.content;
if (!/^[a-f0-9]{64}$/.test(workspace || '')) throw new Error('Missing workspace session');
const storageBackend = 'memory-idb';''')
replace(client + 'browser-preload.js', '    storageBackend,', '    storageBackend,\n    workspace,')
replace(client + 'browser-preload.js', "{ name: 'actual-backend' }", "{ name: 'actual-backend-' + workspace }")
replace(core + 'platform/client/browser-preload/start.ts', '  storageBackend?: StorageBackend;', '  storageBackend?: StorageBackend;\n  workspace?: string;')
replace(client + 'browser-server.js', "const storageBackend = msg.storageBackend ?? 'opfs';", '''const session = await fetch('/api/workspace-session', { cache: 'no-store', redirect: 'error' });
        if (!session.ok || !/^[a-f0-9]{64}$/.test(msg.workspace || '') || (await session.json()).binding !== msg.workspace) {
          throw new Error('Workspace session changed');
        }
        self.__memberWorkspace = msg.workspace;
        const storageBackend = 'memory-idb';''')
# A worker cannot open even the IndexedDB preferences before verifying its
# session. The legacy migration probe must also never look up guest files.
module = out / core / 'platform/server/member-workspace.ts'
module.write_text('''export function workspaceScope(): string {
  const scope = (globalThis as typeof globalThis & { __memberWorkspace?: string }).__memberWorkspace;
  if (!scope || !/^[0-9a-f]{64}$/.test(scope)) throw new Error('Missing workspace session');
  return 'member-' + scope;
}
''')
for file,old,new in [
    ('indexeddb/index.ts', "indexedDB.open('actual', dbVersion)", 'indexedDB.open(workspaceScope(), dbVersion)'),
    ('sqlite/storage/paths.ts', 'return pathToId(path);', "return workspaceScope() + ':' + pathToId(path);"),
    ('sqlite/storage/locks.ts', "return 'actual-budget:' +", "return workspaceScope() + ':budget:' +"),
]:
    name = core + 'platform/server/' + file
    replace(name, old, new)
    p = out / name
    p.write_text("import { workspaceScope } from '#platform/server/member-workspace';\n" + p.read_text())
# Bind Actual's native snapshot and protobuf clients to this origin and the
# scope verified by the worker, not to an old saved server URL or bearer token.
replace(core + 'server/main.ts', "  const url = await asyncStorage.getItem('server-url');", """  const url = self.location.origin;
  const scope = (globalThis as typeof globalThis & { __memberWorkspace: string }).__memberWorkspace;
  await asyncStorage.multiSet([['user-token', scope], ['server-url', url], ['did-bootstrap', true]]);
""")
replace(core + 'server/sync/index.ts', '4 * 1024 * 1024;', '768 * 1024;')
replace(core + 'server/sync/index.ts', 'if (size > 0 && size + msgSize > SYNC_BATCH_MAX_BYTES) {', 'if (batches[batches.length - 1].length >= 64 || (size > 0 && size + msgSize > SYNC_BATCH_MAX_BYTES)) {')
# Prevent changing the member build's origin/backend from the normal settings.
replace(core + 'server/main.ts', "handlers['set-server-url'] = async function ({ url, validate = true }) {", "handlers['set-server-url'] = async function ({ url, validate = true }) {\n  if (url !== self.location.origin) return { error: 'Account server cannot be changed' };")
# Hosted account control replaces the upstream server-account dropdown.
(out / client / 'components/LoggedInUser.tsx').write_text('export function LoggedInUser(_props: { hideIfNoServer?: boolean; style?: object } = {}) { return null; }\n')
# Budget-specific report drafts in sessionStorage otherwise survive logout in
# the same tab. Namespace only Actual's report keys; never clear guest data.
reports = out / client / 'components/reports'
(reports / 'workspace-session.ts').write_text('''const scope = document.querySelector<HTMLMetaElement>('meta[name="workspace-binding"]')?.content;
if (!scope || !/^[0-9a-f]{64}$/.test(scope)) throw new Error('Missing workspace session');
const prefix = 'member:' + scope + ':';
export const reportStorage = {
  getItem: (key: string) => sessionStorage.getItem(prefix + key),
  setItem: (key: string, value: string) => sessionStorage.setItem(prefix + key, value),
  get report() { return sessionStorage.getItem(prefix + 'report'); },
  clear() { for (const key of ['url', 'prevUrl', 'report']) sessionStorage.removeItem(prefix + key); },
};
''')
for file in ['Overview.tsx', 'setSessionReport.ts', 'reports/CustomReport.tsx']:
    p = reports / file
    source = p.read_text()
    if 'sessionStorage' not in source: sys.exit('Review report storage in ' + file)
    rel = '../' if '/' in file else './'
    p.write_text(f"import {{ reportStorage }} from '{rel}workspace-session';\n" + source.replace('sessionStorage', 'reportStorage'))
# Login always lands on the file manager. Ordinary reloads of an open budget
# can still resume it; visiting Files never changes the saved selection.
replace(client + 'components/App.tsx', "const budgetId = await send('get-last-opened-backup');", "const budgetId = window.location.pathname === '/files' ? null : await send('get-last-opened-backup');")
# A small Holm-only sidebar affordance makes it obvious how to get back to the
# Files picker without relying on the logo-only Switch file control.
sidebar = client + 'components/sidebar/SidebarHeader.tsx'
replace(sidebar, "import { useDispatch } from '#redux';", "import { useDispatch } from '#redux';\nimport { useNavigate } from '#hooks/useNavigate';")
replace(sidebar, "  const dispatch = useDispatch();\n  const [isEditingName, setIsEditingName] = useState(false);", "  const dispatch = useDispatch();\n  const navigate = useNavigate();\n  const [isEditingName, setIsEditingName] = useState(false);")
replace(sidebar, '''      <View style={{ position: 'relative', minWidth: 0, flex: 1 }}>
        <SidebarBudgetName
          isEditing={isEditingName}
          onEditingChange={setIsEditingName}
        />
        <View style={{ visibility: isEditingName ? 'hidden' : undefined }}>
          <SyncStatusLine />
        </View>
      </View>''', '''      <View style={{ position: 'relative', minWidth: 0, flex: 1 }}>
        <SidebarBudgetName
          isEditing={isEditingName}
          onEditingChange={setIsEditingName}
        />
        <View style={{ visibility: isEditingName ? 'hidden' : undefined }}>
          <SyncStatusLine />
        </View>
      </View>
      {!isEditingName && (
        <Button
          variant="bare"
          aria-label={t('Open files')}
          className={css({
            color: theme.sidebarItemText,
            fontSize: 12,
            fontWeight: 600,
            backgroundColor: 'transparent',
            '&[data-hovered], &[data-focus-visible]': {
              backgroundColor: theme.sidebarControlBackground,
            },
          })}
          style={{ padding: `${spacing.xs}px ${spacing.sm}px`, flexShrink: 0 }}
          onPress={() => {
            window.history.replaceState(window.history.state, '', '/files');
            navigate('/files', { replace: true });
            void dispatch(closeBudget());
          }}
        >
          {t('Files')}
        </Button>
      )}''')
manager = client + 'components/manager/ManagementApp.tsx'
replace(manager, "import { WelcomeScreen } from './WelcomeScreen';\n", '')
replace(manager, '''                {files && files.length > 0 ? (
                  <Route path="/" element={<BudgetFileSelection />} />
                ) : (
                  <Route path="/" element={<WelcomeScreen />} />
                )}''', '''                <Route path="/" element={<BudgetFileSelection />} />
                <Route path="/files" element={<BudgetFileSelection />} />''')

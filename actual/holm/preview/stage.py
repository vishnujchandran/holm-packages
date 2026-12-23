"""Stage an existing Actual browser build into a NEW directory outside the checkout."""
import hashlib
import json
import re
import runpy
import shutil
import sys
from pathlib import Path

root = (Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(__file__).resolve().parents[2])
client = root / 'packages/desktop-client'
build = client / 'build'
out = Path(sys.argv[1]).resolve()
if out.is_relative_to(root) or not (build / 'index.html').is_file():
    sys.exit('Build Actual first; select a new output directory outside the repository')
out.mkdir(exist_ok=False)
web = out / 'web'
for source in build.rglob('*'):
    rel = source.relative_to(build)
    if any(p.startswith('.') for p in rel.parts) or source.name in {'_headers', '_redirects'} or source.suffix == '.map':
        continue
    if source.is_symlink():
        sys.exit(f'Refusing symlink: {rel}')
    if source.is_file():
        target = web / rel
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(source, target)
src = Path(__file__).parent
shutil.copyfile(src / 'holm.json', out / 'holm.json')
shutil.copyfile(src / 'holm.symbol.svg', out / 'holm.symbol.svg')
shutil.copytree(src / 'api', out / 'api')
# Only the welcome page may be served without checking a session.
def revision(contents):
    return hashlib.sha256(contents).hexdigest()[:20]

assets = []
for ext in ['css', 'js']:
    data = (src / f'account.{ext}').read_bytes()
    name = f'holm-account.{revision(data)}.{ext}'
    (web / name).write_bytes(data)
    assets.append(name)
index = web / 'index.html'
manifest = {
    'name': 'Actual Budget', 'short_name': 'Actual',
    'description': 'A personal envelope budgeting app.',
    'start_url': '/', 'scope': '/', 'display': 'standalone',
    'background_color': '#ffffff', 'theme_color': '#7300c3', 'lang': 'en',
    'icons': [
        {'src': '/apple-touch-icon.png', 'sizes': '180x180', 'type': 'image/png'},
        {'src': '/favicon-32x32.png', 'sizes': '32x32', 'type': 'image/png'},
        {'src': '/favicon-16x16.png', 'sizes': '16x16', 'type': 'image/png'},
        {'src': '/favicon.svg', 'sizes': 'any', 'type': 'image/svg+xml'},
        {'src': '/icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
        {'src': '/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
        {'src': '/icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
manifest_text = json.dumps(manifest, separators=(',', ':')) + '\n'
(web / 'manifest.webmanifest').write_text(manifest_text)
(web / 'site.webmanifest').write_text(manifest_text)
html = index.read_text()
if html.count('</body>') != 1:
    sys.exit('Unexpected upstream HTML shell')
if '</head>' not in html:
    sys.exit('Unexpected upstream head')
html = html.replace('</head>', '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png"></head>')
html = html.replace('</body>', (src / 'account.html').read_text() + f'<link rel="stylesheet" href="/{assets[0]}"><script type="module" src="/{assets[1]}"></script></body>')
(out / 'api/workspace.html').write_text(html)
stage_share_card = runpy.run_path(str(src.parent / 'social/share_card.py'))['stage_share_card']
welcome = stage_share_card(out, src / 'welcome.html')
icon_links = '<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=actual"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=actual"><link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=actual"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=actual">'
welcome = welcome.replace('<link rel="icon" href="/favicon.ico">', icon_links + '<link rel="icon" href="/favicon.ico?v=actual">')
welcome = welcome.replace('</head>', '</head>' if 'rel="manifest"' in welcome else icon_links + '</head>')
# An exact web/index.html bypasses the Fetch handler. Serve the guest page
# from api/welcome.html so / can also redirect existing sessions to /files.
index.unlink()
(out / 'api/welcome.html').write_text(welcome)
page_headers = json.loads((src / 'holm.json').read_text())['web']['headers'][0]['set']
(out / 'api/page-headers.json').write_text(json.dumps(page_headers))
shutil.copyfile(src / 'network-navigation.js', web / 'sw.js')
shutil.copyfile(root / 'LICENSE.txt', web / 'LICENSE.txt')

# Include notices from dependencies in the two upstream bundle reports as well
# as copied fonts, SQLite assets, runtime helpers and the generated PWA worker.
packages = set()
for report in ['web', 'loot-core']:
    stats = json.loads((client / f'build-stats/{report}-stats.json').read_text())
    for entry in stats['nodeMetas'].values():
        for m in re.finditer(r'((?:[^\x00?]*?/)?node_modules/(?:@[\w.-]+/)?[\w.-]+)(?=/)', entry['id']):
            folder = Path(m[1].lstrip('\x00'))
            if folder.is_relative_to(root) and folder.is_dir():
                packages.add(folder)
modules = root / 'node_modules'
for pattern in ['workbox-*', '@fontsource*/inter', '@fontsource*/redacted-script', '@sqlite.org/sqlite-wasm', '@jlongster/sql.js', '@oxc-project/runtime']:
    packages.update(modules.glob(pattern))
with (web / 'THIRD-PARTY-NOTICES.txt').open('x') as notices:
    notices.write('Actual Budget: https://github.com/actualbudget/actual — see LICENSE.txt.\n')
    for folder in sorted(packages):
        manifest = folder / 'package.json'
        if not manifest.is_file():
            continue
        meta = json.loads(manifest.read_text())
        notices.write(f'\n{meta.get("name")} {meta.get("version")} — {meta.get("license", "see package terms")}\n')
        for path in sorted(folder.iterdir()):
            if path.is_file() and re.match(r'^(licen[sc]e|copying|notice|copyright)(?:$|[.-])', path.name, re.I):
                notices.write(path.read_text(errors='replace') + '\n')

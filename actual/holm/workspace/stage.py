"""Stage a member-scoped build, refusing the unmodified upstream client."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

src = Path(__file__).resolve().parent
root = src.parents[1]
archive, out = (Path(arg).resolve() for arg in sys.argv[1:])
workers = list((archive / 'packages/desktop-client/build/static/js').glob('browser-server.*.js'))
if len(workers) != 1 or 'Workspace session changed' not in workers[0].read_text():
    sys.exit('Refusing an unscoped browser build')
subprocess.run([sys.executable, str(src.parent / 'preview/stage.py'), str(out), str(archive)], check=True)
shell = out / 'api/workspace.html'
html = shell.read_text().replace('<head>', '<head><meta name="workspace-binding" content="{{workspace-binding}}"><script src="/workspace-guard.js"></script>')
if html.count('{{workspace-binding}}') != 1: sys.exit('Unexpected workspace shell')
shell.write_text(html)
shutil.copyfile(src / 'guard.js', out / 'web/workspace-guard.js')
config = json.loads((out / 'holm.json').read_text())
config['ds'] = {'indexes': {'budgetSnapshots': ['fileId'], 'syncClocks': ['groupId'], 'syncMessages': ['groupId', 'stamp']}, 'search': {'exclude': ['budgetSnapshots', 'syncClocks', 'syncMessages']}}
(out / 'holm.json').write_text(json.dumps(config, indent=2) + '\n')
subprocess.run([str(root / 'node_modules/.bin/esbuild'), str(src / 'main.ts'), '--bundle', '--format=esm', '--platform=browser', '--outfile=' + str(out / 'api/main.js')], check=True)

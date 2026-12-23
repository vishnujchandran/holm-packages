"""Stage only approved sign-in preview files, never the budgeting bundle."""
import json
import runpy
import shutil
import sys
from pathlib import Path

src = Path(__file__).resolve().parent
root = src.parents[1]
out = Path(sys.argv[1]).resolve()
if out.is_relative_to(root):
    sys.exit('Choose a new directory outside the checkout')
out.mkdir(exist_ok=False)
(out / 'web').mkdir()
(out / 'api').mkdir()
preview = src.parent / 'preview'
config = json.loads((preview / 'holm.json').read_text())
config['description'] = 'Sign-in preview for Actual Budget by James Long and the Actual Budget contributors.'
config['web']['headers'][0]['set']['Content-Security-Policy'] = "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"
(out / 'holm.json').write_text(json.dumps(config, indent=2) + '\n')
stage_share_card = runpy.run_path(str(src.parent / 'social/share_card.py'))['stage_share_card']
(out / 'web/index.html').write_text(stage_share_card(out, preview / 'welcome.html'))
for path, dest in [(preview / 'network-navigation.js', 'web/sw.js'), (root / 'LICENSE.txt', 'web/LICENSE.txt')]:
    shutil.copyfile(path, out / dest)
for name in ['favicon.ico', 'apple-touch-icon.png']:
    shutil.copyfile(root / 'packages/desktop-client/public' / name, out / 'web' / name)
for name in ['confirmation.js', 'confirmed.css']:
    shutil.copyfile(src / name, out / 'web' / name)
for name in ['main.js', 'confirmed.html']:
    shutil.copyfile(src / 'api' / name, out / 'api' / name)

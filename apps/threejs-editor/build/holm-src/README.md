# three.js Editor for Holm

This is a Holm App Spec v1 package for the upstream three.js Editor.

- Upstream repository: <https://github.com/mrdoob/three.js>
- Pinned upstream commit: `ea24abbcb6bccaa9ffcfa053a469b460f10a5567`
- License: MIT, Copyright © 2010-2026 three.js authors. See `LICENSE.threejs` in the built package.
- This adapter is not endorsed by the three.js authors.

## Scope

The browser runs the normal three.js Editor. The adapter does not port the three.js library or add a new editor. The intended visible difference is the Holm account control in the top bar.

Guest behavior remains local: the editor continues to autosave to IndexedDB and keeps the existing import/export formats and menus. When signed in on a Holm node, the adapter additionally saves the editor project JSON to member-private Holm storage and can reopen it in another browser session for the same member.

## Data handling

- Private project state is stored in `env.holm.app.member.kv` under the signed-in member.
- The payload is the editor's existing `editor.toJSON()` result. For local image textures that three.js serializes as data URLs, the bytes are inside that private JSON payload.
- No separate public asset route is added.
- Signed-out users cannot call `/api/holm/state`; other signed-in members read their own member-private KV namespace.
- The current build refuses project JSON payloads above 8 MiB before writing.

## Known limitations / follow-up

- This adapter stores one private project per member. It does not add a dashboard, gallery, sharing, collaboration, or multiple project slots.
- Large projects may exceed the 8 MiB adapter guard or the local node/Space quota. Larger asset handling should be designed separately with member-private S3 and explicit quota UX.
- The editor's upstream CDN dependencies remain in `index.html` for path tracing, Draco export, and some import paths. Holm CSP allows only `https://cdn.jsdelivr.net`. If a stricter offline package is required, vendor those upstream-approved assets separately and preserve their notices.

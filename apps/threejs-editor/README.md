# three.js Editor for Holm

[three.js](https://github.com/mrdoob/three.js) is a JavaScript 3D library. This package serves the upstream browser-based three.js Editor as a Holm App Spec v1 app.

## Works on Holm

- Runs the upstream three.js Editor in the browser.
- Preserves the editor's normal local IndexedDB autosave and import/export workflows.
- Adds a Holm account control to the editor menubar.
- Signed-in members get one member-private Holm save slot backed by Holm member KV storage.
- Private saves can reopen in another browser session for the same Holm member.

## Different from upstream three.js

This package does not port or fork the three.js library. It packages the browser editor and adds a small Holm adapter for sign-in awareness and optional private save sync.

It does not add multi-project dashboards, public sharing, collaborative editing or large asset storage. The current Holm private save stores the editor's existing JSON payload and rejects payloads above 8 MiB.

## Access and privacy

Anyone who can open the app can use the editor locally in their browser. Holm private save/load requires sign-in and is scoped to the signed-in member's private app storage.

This is an independent package, not made or endorsed by the three.js project.

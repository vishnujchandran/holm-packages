# Paste Bin for Holm

Paste Bin is a Holm-native pastebin package based on [wastebin](https://github.com/matze/wastebin), a minimal pastebin written in Rust. This package ports the core workflow to JavaScript app storage instead of running the Rust Axum/SQLite server.

## Works on Holm

- Create text pastes from the browser or JSON API.
- View paste pages and raw text.
- Optional expiration: 10 minutes, 1 hour, 1 day, 7 days or never.
- Optional burn-after-read pastes.
- Delete token returned at creation time.
- Paste data stored in Holm app storage.
- No external services or analytics.

## Different from upstream wastebin

This is a deliberate first Holm port, not a byte-for-byte Rust server build. It does not include upstream's advanced syntax highlighting, Markdown rendering, zstd compression, QR code view, translations, password encryption or Rust CLI tooling.

## Access and privacy

Anyone who can open the app address can create and read paste links. Treat unlisted paste URLs as bearer secrets. Do not use this first package for highly sensitive secrets unless you add stronger access controls.

This is an independent package, not made or endorsed by the wastebin project.

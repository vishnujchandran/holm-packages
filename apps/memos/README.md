# Memos for Holm

[Memos](https://github.com/usememos/memos) is an open-source, self-hosted note-taking app for everyday thoughts. This package adapts the upstream React frontend to Holm App Spec v1 instead of running the Go server and SQL database.

## Works on Holm

- Holm sign-in is the account system.
- Memo metadata is stored in Holm app data store.
- Attachment bytes are stored in Holm app S3 and served through the adapter after authorization checks.
- Memo create/read/update/delete is implemented.
- Basic timeline, search and hashtag filtering are implemented.
- Reactions, memo relations, share links and a personal default space are implemented through Holm storage.
- No external analytics.

## Different from upstream Memos

This is a Holm adapter, not a Go-server backend parity build. Core notes, attachments, reactions, relations, share links and the personal default space are handled by the adapter. Full admin/settings parity, webhooks, AI providers and multi-member SPACE collaboration are intentionally limited until they can be mapped safely to Holm capabilities.

## Access and privacy

Members sign in with their Holm account. Private memos are only readable by their creator. Public and protected memos are served through the Holm adapter's authorization checks.

This is an independent package, not made or endorsed by the Memos project.

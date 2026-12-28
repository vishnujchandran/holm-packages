# Memos Holm adapter

This is an optional Holm App Spec v1 package for upstream Memos, pinned to `usememos/memos` `26.11.3`
(`09a874553a767d0b627c430b896809cf4cf8c3e6`). Memos is MIT licensed; preserve `LICENSE` and upstream credit.

## Build and validate

```bash
cd web && VITE_BACKEND=holm pnpm build --outDir=../holm/web --emptyOutDir
cd .. && holm app validate ./holm --spec-v1
```

Normal Memos builds, Docker, Go server, and deployment paths are unchanged. The Holm adapter is selected only by
`VITE_BACKEND=holm` and the `holm/` package.

## Data handling

Holm identity is the only account system. Memos memo and attachment resource names are preserved as `memos/{uid}` and
`attachments/{uid}`. Metadata is stored in shared app DS with immutable creator/uploader member IDs. Attachment bytes are
stored in app S3 and are served only through the adapter after the same memo visibility check.

The adapter uses shared storage, not duplicated member-private copies, so changing a memo between PRIVATE, PROTECTED, and
PUBLIC updates one authoritative record and does not leave stale public copies behind. A default personal space is exposed
for UI compatibility; multi-member SPACE collaboration remains limited until Holm groups/spaces are explicitly mapped.

## Feature matrix

| Area | Status | Notes |
| --- | --- | --- |
| Upstream UI/routes/styles/editor | Verified build | Reuses the pinned frontend with an opt-in client seam. |
| Holm sign-in/session | Implemented | Uses Holm member identity; password/SSO settings UI is not used. |
| Memo CRUD | Implemented | DS authorization is server-side by Holm member ID. |
| Attachment upload/file access | Implemented | Direct `/file/attachments/{uid}` checks memo/owner/share authorization before returning bytes. |
| PUBLIC/PROTECTED visibility changes | Implemented | One shared record is updated; no duplicated public copy. |
| Reactions, relations and share links | Implemented | Stored in Holm DS and surfaced through adapter endpoints. |
| Default personal space | Implemented | Enough for UI compatibility; multi-member spaces are intentionally limited. |
| Search/filter/order/pagination | Partial | Common timeline filters and ordering are implemented; full CEL parity is not. |
| Tags | Partial | Basic hashtag extraction only. |
| Settings, import/export, webhooks, PATs, AI | Limited | Non-core upstream server features are absent or compatibility-only. |
| Browser/live-node parity | Needs verification | Requires deployment/runtime verification with signed-in test members. |

## Known limitations

- This is not the upstream Go server and SQL backend.
- Full Memos API parity is not claimed.
- Multi-member SPACE collaboration, admin settings, webhooks, PATs and AI providers need dedicated Holm designs before enabling.

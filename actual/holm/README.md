# Actual Budget — optional Holm target

`preview/` packages Actual with a Holm account menu. Budgets are browser-only; there is no sync server. The upstream software is [Actual Budget](https://github.com/actualbudget/actual), copyright James Long, maintained by the Actual Budget contributors. See [LICENSE.txt](../LICENSE.txt) for the MIT notice and [actualbudget.org](https://actualbudget.org/) for the project. No affiliation or endorsement is implied.

## Current private workspace test release

The public test release now uses `workspace/` with the upstream Files picker. Sign in, create or select a file, then open the budget. The live signed-out landing, hosted sign-in return to `/files`, unauthenticated storage refusals, and public share image were checked after deployment. On a disposable node, two independent browser profiles for the same test member restored a budget and synchronized a category-group edit. A separate member’s Files screen did not list the budget. These checks do not establish full upstream feature parity or production readiness. Use synthetic data for testing and separate browser profiles on shared devices.

## Earlier sign-in-only test deployment

`python3 holm/signin-only/stage.py /path/to/new-directory` stages only the sign-in test. It is separate from the budgeting preview below. The landing page has one action, **Start budgeting**, which opens hosted sign-in. `/signed-in` serves a generic confirmation with Account and Sign out only after checking the current session. No budgeting bundle or budget data is in this package; it does not access the browser budget database. Signed-out visitors to `/budget` or `/signed-in` return to `/`. The live guest flow was verified at desktop and phone widths; the signed-in return and logout paths were exercised with a local session fixture, not real provider credentials.

## Share previews and file selection

Set `ACTUAL_PUBLIC_ORIGIN` to the installation’s public HTTPS origin when staging (for example `https://budget.example.org`). Both staging paths put a generic Open Graph and large-image Twitter card in the landing HTML, plus a public, fingerprinted 1200 × 630 PNG. No session or JavaScript is required to fetch them. The artwork contains no budget or member data. If the artwork changes, regenerate it with `node holm/social/render.mjs`. Messaging services decide how to render and cache the card.

In the workspace candidate, **Start budgeting** returns from sign-in to `/files`. Actual shows the file picker even when empty. A member can create a new file or choose an existing one; returning from login does not auto-create or auto-open a budget. This replaces the earlier sign-in-only preview.

## Design boundary

Build the existing client locally; keep its routes, guest budgeting, SQLite storage and service worker. Place adapter tooling and any server handler under `holm/`; do not change the default browser, Node server or Docker targets. Do not send budget data to upstream or expose it as static files. Any future Holm sync implementation must authorize both file snapshots and incremental changes, including sharing and revocation. An avatar or a static package alone does not implement sync.

## Baseline at `70588d5ea87d08a507bd62921e0732ea1ea775a2`

From the repository root, with dependencies installed:

```sh
yarn build:browser --skip-translations
yarn workspace @actual-app/sync-server run test src/app-sync.test.ts
```

The browser build passed with the bundled English UI (no translations checkout). All 82 tests in the upstream sync test file passed. In desktop Chromium on a loopback origin serving the build with Actual’s cross-origin isolation headers, **Try the demo** opened a synthetic budget and its Food category was still visible after reload. This exercises upstream browser storage, not Holm or multi-device sync. Docker, the full suite, mobile layouts and provider integrations have not been verified.

## Browser-only preview

After the upstream browser build, stage a new directory **outside** the checkout and validate it:

```sh
python3 holm/preview/stage.py /path/to/new-preview
holm app validate /path/to/new-preview --spec-v1
```

Deploy only that reviewed directory to an authorized unused test host, not this source folder. The preview serves the Actual client with a Holm account control, cross-origin isolation and a same-origin connection policy. Remote release/news checks and external sync servers are blocked. Choose **Try the demo** for synthetic data. There is no server backup: clearing site data can erase budgets. The live desktop and phone-sized Chromium checks opened the demo budget and reopened it after refresh. This is not proof of sync, account isolation or durable backups.

`GET /api/me` projects the current Holm session with `Cache-Control: no-store`; it does not store tokens, member profiles or budgets. Guest budgeting needs no account. The menu links to Holm-hosted Sign in or Account and uses POST for Sign out. Browser budgets are shared by users of the same browser profile: a Holm session is **not** a budget lock, automatic backup or sync. The packaged service worker leaves Holm auth routes to the network. Tests: `node --test holm/test/*`. Guest navigation to hosted sign-in was checked on live desktop and phone-sized Chromium. Signed-in UI, failure and logout flows were tested using a local fixture; completing real provider sign-in requires a human.

## Staged sign-in-only landing page (not deployed)

The current staging script replaces the public application shell with a script-free welcome page. Its only action is **Start budgeting** → `GET /api/start` → hosted sign-in for guests, returning to `/budget`. The server checks the session before returning the private workspace HTML on deep links. The replacement service worker has no cached navigation fallback. Desktop and phone Chromium tests with a session fixture covered `/` and `/budget`; upgrade from the previously deployed service worker has not been verified. The budgeting engine still uses origin-wide storage. Do not replace the live preview until existing guest data and different members’ workspaces are isolated and tested on a shared browser profile.

## Holm sync limit (approved difference)

| Workflow | Upstream contract | Holm proof still required |
| --- | --- | --- |
| Upload a budget | `packages/loot-core/src/server/cloud-storage.ts` sends the entire compressed, optionally encrypted snapshot in one `POST /sync/upload-user-file`, with content type `application/encrypted-file`. | The node must accept the body before the handler can authorize and store it. The unchanged client does not send chunks. |
| Sync edits | `packages/sync-server/src/app-sync.ts` accepts binary protobuf at `POST /sync/sync`. `packages/sync-server/src/load-config.js` defaults to 20 MiB for sync requests and 50 MiB for snapshot uploads. | Preserve the binary response and conflict semantics; demonstrate convergence from two clients and denial for an unrelated member. |

The Holm target is scoped to **1 MiB (1,048,576 bytes) per binary request**, inclusive, for both snapshots and incremental sync. This is not a cap on local budgets. Larger snapshots cannot be uploaded in this version; there is no automatic chunking or truncation. Actual’s default server and Docker limits are unchanged.

`src/member-snapshots.ts` now uses the binary body reader in an authenticated **test backend**, not the deployed app. It implements `/api/workspace-session`, snapshot upload/download and file info. Metadata and immutable file bytes are member-private. The client binding prevents an old tab for A from accidentally writing into B’s session; it is never sufficient to authenticate. Concurrent uploads recheck the snapshot pointer inside a synchronous transaction. A crash between S3 and DS operations may leave unreferenced bytes; cleanup, quotas and idempotent recovery still require node verification.

Run `node --test holm/test/*` from the adapter worktree root. To build the API-only day-one probe: `node holm/checks/stage-snapshot-probe.mjs /path/to/new-probe` then `holm app validate /path/to/new-probe --spec-v1`. Never replace the user-facing app with this probe. A real demo export was restored byte-for-byte using the Fetch handler and a local SQLite-backed test fixture, and imported in a fresh upstream browser profile. That is not a signed-in Holm runtime test or incremental sync. The frontend still needs isolated local storage and worker lifetimes across account switches; the snapshot routes alone are not the complete sync protocol.

Holm CLI 0.327.0 accepted a disposable v1 static manifest specifying `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Validation does not prove browser isolation, worker startup or storage on the target. The preview deployment contains no sync endpoint.

# holm-packages

Clean Holm package recipes and builders for upstream open-source apps.

This repo is being aligned with the official [`holmhq/packaged-apps`](https://github.com/holmhq/packaged-apps) model: upstream projects stay pinned and untouched, Holm-specific files live beside recipes, and generated App Spec v1 packages can be installed with `holm app install`.

## Packages

| App | Status | Notes |
| --- | --- | --- |
| [`apps/sharedrop/`](./apps/sharedrop/) | Official-style recipe | Direct browser-to-browser file transfer with optional Holm sign-in and confirmed pairing. |
| [`apps/mapus/`](./apps/mapus/) | Official-style recipe | Shared maps and annotations with Holm sign-in. |
| [`apps/actual/`](./apps/actual/) | Official-style recipe | Device-only Actual Budget browser preview. |

## Install

The repository index lists the current installable package versions.

```sh
holm @<peer> app install github.com/vishnujchandran/holm-packages/sharedrop --host <host>
holm @<peer> app install github.com/vishnujchandran/holm-packages/actual --host <host>
holm @<peer> app install github.com/vishnujchandran/holm-packages/mapus --host <host>
```

For explicit versions, use the tag from `index.json`, for example:

```sh
holm @<peer> app install github.com/vishnujchandran/holm-packages/sharedrop@sharedrop/v0.1.0-holm.1 --host <host>
```

## Official-style workflow

Migrated apps live under `apps/<name>/`:

```text
apps/<name>/
  recipe.json        # pinned upstream, build steps, copy rules
  build/             # Holm-specific files copied into upstream before build
  overlay/           # optional final app overlay
  test/              # browser tests for disposable Holm node
  listing/           # store metadata, icon, screenshots
  README.md          # package notes
```

Build and validate a migrated app:

```sh
node scripts/check.mjs sharedrop
node scripts/build.mjs sharedrop
holm app validate dist/sharedrop --spec-v1
node scripts/index.mjs
```

Runtime browser verification, when a disposable Holm node is acceptable, requires explicit local license acceptance:

```sh
holm license show
HOLM_ACCEPT_TEST_LICENSE=1 node scripts/try.mjs sharedrop
```

## Legacy builders

The original app folders remain during migration:

```text
actual/
sharedrop/
mapus/
```

Deploy only generated package folders such as `dist/<app>` or versioned release folders. Never deploy a builder root.

## Migration notes

- `sharedrop`, `mapus` and `actual` are official-style migrations.
- The original root-level app folders remain as legacy/reference builders until they are intentionally removed.
- Publishing release tags is a separate operator action; this repo update only prepares the structure and generated metadata.

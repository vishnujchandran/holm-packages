# holm-packages

Clean Holm package builders for upstream open-source apps.

This repo keeps upstream projects untouched. Each folder builds a Holm App Spec v1 deployable package from a separate upstream checkout or build artifact.

## Packages

- [`actual/`](./actual/) — Actual Budget package builder for Holm
- [`sharedrop/`](./sharedrop/) — ShareDrop package builder for Holm
- [`mapus/`](./mapus/) — Mapus package builder for Holm

## One-command install

These apps are published as ready-to-deploy folders under `<app>/v<version>` and indexed by `index.json`.

```sh
holm @<peer> app install github.com/vishnujchandran/holm-packages/actual@v0.1.0 --host <host>
holm @<peer> app install github.com/vishnujchandran/holm-packages/sharedrop@v0.1.0 --host <host>
holm @<peer> app install github.com/vishnujchandran/holm-packages/mapus@v0.1.0 --host <host>
```

Without a ref, Holm reads `index.json` and uses the indexed version for that app:

```sh
holm @<peer> app install github.com/vishnujchandran/holm-packages/actual --host <host>
```

## Builder pattern

```text
upstream-project/       # fetched/pinned separately, untouched
holm-packages/<app>/    # Holm-only package builder and releases
  upstream.lock.json    # pinned upstream repo/commit
  holm/                 # Holm source/config/API files
  scripts/              # fetch/build/package scripts
  dist/holm/            # generated output; not committed
  v0.1.0/               # ready-to-install release folder
```

Deploy only generated `dist/holm` or a versioned release folder, never a builder root.

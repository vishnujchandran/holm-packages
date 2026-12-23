# holm-packages

Clean Holm package builders for upstream open-source apps.

This repo keeps upstream projects untouched. Each folder builds a Holm App Spec v1 deployable package from a separate upstream checkout or build artifact.

## Packages

- [`actual/`](./actual/) — Actual Budget package builder for Holm
- [`sharedrop/`](./sharedrop/) — ShareDrop package builder for Holm
- [`mapus/`](./mapus/) — Mapus package builder for Holm

## Pattern

```text
upstream-project/       # separate checkout, untouched
holm-packages/<app>/    # Holm-only package builder
  holm/                 # Holm source/config/API files
  scripts/              # staging/package scripts
  dist/holm/            # generated output; not committed
```

Deploy only the generated `dist/holm` directory for each package.

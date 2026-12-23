# Actual for Holm

Clean Holm package builder for [Actual Budget](https://github.com/actualbudget/actual).

This repo/folder should contain only Holm packaging code. The upstream Actual checkout stays separate and untouched.

## Layout

```text
holm-packages/actual/
  holm/                 # Holm-only package source copied/extracted from prior adapter work
  scripts/              # package commands
  dist/holm/            # generated Holm App Spec v1 package; deploy this only
```

## Build the preview package

The preview package uses an already-built Actual browser client.

```sh
# from repo root containing actual-holm-adapter for now
cd holm-packages/actual
npm run package:preview -- --actual ../../actual-holm-adapter
holm app validate dist/holm --spec-v1
```

The generated package is:

```text
holm-packages/actual/dist/holm/
  holm.json
  web/
  api/
```

Deploy only `dist/holm`, never the upstream checkout.

## Workspace/member package

The member-scoped workspace build requires the opt-in patched archive flow from the existing Holm target. Use this only after preparing/building that archive:

```sh
cd holm-packages/actual
npm run package:workspace -- --archive /path/to/prepared-built-actual-archive
holm app validate dist/holm --spec-v1
```

## Notes

- Actual is MIT licensed; preserve upstream notices in the generated package.
- Holm-specific files live here, not in upstream Actual.
- Holm node does not run `yarn`, Vite, Node, or Next at runtime. It serves the generated `dist/holm` package.

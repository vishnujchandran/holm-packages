# Actual for Holm

Clean Holm package builder for [Actual Budget](https://github.com/actualbudget/actual).

This package keeps upstream Actual untouched. It fetches a pinned upstream commit into a gitignored clone, builds it in a disposable worktree, then stages a Holm App Spec v1 package in `dist/holm`.

## Layout

```text
holm-packages/actual/
  upstream.lock.json     # pinned upstream repo, commit and build output
  holm/                  # Holm-only package source/config/API files
  scripts/               # fetch/build/stage commands
  .upstream/             # gitignored upstream clone
  .work/                 # gitignored disposable build tree
  dist/holm/             # generated Holm package; deploy this only
```

## Build everything

```sh
cd holm-packages/actual
npm run all
```

That runs:

```text
fetch upstream → prepare disposable worktree → build Actual browser client → package Holm app → validate
```

The generated package is:

```text
dist/holm/
  holm.json
  web/
  api/
```

Deploy only `dist/holm`, never this repo root or the upstream checkout.

## Step-by-step

```sh
cd holm-packages/actual
npm run fetch
npm run prepare
npm run build:upstream
npm run package
npm run validate
```

## Deploy

```sh
holm @<peer> app deploy dist/holm --spec-v1 --host <your-host>
```

Example:

```sh
holm @zyt-space app deploy dist/holm --spec-v1 --host pea-actual-clean.fazt.sh
```

## Package from an existing built Actual checkout

For development, you can still point packaging at a separately built checkout:

```sh
npm run package:preview -- --actual /path/to/built/actual
npm run validate
```

## Workspace/member package

The member-scoped workspace package requires a prepared build containing the Holm workspace patches:

```sh
npm run package:workspace -- --archive /path/to/prepared-built-actual-archive
npm run validate
```

## Notes

- Actual is MIT licensed; preserve upstream notices in the generated package.
- Holm-specific files live here, not in upstream Actual.
- Patches/fixes should apply only to `.work/`, never directly to `.upstream/` or upstream Actual.
- Holm node does not run `yarn`, Vite, Node, or Next at runtime. It serves the generated `dist/holm` package.

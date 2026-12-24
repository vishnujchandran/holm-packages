# Official-style Holm package migration

## Intent

Align this repository with the official `holmhq/packaged-apps` model so packages are reproducible, easier to install with `holm app install`, easier to update, and easier to validate in CI.

## Goals

- Add an official-style `apps/<name>/recipe.json` package model.
- Keep upstream projects pinned and untouched.
- Keep Holm-specific build adapters and overlays in this repository.
- Generate deployable Holm App Spec v1 folders under `dist/<app>`.
- Generate richer install metadata in `index.json`.
- Add browser-test scaffolding compatible with disposable Holm nodes.
- Migrate incrementally, starting with ShareDrop.

## Non-goals for the first slice

- Do not delete the existing root-level `actual/`, `sharedrop/`, or `mapus/` folders.
- Do not fully migrate every app in one change.
- Do not publish or push release tags.
- Do not claim browser/runtime verification until tests are actually run.

## Chosen approach

Use an incremental official-style migration.

The first slice introduces shared packaging scripts and creates `apps/sharedrop` as the first official-style recipe. The existing `sharedrop/` folder remains intact as a compatibility/reference source while the new recipe becomes the path for future package generation.

## Considered approaches

1. Minimal alignment: only improve README and `index.json`. Rejected because it does not solve repeatable packaging or testing.
2. Full rewrite: move all apps immediately. Rejected because Actual, Mapus and ShareDrop already contain substantial custom work and an all-at-once migration has higher breakage risk.
3. Incremental migration: add the official framework and migrate one app first. Chosen because it improves alignment while preserving working artifacts.

## First-slice design

New structure:

```text
apps/sharedrop/
  recipe.json
  README.md
  build/
  listing/
  test/

scripts/
  recipes.mjs
  build.mjs
  check.mjs
  try.mjs
  browser.mjs
  change.mjs
  release.mjs
  plan.mjs
  node.sh
```

ShareDrop uses the official `build.add` pattern: Holm-specific files are copied into the pinned upstream checkout under `holm/`, then upstream runs its Holm build command. The recipe copies the generated `build/holm` folder into the final `dist/sharedrop` package.

## Important constraints

- Final app folders must be valid Holm App Spec v1 folders.
- Storage calls in Holm server code remain synchronous.
- DS indexes in `holm.json` are preserved.
- Existing root-level app folders are not removed in this slice.
- Release publishing/tagging remains a separate authorized step.

## Validation plan

First slice:

```sh
node scripts/check.mjs sharedrop
node scripts/build.mjs sharedrop --fetch
node scripts/build.mjs sharedrop
holm app validate dist/sharedrop --spec-v1
```

Full runtime validation, when ready:

```sh
node scripts/try.mjs sharedrop
```

Any failed command must be reported honestly with the failure reason.

# Package an app for Holm

This repository follows the same shape as `holmhq/packaged-apps`: every packaged app lives under `apps/<name>/` as a recipe, not as a checked-in generated release folder.

## App layout

```text
apps/<name>/
  recipe.json        # pinned upstream, build steps, copy rules
  build/             # files copied into upstream before its build
  overlay/           # optional final files layered onto the generated app
  test/              # browser tests against a disposable Holm node
  listing/           # store metadata, icon and screenshots
  README.md          # what works, limitations and access notes
```

Generated output is local only:

```text
work/<name>/         # fetched pinned upstream checkout; ignored by git
dist/<name>/         # generated Holm App Spec v1 package; ignored by git
```

Do not commit zip files, `dist/`, `work/`, or old root-level builder folders.

## Build and validate

```sh
node scripts/check.mjs <name>
node scripts/build.mjs <name>
holm app validate dist/<name> --spec-v1
node scripts/index.mjs
```

Runtime verification uses a disposable local Holm node and a real browser:

```sh
holm license show
CHROMIUM=/path/to/chrome HOLM_ACCEPT_TEST_LICENSE=1 node scripts/try.mjs <name>
```

Use `--keep` to reuse the fetched upstream checkout and `--assemble` when only final packaging changed.

## Recipe rules

- Pin upstream by repository, tag/release label and commit.
- Do not edit upstream source directly.
- Put Holm-specific adapters in `apps/<name>/build/` and copy them into upstream with `build.add`.
- Put final package overlays in `apps/<name>/overlay/` when needed.
- Keep only `web/` public in generated apps; server code and private templates belong in `api/`.
- Include upstream license text in the generated package.
- Add `forbid` strings for analytics, hosted services or other external calls that must not remain.
- If an app intentionally contacts another host from the browser, document it in the app README and allow it explicitly in its test.

## Release tags

A release tag is a git tag named like:

```text
<app>/v<version>
```

For example:

```text
sharedrop/v0.1.0-holm.1
```

Each tag should contain the finished package folder for one app. This keeps installs stable without committing generated release folders to `main`.

Zip release artifacts are not needed in this repo.

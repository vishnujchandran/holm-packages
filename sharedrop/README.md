# ShareDrop for Holm

Clean Holm package builder for the current [sharedrop.io](https://github.com/LimeWireOfficial/sharedrop.io) client.

This package keeps upstream ShareDrop untouched. It fetches a pinned upstream commit into `.upstream`, builds in a disposable `.work` tree, and stages the deployable Holm App Spec v1 package in `dist/holm`.

## Build

```sh
cd holm-packages/sharedrop
npm run all
```

## Step-by-step

```sh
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

Deploy only `dist/holm`, never this repo root or the upstream checkout.

## Development shortcut

If you already have a built ShareDrop checkout:

```sh
npm run package -- --source /path/to/built/sharedrop
npm run validate
```

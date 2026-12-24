# Actual Budget for Holm

[Actual Budget](https://github.com/actualbudget/actual) packaged for Holm as a device-only browser preview. This package keeps upstream source untouched and copies Holm-specific staging files into the pinned upstream checkout during the recipe build.

## Works on Holm

- Script-free public welcome page with a generated social preview card.
- Built Actual browser client served from a Holm App Spec v1 package.
- Holm account menu injected into the client shell.
- Cross-origin isolation headers required by the browser client.
- Remote release/news/sync connections blocked by the package CSP/service worker changes.

## Good to know

- This is a **device-only preview**, not a Holm sync server.
- Budget data remains in the browser's local storage/IndexedDB and can be lost if site data is cleared.
- Holm sign-in does not isolate or back up budgets in this package.
- Use synthetic data unless and until a separate sync-capable package is designed, threat-modeled and verified.

## How it is done

The recipe builds the pinned upstream browser client with Yarn, then runs `holm/build-preview.mjs`. That wrapper calls the existing Python staging script from `apps/actual/build/preview/` and writes the generated Holm App Spec v1 folder to `dist/actual`.

This is an independent package, not made or endorsed by the Actual Budget project.

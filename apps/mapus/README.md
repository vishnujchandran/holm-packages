# Mapus for Holm

[Mapus](https://github.com/alyssaxuu/mapus) packaged for Holm. This package keeps upstream source untouched and copies Holm-specific build files into the pinned upstream checkout during the recipe build.

## Works on Holm

- Holm sign-in instead of Google/Firebase authentication.
- Map creation and invite-based collaboration.
- Markers, paths, areas and drawing annotations stored in Holm app storage.
- Realtime update hints through Holm realtime, with authenticated reads for map data.
- Local static assets and bundled open-source client dependencies.

## Good to know

- Base map tiles and search use OpenStreetMap services from the browser.
- Collaborators need Holm sign-in before opening an invite link.
- Very large or highly active maps can hit request/runtime limits; the adapter stores compact annotation state and uses indexed DS lookups.

## How it is done

The recipe copies files from `apps/mapus/build/` into upstream's `holm/` folder, installs the adapter dependencies there, and runs `npm run --prefix holm build`. The generated Holm App Spec v1 folder is copied to `dist/mapus`.

This is an independent package, not made or endorsed by the Mapus project.

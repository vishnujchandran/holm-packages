# ShareDrop for Holm

[ShareDrop](https://github.com/LimeWireOfficial/sharedrop.io) packaged for Holm. This package keeps upstream source untouched and copies Holm-specific build files into the pinned upstream checkout during the recipe build.

## Works on Holm

- Guest-to-guest browser file transfer with confirmed pairing.
- Optional Holm sign-in.
- Same-account device discovery for signed-in devices.
- Explicit receiver approval for file offers.
- Holm-hosted signaling and metadata; file bytes stay on WebRTC data channels.

## Good to know

- Strict NATs, VPNs or networks that block WebRTC ICE can prevent direct transfers.
- TURN/cloud relay fallback is not included.
- Guests pair with a short code; signed-in devices still approve file transfers.
- Browser and OS memory limits apply to large files.

## How it is done

The recipe copies files from `apps/sharedrop/build/` into upstream's `holm/` folder and runs upstream's `npm run build:holm`. The generated Holm App Spec v1 folder is copied to `dist/sharedrop`.

This is an independent package, not made or endorsed by the ShareDrop project.

# Koruva skin rendering audit — 2026-11-23

> **Correction (2026-12-02):** the statement below that every bottom face is rotated 180 degrees is wrong. Checked against Java's `ModelPart$Cube`, the bottom face needs a vertical flip only (a 180-degree rotation mirrors it left/right). See `test/skin-vanilla-orientation.test.ts`.

## Fixed

- Applied Java skin-atlas orientation to all base and overlay cube faces. Bottom faces use a vertical flip only; front/back, top, and side UV regions remain in their own atlas locations.
- Kept the six face materials in Three.js BoxGeometry order: +X, -X, +Y, -Y, +Z, -Z.
- Normalized incoming 64x64 and legacy 64x32 player skins before face crops, including old stored skins that did not pass through the current upload path. Legacy skins receive the notch transparency fix and right-to-left limb atlas copies; base alpha becomes opaque while outer alpha remains untouched.
- Applied CORS mode to HTTP(S) skin URLs before loading so cross-origin images can be normalized into WebGL-safe canvases; bad sizes, tainted images and failed draws fall back to the bundled default skin.
- Shared identical skin material/texture bundles across player models with reference counting, and cancel pending image loads / release GPU resources after the last model using that skin is removed.
- Reflected armor-slot and elytra flight state on the local third-person player model as well as remote players.
- Normalized the Java base/inner layer to opaque pixels: alpha 0 becomes opaque black; alpha 1–254 retains RGB and becomes alpha 255. The outer/overlay layer keeps its original alpha, including partial transparency.
- Removed the overlay material's 0.01 alpha cutoff so low-alpha overlay pixels are not discarded.
- Matched Java model inflation: the head outer/hat is 1 skin pixel larger overall; body, arms and legs are 0.5 skin pixel larger overall.
- Raised the server-side encoded PNG data-URL limit to 32,128 characters so a 24,000-byte PNG plus its data-URL prefix is not rejected after the client accepts it.
- Kept Java format restrictions: 64x64 current skins and 64x32 legacy skins are accepted; unsupported dimensions such as 128x128 are rejected for this Java Edition client. Classic/Steve arms are 4 pixels wide; Slim/Alex arms are 3 pixels wide. Legacy 64x32 arm/leg mirroring remains covered by the existing test.

## Regression coverage added

- Exact back-face UV rectangles for head, body, right/left arms and right/left legs.
- Bottom-face vertical flip only (no horizontal mirror) for every part and both layers.
- Actual draw helper calls: bottom uses a vertical transform only; back draws from its dedicated UV strip without a flip.
- Shared normalization tests for transparent/partially transparent base pixels, preserved outer alpha, and legacy left-limb atlas copies.
- Source wiring checks for cross-origin skin loading, fallback behavior, cache reference counting and local elytra equipment state.
- Base-layer partial alpha is forced opaque while overlay partial alpha is retained.

## Verification status

- GitHub Actions runs the repository's typecheck, Vite production build and automated test suite for the pull request.
- The Cloudflare site has not been deployed from this branch, and actual browser/WebGL in-game appearance remains to be visually checked. A passing CI run validates compilation and automated tests, not every GPU/browser.

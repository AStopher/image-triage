# ImageBouncer build and operating limits

## Build and verify offline

Tested with Node.js 24.24.0, pnpm 11.25.0 and Git LFS. The 19.3 MB model includes both classifiers. Fetch it with Git LFS before building. After checkout and dependency installation, verification works offline.

~~~sh
git lfs install
git clone https://github.com/AStopher/image-triage.git
cd image-triage
git lfs pull
pnpm install --frozen-lockfile --ignore-scripts
pnpm run verify
~~~

The verification command checks the README version, model digest and types, runs the tests, validates the manifest, builds the server and preview, and exercises the detector with simulated Reddit requests. The build packs embedded files into UTF-8 strings to fit Devvit’s 32 MiB limit, checks that every byte survives the conversion and measures the linked bundle with the pinned Devvit tools. The preview test runs against a simulated DOM. The **dev** command only watches local build files. Open **preview.html** in a browser to try the controls offline. To inspect a local file, run `pnpm run inspect path/to/image.jpg`.

## Produce a media-enabled build

Use a clean checkout. The application ID is `image-triage`. Check the public policy links and set the same URLs in the Developer Portal before submitting the version. The build below uses only Reddit’s two image hosts. Keep the default HTTP-disabled configuration in source control.

~~~sh
node scripts/configure.mjs https://github.com/AStopher/image-triage/blob/main/docs/PRIVACY.md https://github.com/AStopher/image-triage/blob/main/docs/TERMS.md
pnpm run verify
~~~

Restore the source defaults with `node scripts/configure.mjs --off` and rebuild. The configuration script does not change any installed community settings. The test notices cover earlier private developer builds only.

## Runtime behaviour

The app stops starting image checks after 15.5 seconds and skips a new moderation action after 22 seconds. It reads the community settings, current content and moderation state again before queueing. One worker guards against simultaneous checks of the same item. That guard is cleared on completion. It does not coordinate separate workers or store durable item keys. The app does not retry ambiguous moderation writes.

The posts-only pilot does not subscribe to comment creation or edit events. A moderator may check a comment manually. An opaque image ID without a trusted URL can make a check unavailable. The in-memory detector uses the bundled credential trust roots without online revocation lookups. Test larger images and galleries for memory and timing limits before widening deployment.

Use installation settings to turn off scanning. The self-test still runs when Off is selected. Its negative result, exception or stalled promise cannot veto an explicit Off choice. An unavailable platform or unresponsive worker can still prevent settings changes.

## Release history

For each new minor version, update the release line and history in the README, run the release checks, then commit and push the source and README together. See [the release workflow](../AGENTS.md).

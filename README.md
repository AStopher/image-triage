# Image Triage

**Version 0.3.0** · Installed as a private developer build in the designated Reddit test community. The source and model are public.

A Devvit moderation tool for Reddit-hosted still images in posts and comments. It reads embedded Content Credentials and can look for a possible Google SynthID pattern in the pixels. A watermark can be applied during editing. Missing evidence cannot establish human authorship.

The app ships with network access and checks off. Every rule defaults to **No automatic action**. The installation and upgrade checks use a generated image in memory. Inference runs in the Devvit server code without an external processor.

**What works in this build** — Run the built-in detector test and try the simulated moderation rules. Real Reddit image checks and moderation are disabled at build time, even if a moderator changes the settings. No external image processor is required.

## What has been tested

On 21 December 2026 Reddit installed version 0.3.0 in its assigned test subreddit. The remote Devvit runtime decoded a generated PNG, ran the embedded model and returned the expected result with no evidence flagged. The [validation notes](docs/VALIDATION.md) cover this check, the 47 local tests and the earlier detector benchmark. Live Reddit image retrieval, settings callbacks, queue operations, removals and public replies still need separate testing.

## Set up a community

1. Open the installed app’s subreddit settings. Choose **Test the detector when saving**. When Devvit validates the enabled checkbox, the app generates a small PNG in memory and checks for the expected negative result. A failed check returns a validation error. Successful validation allows saving without a separate test-results dialog. This check exercises image decoding, preprocessing and the model. It does not exercise Reddit delivery, credential signatures or live moderation permissions.
2. Open **Test image rules** in the community menu. Choose Post or Comment and try the examples. These preview the saved rule for each kind of evidence. They work with automatic checks off. A preview never moderates the example or posts its removal text.
3. For an approved, media-enabled installation, select **Moderators can request individual checks**. Run **Check images** on a post or comment. Alternatively, in **Test image rules**, choose **Existing Reddit image URL** and paste a direct link to an image already on i.redd.it or preview.redd.it. No upload is needed. Test URLs are never entered into saved settings.
4. Choose the evidence threshold, then set the six actions. Posts and comments are independent. To enable those actions for new or edited content, explicitly select **Check new and edited posts and comments**. Private communities also require a separate opt-in.

Use **Off** to stop checking real images. Manual checks and tests never perform moderation actions, even when automatic removal is enabled. The offline **preview.html** also provides a Moderation tab with fictional examples, test controls and a public-comment preview. Changes in that demo stay in the current page.

## What each action does

| Choice | Effect |
|---|---|
| No automatic action | Leave the item alone. No private history is created. |
| Send to ModQueue and keep visible | Queue the item without hiding it. No reason or public comment is supplied. |
| Hide pending ModQueue review | Filter the item for a moderator to approve or remove. The app supplies a neutral reason for moderators. |
| Remove and post a public comment | Remove without marking as spam. After a confirmed removal, reply once as the app account. |

The **Public removal comment** field accepts up to 500 characters of static Markdown for posts and comments. Leave it blank to restore the neutral default. Reddit can retain this reply. There are no substitutions for author, URL or score. A removal and its reply are separate operations. If the reply fails the item can remain removed without a comment. The app never retries a write on an uncertain response.

Devvit marks [filtering](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#filter) as experimental. Both queue modes call the native filter API. A failed filter never falls back to removal. The removal action uses [remove](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#remove) and [submitComment](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#submitcomment). It does not send modmail or create a user note.

## Evidence and false alarms

One action is selected per completed item, including a gallery. The first applicable row wins, even when it selects no action.

| Priority | Rule | What the signal says |
|---|---|---|
| 1 | Signed AI creation | A trusted record declares AI generation. |
| 2 | Other signed evidence | A trusted record describes SynthID application, AI compositing or a qualifying AI source in the history. This can concern just part of the image. |
| 3 | Pixel-only match | The first score passed the chosen cutoff and the second classifier agreed. A possible pattern is unconfirmed. |

For communities prioritizing a low false-positive rate, start with signed records only. If you enable pixels, use 0.99 and consider keeping matches visible for moderator review. The previous [independent evaluation](docs/VALIDATION.md) found 47 strict pixel flags across 80,637 expected negatives. Three of 26,072 photographs were flagged. The same setting detected only 63 of 279 images with signed records of watermark application and 25 of 123 earlier Google-confirmed examples, many of them variants. Each score is a model output, not a probability. Community rules and human review still matter.

## Data minimization and limits

The app processes each item within one request. It has no scheduled jobs, database calls, scan archive, saved review list, activity counters or content logging. It keeps only the data needed for the current check. Image buffers are released after each image. The download buffer, resized RGB, input tensor and reusable inference workspace are cleared. Other intermediate memory is reclaimed by the runtime. Model weights and compiled modules can be reused. On installation and upgrade the app logs one fixed pass or fail message about the generated PNG.

Per-community configuration persists until changed. Devvit 0.15.8 requires the Redis permission for menus. Its form framework can issue a temporary submission grant for up to 600 seconds using the user, subreddit, form ID and opening time. The app does not read or write Redis or store image URLs in settings. Reddit controls its own content, service data, ModQueue, moderation logs and public replies. This tool cannot erase those records. See the [privacy draft](docs/PRIVACY-DRAFT.md).

Checks accept still JPEG, PNG and WebP with a matching content type. Limits are 12 MiB, 32–8,192 pixels per side, 20 megapixels and 20 images per item. The app rejects redirects and unsupported hosts. It checks the current item, community, approval state and settings again before a write. It skips protected, removed, mature or unavailable content and its own replies. Opaque comment image IDs sometimes have no usable URL. A manual check may then show an unavailable image.

The server [request limit](https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_overview#limitations) is 30 seconds. The app stops starting new image checks after 15.5 seconds and skips a moderation action after 22 seconds. No automatic action is taken if a gallery cannot be checked completely, the reader reports an error, the source has changed or an attachment cannot be confirmed. A worker temporarily guards against concurrent checks of the same item and clears the guard at request completion. Different workers cannot guarantee exactly-once delivery. Check Reddit’s moderation log if a write is uncertain.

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

## Developer test policies

The [test privacy notice](docs/TEST-PRIVACY.md) and [test terms](docs/TEST-TERMS.md) apply only to the designated developer community. They describe in-memory processing, moderation decisions and the appeals route.

## Preparing for media access

Building the app does not upload it to Reddit. A future media-enabled build requires two separate published HTTPS policies. Complete the [draft privacy notice](docs/PRIVACY-DRAFT.md) and [terms](docs/TERMS-DRAFT.md) first. Only the two Reddit image domains are allowlisted by this configuration.

~~~sh
pnpm run configure "$PRIVACY_URL" "$TERMS_URL"
pnpm run build
pnpm run configure --off
pnpm run build
~~~

Before enabling real checks, test larger images and galleries for memory and timing limits, then verify settings callbacks, media delivery, queue behavior and reply permissions with synthetic submissions in an authorized test community.

## Development history

### 0.3.0 · 2026-12-21

The first public source release adds independent post and comment rules, a configurable removal reply, settings and menu diagnostics, and an offline preview. It removes the 0.2 background queue, scheduled jobs and counters. The detector, trained parameters, thresholds and credential policy are unchanged from 0.2. Lossless packaging reduced the server file from 30,883,997 to 26,704,897 bytes. The locally linked build fits within the platform limit. The installation check uses a generated 64 × 64 PNG to exercise the decoder and model without accessing community content.

For each new minor version, update this history and the version above, verify the build, then commit and push the source and README together. See the [release workflow](AGENTS.md).

## Credits

The pixel detector adapts [fyxme/OpenSynthID Detect v0.1](https://huggingface.co/fyxme/opensynthid-detect-0.1/tree/e1384859752c8311b8a168125ac16a3eb240d7f5) with a second classifier. It is unofficial and provides no Google verification. See [third-party notices](THIRD_PARTY_NOTICES.md), the [upstream model card](licenses/UPSTREAM.md) and [optional rebuild instructions](rebuild/README.md).

# ImageBouncer

The display name is **ImageBouncer**. The Devvit app ID and repository name remain `image-triage`.

**Version 0.4.1** · The source and model are public. The Devvit installation is limited to the designated private test community.

A Devvit moderation tool for Reddit-hosted still images in posts and comments. It reads embedded Content Credentials and can look for a possible Google SynthID pattern in the pixels. A watermark can be applied during editing. Missing evidence cannot establish human authorship.

The source checkout starts with image fetching off. A developer can configure the two Reddit image hosts for the designated test community using the policies below. The model runs in Devvit. There is no external image processor.

On 21 December 2026 the test installation passed its remote self-test and settings validation. Automatic checks use signed records plus the strict 0.99 cutoff. Matching posts and comments stay visible in **Needs Review**. In the moderator menu, **Check images** checked all four gallery images and flagged only the two positive samples. See the [live test results](docs/VALIDATION.md).

## Set up a community

1. In **Image checks**, select **Off**, **Manual** or **Automatic**. Private communities also need **Allow checks in a private community**. Manual checks are private previews and never moderate content.
2. Choose **Evidence threshold** using the table below. Signed records are checked at every level. A pixel score must also pass an independent classifier.
3. Choose **When a post matches** and **When a comment matches**. Each choice applies to all qualifying evidence for that type of submission. Both default to **No automatic action**. If upgrading from 0.3, review these two choices because the previous six actions no longer apply.
4. Save the settings. Each save runs a detector check on a generated PNG, even with scanning off. A failed check blocks saving. This check exercises decoding and inference. It cannot verify Reddit media delivery or moderation permissions.
5. Use **Test image rules** in the community menu to see simulated results. In a media-enabled build, use **Check images** on an eligible post or comment, or enter an existing Reddit image URL in the test menu. The offline **preview.html** uses fictional examples.

## What each action does

| Choice | Effect |
|---|---|
| No automatic action | Leave the item alone. No private history is created. |
| Keep visible and send to Needs Review | The item stays visible while moderators review it in **Needs Review**. The app supplies no reason or public reply. |
| Hide and list under Removed | Reddit currently lists hidden items only under **Removed** in the mod queue. Moderators can review them there. The app supplies a neutral reason and posts no public reply. |
| Remove and post a public comment | Remove without marking as spam. After a confirmed removal, reply once as the app account. |

The **Public removal comment** accepts up to 500 characters of Markdown after substitutions. The default uses `r/{subreddit}` for the community and `{modmail}` for a clickable link to that community’s moderators. Leave it blank to restore the default. Reddit can retain the public reply. There are no author, URL or score substitutions. A removal and its reply are separate operations. If the reply fails the item can remain removed without a comment. The app never retries a write on an uncertain response.

Devvit marks [filtering](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#filter) as experimental. The visible and hidden options both call the native filter API. A failed filter never falls back to removal. The removal action uses [remove](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#remove) and [submitComment](https://developers.reddit.com/docs/api/redditapi/RedditClient/classes/RedditClient#submitcomment). It does not send modmail or create a user note.

## Evidence and false alarms

A signed record may report AI creation, editing, a composite, or the history of an ingredient. It can refer to just part of the image. If any eligible image in a fully checked item qualifies, the app chooses at most one action for the whole submission.

| Threshold | What can trigger the selected action | Pixel flags on 80,637 expected negatives | Pixel detections on 123 earlier confirmed files |
|---|---|---:|---:|
| Signed records only | A trusted declaration of relevant AI use | Pixel checks off | Pixel checks off |
| Strict (0.99) | Signed evidence or the strongest pixel matches | 47 | 25 |
| Balanced (0.50) | Signed evidence or more pixel matches | 147 | 66 |
| Broad (0.14) | Signed evidence or the widest range of pixel matches | 263 | 71 |

The counts measure the pixel detector alone in the [earlier independent evaluation](docs/VALIDATION.md). The confirmed files include variants of 14 originals. At 0.99, the detector flagged 3 of 26,072 photographs. Scores are model outputs, not probabilities. For a low false-positive rate, start with signed records only or send strict matches to human review while keeping them visible.

## Data minimization and limits

The app processes each item within one request. It has no scheduled jobs, database calls, scan archive, saved review list, activity counters or content logging. It keeps only the data needed for the current check. Image buffers are released after each image. The download buffer, resized RGB, input tensor and reusable inference workspace are cleared. Other intermediate memory is reclaimed by the runtime. Model weights and compiled modules can be reused. On installation and upgrade the app logs one fixed pass or fail message about the generated PNG.

Per-community configuration persists until changed. Devvit 0.15.8 requires the Redis permission for menus. Its form framework can issue a temporary submission grant for up to 600 seconds using the user, subreddit, form ID and opening time. The app does not read or write Redis or store image URLs in settings. Reddit controls its own content, service data, mod queue, moderation logs and public replies. This tool cannot erase those records. See the [privacy draft](docs/PRIVACY-DRAFT.md).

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

Building the app does not upload it to Reddit. A media-enabled build requires two separate published HTTPS policies. Complete the [draft privacy notice](docs/PRIVACY-DRAFT.md) and [terms](docs/TERMS-DRAFT.md) first. Only the two Reddit image domains are allowlisted by this configuration.

~~~sh
pnpm run configure "$PRIVACY_URL" "$TERMS_URL"
pnpm run build
pnpm run configure --off
pnpm run build
~~~

Test larger images and galleries for memory and timing limits before widening the deployment. Always verify settings callbacks, media delivery, queue behavior and reply permissions in the intended environment.

## Development history

### 0.4.1 · 2026-12-22

The post and comment settings and rule previews now name the mod queue tabs observed in [private tests](docs/VALIDATION.md#version-041). Visible matches appeared in **Needs Review**. Hidden matches appeared only under **Removed**, including those from a non-moderator. Only **Remove and post a public comment** uses the removal reply. This wording update preserves saved choices, moderation calls, detection thresholds and data handling. All 53 local tests and 80 preview scenarios passed.

### 0.4.0 · 2026-12-21

ImageBouncer now has one action for posts and one for comments. Threshold descriptions explain the trade-off between missed detections and false alarms. Every settings save runs a detector check. The default removal reply names the community and links directly to its modmail. The offline preview follows the same rules. The model, thresholds and internal app ID are unchanged. All 52 local tests and 80 preview scenarios passed. A private live test verified that both Reddit image hosts work, identified a difference between comment events and the current item, and confirmed the revised attachment checks. Visible matches went to **Needs Review**, while hidden ones appeared under **Removed**. See the [validation notes](docs/VALIDATION.md) for scope and limitations.

### 0.3.0 · 2026-12-21

The first public source release adds independent post and comment rules, a configurable removal reply, settings and menu diagnostics, and an offline preview. It removes the 0.2 background queue, scheduled jobs and counters. The detector, trained parameters, thresholds and credential policy are unchanged from 0.2. Lossless packaging reduced the server file from 30,883,997 to 26,704,897 bytes. The locally linked build fits within the platform limit. The installation check uses a generated 64 × 64 PNG to exercise the decoder and model without accessing community content.

For each new minor version, update this history and the version above, verify the build, then commit and push the source and README together. See the [release workflow](AGENTS.md).

## Credits

The pixel detector adapts [fyxme/OpenSynthID Detect v0.1](https://huggingface.co/fyxme/opensynthid-detect-0.1/tree/e1384859752c8311b8a168125ac16a3eb240d7f5) with a second classifier. It is unofficial and provides no Google verification. See [third-party notices](THIRD_PARTY_NOTICES.md), the [upstream model card](licenses/UPSTREAM.md) and [optional rebuild instructions](rebuild/README.md).

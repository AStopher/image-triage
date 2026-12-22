# ImageBouncer

**Version 0.5.0** · Supervised pilot for Reddit moderators · Devvit app ID `image-triage`

ImageBouncer checks Reddit-hosted still images for signed declarations of AI use and possible Google SynthID patterns. It can flag matching posts in **Needs Review** while keeping them visible. Moderators decide what, if anything, to do. A flag can be wrong.

The pilot cannot hide or remove content, reply, ban anyone or take automatic action on comments. It uses Reddit’s visible queue filter without a public reason. A queued post is not a user report. Other bots and community rules can act independently.

[Privacy policy](https://github.com/AStopher/image-triage/blob/main/docs/PRIVACY.md) · [Terms of use](https://github.com/AStopher/image-triage/blob/main/docs/TERMS.md) · [Contact the maintainer by modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fimage_triage_dev)

## Start a supervised pilot

1. Review the policies, tell members what will be checked and how to appeal, and obtain any necessary permissions. Install the app in an eligible community. Checks start **Off** on new installations.
2. Open the installation settings. Choose **Manual** for private checks or **Automatic** to check new and edited posts. Private communities must also enable **Allow checks in a private community**. Mature communities and mature content are excluded.
3. Set **Evidence threshold**. Start with **Strict (0.99)**. All options check supported signed records. **Signed records only** disables pixel matching. **Balanced (0.50)** and **Broad (0.14)** increase sensitivity and false alarms. Scores are thresholds, not probabilities.
4. For automatic review, set **When a post matches** to **Keep visible and send to Needs Review**. The default **No automatic action** skips automatic scans. Save the settings. Each save runs a detector test on a generated PNG.
5. Use **Test image rules** in the community menu to try the detector or preview a rule without taking action. **Check images** on an individual post or comment shows a private result. These checks require moderator permission to manage posts. Only test URLs you have permission to check.
6. Check **Needs Review** regularly. Inspect the original context before acting. Direct appeals to the moderators of the community where the post appeared. For app issues, contact the maintainer above.

**To stop checks**, choose **Off** and save. A failed detector test blocks enabling checks but permits stopping them. The app rechecks settings before filtering. An action already sent to Reddit may still complete. Existing queue entries remain available for review.

**Upgrading from 0.4** preserves the visible post selection. Previous hide and remove settings have no effect. Automatic comment actions and the public removal message are retired. Confirm the four current settings before use.

## What the evidence means

A signed declaration may describe an edit, a composite or an earlier source image. Pixel matches are estimates from an unofficial detector. Google does not verify the results. An unflagged image can still be AI-generated.

Strict pixels plus signed records flagged 47 of 80,595 eligible expected negatives in an offline evaluation. They also flagged 34 of 123 earlier Google-confirmed files, including 11 of the 14 distinct originals. These figures cannot predict accuracy on Reddit. See the [validation notes](https://github.com/AStopher/image-triage/blob/main/docs/VALIDATION.md).

## Data and limits

Checks run in memory inside Devvit. The app fetches images only from i.redd.it and preview.redd.it. It keeps no images, scan history, profiles or content logs. Reddit manages settings, queues, moderation logs, support messages and platform records. Members can also use **About image checks** in the community menu to find both policies.

Supported still JPEG, PNG and WebP files must have a matching content type, at most 12 MiB, 32–8,192 pixels per side and at most 20 megapixels. An item can include up to 20 images. Unavailable media, incomplete galleries, credential errors, time limits and changed or protected content can prevent automatic action. The app does not retry uncertain moderation writes. Concurrent workers may process the same event. Test coverage and delivery in your community before expanding use.

## Build and verification

The [public source](https://github.com/AStopher/image-triage) defaults to HTTP disabled. The unlisted release build enables only the two Reddit media hosts and links the production policies. Node.js 24, pnpm 11 and Git LFS are required for the documented workflow.

~~~sh
git lfs install
git clone https://github.com/AStopher/image-triage.git
cd image-triage
git lfs pull
pnpm install --frozen-lockfile --ignore-scripts
pnpm run verify
~~~

Open the generated **preview.html** locally to try fictional examples. For release configuration and technical limits see the [build guide](https://github.com/AStopher/image-triage/blob/main/docs/BUILD.md).

## Development history

### 0.5.0 · 2026-12-22

This release restricts automatic moderation to visible post review and lets moderators save Off when the detector fails. It adds production policies and updates the private rule preview and offline simulator. The model and thresholds are unchanged. All 55 local tests and 160 automatic preview scenarios passed, covering emergency shutdown, legacy settings, duplicate events and manual-only comments. On 22 December 2026 this version was submitted to Reddit for unlisted review. The installation self-test and settings validation passed in the designated private test community. The pilot still needs evaluation under typical community traffic.

Earlier releases and developer notes are in the [project history](https://github.com/AStopher/image-triage/blob/main/docs/HISTORY.md).

## Credits

The pixel detector adapts [fyxme/OpenSynthID Detect v0.1](https://huggingface.co/fyxme/opensynthid-detect-0.1/tree/e1384859752c8311b8a168125ac16a3eb240d7f5) with a second classifier. It is unofficial and provides no Google verification. See [third-party notices](https://github.com/AStopher/image-triage/blob/main/THIRD_PARTY_NOTICES.md), the [upstream model card](https://github.com/AStopher/image-triage/blob/main/licenses/UPSTREAM.md) and [optional rebuild instructions](https://github.com/AStopher/image-triage/blob/main/rebuild/README.md).

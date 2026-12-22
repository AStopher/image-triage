# ImageBouncer privacy policy

Effective 22 December 2026 · Supervised pilot, version 0.5.0

The ImageBouncer maintainer operates this Reddit moderation app, also called `image-triage`. This policy covers participating communities using the pilot. For privacy questions, requests or concerns, [contact the maintainer by modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fimage_triage_dev). To ask for a human review of a moderation decision, send modmail to the community where the content appeared.

## When a check happens

Moderators choose whether to enable checks. The default is Off. In Manual mode a moderator with permission to manage posts can request a private check of a post, comment or eligible Reddit image URL. Automatic mode also lets moderators send matching new or edited posts to **Needs Review** while keeping the post visible. Comments are checked only on request. The app cannot remove or hide a submission or post a public reply in this pilot.

Reddit may deliver post events to the installed app even when checks are off. The app does not fetch member images when disabled. Installation, upgrade and settings tests use a small generated image. Simulated examples use predefined results.

## Data and purposes

- To decide whether a check is permitted, the app uses the community identifier, community status and settings, the moderator’s Reddit identifier and moderation permissions when needed.
- To find the correct images and avoid acting on changed or protected posts, the app processes relevant event data, post or comment text, item and author identifiers, image references, and current moderation status. It can read a comment’s parent post. It uses identifiers to check the item and permissions. It does not build author profiles.
- To assess a possible match, the app requests image bytes from `i.redd.it` or `preview.redd.it` over HTTPS and examines pixels and embedded content credentials, including signed provenance and certificate data. It computes a temporary result. A moderator can supply an existing Reddit image URL for a private check.
- A manual result goes to the requesting moderator through Reddit. During automatic checks, a match can create a Reddit moderation queue entry for a post. The app sends the post identifier and a request to keep it visible. It supplies no public reason or score. Human moderators make any further decision.

## Storage, sharing and retention

Checks run inside Reddit’s Devvit environment. The app keeps working data in memory only for the current request, clears image buffers after use and leaves remaining temporary objects for runtime cleanup. It can reuse software and model weights. It keeps no image archive, saved URLs, scan history, author profiles, content logs, analytics or database of results. Installation and upgrade diagnostics log only a pass or fail message about the generated image.

The app does not send checked images or results to Google, an external detector or an advertising service. It does not sell data, train models on Reddit content or use submissions for advertising. GitHub hosts these notices and the source code. Opening a GitHub link sends a normal browser request to GitHub under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The app does not upload submissions to GitHub.

Reddit hosts the original content, events, settings, form submissions, service logs, modmail, moderation queue and moderation records. The app’s settings persist on Reddit until changed or removed. Reddit’s form framework can keep a temporary authorization grant for up to ten minutes containing the moderator, community, form identifier and opening time. It contains no image or scan result. Reddit controls retention of its own records under [Reddit’s privacy policy](https://redditinc.com/policies/privacy-policy). Disabling checks does not erase existing queue entries or Reddit records.

## Requests and corrections

To request access, correction or deletion of information handled by the maintainer, or to report a privacy concern, [send support modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fimage_triage_dev). Give the community name, a brief description and a permalink if appropriate. Please do not send image copies, credentials or sensitive details. The maintainer uses this correspondence to address your request. The support team can see the message and Reddit retains it as modmail. The app has no scan archive to retrieve or delete. For platform records, use [Reddit’s privacy request channels](https://support.reddithelp.com/hc/en-us/requests/new).

Community moderators should announce checks and provide a way to appeal before turning them on. A match can be wrong. Contact that community’s moderators about any flag or action. See the [terms of use](https://github.com/AStopher/image-triage/blob/main/docs/TERMS.md) for the pilot rules. Changes to this notice will be posted here with a revised effective date.

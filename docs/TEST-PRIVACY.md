# ImageBouncer test privacy notice

Effective 21 December 2026. The ImageBouncer maintainer operates this developer test only in [r/image_triage_dev](https://www.reddit.com/r/image_triage_dev/). Contact the maintainer by [test community modmail](https://www.reddit.com/message/compose?to=%2Fr%2Fimage_triage_dev) with privacy questions, correction requests or appeals. Please use a permalink where possible and do not send sensitive images.

## What the app uses

To check eligible new or edited posts and comments, respond to moderator requests and avoid acting on the wrong item, the app reads necessary Reddit event data, item identifiers, author identifiers, text, image references, community and moderation state, moderator permissions and installation settings. It fetches eligible images only from i.redd.it and preview.redd.it. It processes image bytes, pixel patterns and embedded credentials in the Reddit app runtime. It does not send images to Google or any external inference service.

## What is retained

The app uses working memory for the current request. It clears its image buffers after use and leaves remaining temporary objects to the runtime. It keeps no copies of checked images, URLs, fingerprints, account profiles, check results or content logs. It has no scan database, analytics service or review archive. It can reuse detector software and model weights. The generated installation check logs only pass or fail.

The maintainer tests moderation on clearly marked sample submissions. Tests can use preselected public reference images as inputs. For these samples only, a private developer build may report test case labels and diagnostic outcomes to Reddit’s developer console. Test diagnostics omit content, image URLs and account identifiers. Aggregate test results may appear in the public project documentation.

## Reddit records and disclosure

Moderators can see individual manual results privately. Automatic checks can create a queue entry, hide or remove a submission and post a public removal reply. The app does not post a detector score or name an author in its removal template.

Reddit hosts the source submissions, images and comments and controls retention of platform records, including settings, developer logs, moderation actions, queues, replies and messages. Community settings persist until changed or removed. Reddit’s form framework can retain a temporary authorization grant for up to ten minutes including the user, community, form identifier and time. Clearing a result does not delete Reddit records. See [Reddit’s privacy policy](https://redditinc.com/policies/privacy-policy).

The [test terms](TEST-TERMS.md) describe the limitations and review process.

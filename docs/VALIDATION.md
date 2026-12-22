# ImageBouncer validation

The image decoder, model, preprocessing, gates and credential verifier match the previously benchmarked source byte for byte. The full study below describes the 0.2 engine. The application layer has changed since that study. Its former queue and retention settings do not apply to this version.

## Version 0.5.0

On 22 December 2026 the [0.5.0 release](https://github.com/AStopher/image-triage/commit/8609b789cef08e3e9a81155b195f42ed1d66a6f3) was submitted for unlisted review. The Developer Portal showed a pending request for that version and both production policy links. No live community was enrolled. The clean release checkout passed the same checks with both Reddit media hosts enabled. The locally linked production build measured 32,947,604 bytes.

In the private test community, upgrading from 0.4.1 passed the remote detector self-test. The form matched all four pilot settings. Reddit validated Off, Manual and Automatic without changing saved values. The existing automatic mode, strict 0.99 threshold and visible post action carried over. Reddit retained the two obsolete fields in the old installation’s settings. The pilot ignores both. Failure and stall handling were tested locally with simulated detectors.

The supervised pilot limits automatic checks to new or edited posts. The only automatic write is a native filter with `keep: true` and no public reason. Comment checks are manual. The detector and earlier offline study are unchanged.

All 55 local tests passed. They exercise explicit shutdown during a scan, failing and stalled detector tests, private manual checks, stale action values, duplicate events and incomplete galleries. The preview exercises 160 automatic combinations of content type, example, threshold and post action, plus Off and Manual. These checks use simulated requests and cannot establish delivery or accuracy in a live community. The earlier private trials below measured queue behaviour independently of the image detector. No full-scale traffic test has been performed.

## Version 0.4.1

The private developer build from [27f33c9](https://github.com/AStopher/image-triage/commit/27f33c97a7ff1395f70fc1a625a5df01046ae853) passed the installation self-test and settings validation on 22 December 2026. The live form matched both action lists and all three updated help texts. A comparison of all six saved settings before and after the upgrade found no differences.

The action labels reflect tests in one private community on 21 and 22 December 2026. A temporary diagnostic used labelled text posts and comments to isolate Reddit’s filtering behaviour from image detection. The second run verified that all eight items had the same author and that the author was absent from the community’s moderator list.

| Filter call | App or moderator author | Non-moderator author | Observed mod queue tab |
|---|---:|---:|---|
| Default filter | 2 | 2 | Removed only |
| Explicit `keep: false` | 2 | 2 | Removed only |
| `keep: false` with the app’s reason | 4 | 2 | Removed only |
| `keep: true` | 2 | 2 | Needs Review only |

Each pair consisted of one post and one comment. The non-moderator comments were checked before filtering their parent posts. Reddit’s moderator interface and the combined, post and comment queue queries agreed on which items needed review. Delayed checks gave the same results. These observations may change if Reddit updates filtering. The diagnostic and its scheduled jobs are absent from the release.

## Version 0.4.0

The settings and moderation changes passed 52 local tests, including validation with the detector enabled on every save, default removal-message upgrades, malformed configurations, community-specific modmail links and the two independent action settings. Tests exercise an invalid detector as well as the success case. The preview passed all eight action selections and 80 content and threshold combinations. The model and the earlier benchmark inputs are unchanged. These checks do not establish that a live image can be downloaded or that Reddit will accept a moderation action.

### Release verification

Reddit installed the private 0.4.0 build from [6f282d0](https://github.com/AStopher/image-triage/commit/6f282d03ca0456db8da911c0cc0c702e1ad9d5b3) after the test-only code was removed. The configured release bundle measured 32,955,373 bytes with the local Devvit linker. The remote self-test passed. The settings form validated and the readback confirmed automatic checks, private-community opt-in, signed records plus 0.99 and visible review for posts and comments. The installation contained only the six current settings. In the post’s moderator shield menu, **Check images** checked all four images with none unavailable, identified images 3 and 4 and previewed visible review without acting.

### Private live test on 21 December 2026

An installation in Reddit’s designated private test community fetched images from both i.redd.it and preview.redd.it. The mixed gallery contained a clock photograph by Stefan van der Walt, a SpaceX rocket photograph and two images from [The Mark Does Not Travel](https://github.com/lit-ai-lab/The-Mark-Does-Not-Travel) by lit-ai-lab, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). All four gallery images returned HTTP 200. Both photographs were unflagged and both positive examples cleared the 0.99 pixel threshold.

The positive controls were four published JPEGs of two scenes from dataset_v1.0, Genspark-NanoBanana2 groups 1-2-a and 1-2-b, entries 04 and 05. The study reported detection in Gemini for the original files. Reddit re-encoded the four JPEGs. They remained positive under the local detector. Google did not independently reverify Reddit’s copies. A separate public-domain US Navy photo also passed the initial negative check.

| Action tested | Post result | Comment result |
|---|---|---|
| Keep visible | Listed in Needs Review and still visible | Listed in Needs Review and still visible |
| Hide for review | Filtered with reason under Removed | Filtered with reason under Removed |
| Remove and reply | Removed with community-specific modmail reply | Removed with community-specific modmail reply |
| No automatic action | Positive remained untouched | Positive remained untouched |
| Genuine photographs with actions enabled | Clock and rocket untouched | Clock and rocket untouched |

The developer-only test harness allowed the app to exercise actions on its own labelled fixtures while general scanning was paused. It used per-case settings and the real Reddit moderation API. The mixed gallery was submitted through Reddit and queued for visible review. For comment checks Reddit delivered a media ID in the event and a full preview URL on a fresh read. The fixed handler requires both representations to agree on the media ID and the unchanged surrounding text. Tests included new comment events after that fix. The no-action case included a separate diagnostic read because the normal handler skips inference when no action is configured.

The temporary fixture code, one-time jobs and diagnostic logging are absent from the release. The released app skips its own content. Reddit’s mod queue showed the hidden items as filtered in **Removed**. They did not appear in **Needs Review**. For the removed comment the SDK’s removed flag disagreed with Reddit’s interface, so the reader also checks the moderation timestamp. These are functional tests on selected examples. They do not estimate accuracy or establish performance on arbitrary uploads.

## Developer build 0.3.0

On 21 December 2026 the private Devvit build from commit [166f00d](https://github.com/AStopher/image-triage/commit/166f00d) was installed in the assigned test subreddit. Reddit reported the installed version as 0.3.0 and its remote runtime logged **Image Triage install self-test passed**. This check created a 64 × 64 PNG in memory, decoded it, preprocessed the pixels and ran inference. It required no pixel match, no records and an absent credential status. It did not use a Reddit post or comment.

The local release check passed 47 tests, type checking, the detector smoke test, simulated moderation and offline preview checks. Six embedded assets survived lossless packing byte for byte. The Devvit 0.15.8 local linker produced a 32,963,621-byte bundle against a 33,554,432-byte limit. An earlier build using Base64 alone exceeded the limit.

This test confirms that inference ran in Reddit’s runtime for one generated negative case. It does not establish detection rates there, performance on real galleries, credential signature validation, settings UI behavior, media delivery or permission to moderate. Image fetching and live moderation stayed disabled.

## Pre-release tests on a Linux build host

- All 44 tests in the initial 0.3 build passed. The offline preview also passed 24 rule selections, 18 evidence combinations, removal notice safety checks and all 30 paired comparisons.
- A bundled sample of 21 images reproduced 19 supported pixel and credential decisions. Two unsupported files were rejected. There were zero external network calls in these checks.
- Both configurations passed the Devvit 0.15.8 schema and build checks. No live images, subreddit settings, mod queue entries or Reddit comments were involved in the moderation tests. No upload or installation was performed.
- The app has no Redis calls or scheduled jobs. The menu permission is required by the pinned SDK. Reddit’s platform-level form authorization, settings and moderation records remain outside the application’s control.
- The end-to-end test cannot establish Reddit delivery, runtime resource limits, successful validation callbacks, or actual moderation permissions. Run an authorized test before enabling live actions.

## Earlier detector benchmark


**Strict pixel screening flagged 41 of 59,891 primary controls (0.068%).** The revised Python detector flagged 41. The port dropped 1 of the earlier flags and added 1. On 279 images with signed statements of SynthID application, the port detected 63 / 279 (22.581%). On the earlier Google-confirmed set it detected 25 / 123 (20.325%).

A community that prioritizes avoiding false alarms should start with signed evidence only. If moderators want to review a limited number of additional pixel matches, 0.99 is the strictest tested option. It misses many marked images. Keep all decisions private and subject to independent review. The cutoffs are model scores. They do not measure confidence as a percentage.

## Same files as the reference

The table shows numbers of images flagged. The three right columns compare **revised Python → bundled engine** with the same two-stage rule. The original upstream 0.50 column uses its first classifier alone. A flag on a negative is an error. A flag on a positive is a detection.

| Image group | Files | Original 0.50 | 0.14 | 0.50 | 0.99 |
|---|---:|---:|---:|---:|---:|
| Primary controls | 59,891 | 7,246 | 139 → 142 | 92 → 94 | 41 → 41 |
| Primary without avatars | 53,120 | 674 | 139 → 142 | 92 → 94 | 41 → 41 |
| Photographs | 26,072 | 151 | 32 → 32 | 15 → 15 | 3 → 3 |
| High-resolution Flickr2K | 2,591 | 6 | 13 → 14 | 5 → 5 | 0 → 0 |
| Artwork and graphics | 20,068 | 6,896 | 2 → 2 | 2 → 2 | 0 → 0 |
| Screenshots | 8,194 | 57 | 22 → 24 | 14 → 14 | 3 → 3 |
| Textures | 5,557 | 142 | 83 → 84 | 61 → 63 | 35 → 35 |
| Historical controls | 71,731 | 7,655 | 142 → 145 | 93 → 95 | 42 → 42 |
| Other generators | 8,906 | 114 | 109 → 118 | 47 → 52 | 5 → 5 |
| All expected negatives | 80,637 | 7,769 | 251 → 263 | 140 → 147 | 47 → 47 |
| Signed Google applications | 279 | 146 | 174 → 174 | 141 → 141 | 63 → 63 |
| Earlier confirmed | 123 | 64 | 70 → 71 | 64 → 66 | 24 → 25 |
| Earlier originals | 14 | 11 | 11 → 11 | 11 → 11 | 4 → 4 |

The independent suite comprises 81,669 files, including 80,637 expected negatives and 1,032 Gemini files. The 279 signed applications are a subset of those Gemini files. A signed statement documents an operation. It cannot tell us whether a watermark survives in the pixels. The earlier 123 files had positive Google detector verdicts and include 109 variants of just 14 originals. No new official checks were performed. Groups overlap. Do not add the rows.

The original independent study excluded known development overlaps. This is a repeat on that same held-out material, without fitting, changing the thresholds or adding new controls. Upstream model training data may overlap. Repeated images, variants and related collections make the per-image rates descriptive. These rates cannot predict the chance that an individual Reddit flag is correct.

## Changes on individual files

A small change in the number of flags can conceal different decisions on particular files. Removed counts Python-only flags. Added counts port-only flags.

| Group | Cutoff | Python | Port | Removed | Added |
|---|---:|---:|---:|---:|---:|
| Primary controls | 0.99 | 41 / 59,891 (0.068%) | 41 / 59,891 (0.068%) | 1 | 1 |
| Primary controls | 0.50 | 92 / 59,891 (0.154%) | 94 / 59,891 (0.157%) | 2 | 4 |
| Primary controls | 0.14 | 139 / 59,891 (0.232%) | 142 / 59,891 (0.237%) | 2 | 5 |
| Historical controls | 0.99 | 42 / 71,731 (0.059%) | 42 / 71,731 (0.059%) | 1 | 1 |
| Historical controls | 0.50 | 93 / 71,731 (0.130%) | 95 / 71,731 (0.132%) | 2 | 4 |
| Historical controls | 0.14 | 142 / 71,731 (0.198%) | 145 / 71,731 (0.202%) | 2 | 5 |
| All expected negatives | 0.99 | 47 / 80,637 (0.058%) | 47 / 80,637 (0.058%) | 1 | 1 |
| All expected negatives | 0.50 | 140 / 80,637 (0.174%) | 147 / 80,637 (0.182%) | 2 | 9 |
| All expected negatives | 0.14 | 251 / 80,637 (0.311%) | 263 / 80,637 (0.326%) | 2 | 14 |
| Signed Google applications | 0.99 | 63 / 279 (22.581%) | 63 / 279 (22.581%) | 0 | 0 |
| Signed Google applications | 0.50 | 141 / 279 (50.538%) | 141 / 279 (50.538%) | 1 | 1 |
| Signed Google applications | 0.14 | 174 / 279 (62.366%) | 174 / 279 (62.366%) | 0 | 0 |
| Earlier confirmed | 0.99 | 24 / 123 (19.512%) | 25 / 123 (20.325%) | 0 | 1 |
| Earlier confirmed | 0.50 | 64 / 123 (52.033%) | 66 / 123 (53.659%) | 0 | 2 |
| Earlier confirmed | 0.14 | 70 / 123 (56.911%) | 71 / 123 (57.724%) | 0 | 1 |

The original and revised classifiers differ substantially. For the effect of this port, compare the two-stage Python column with the matching port column. Many original false alarms came from one collection of avatars. The control rows without avatars make that effect visible. Other generators are expected negatives for Google-specific pixel attribution, even though they are AI images.

## Coverage using the app's file rules

All 81,792 distinct encoded files were checked by SHA-256. The app decoder accepted 81,750. Another 42 were scored only for the offline benchmark, including out-of-policy dimensions, unsupported media and two four-channel JPEGs. The four-channel fallback was verified against OpenCV before the same network ran. Unsupported files do not count as clean. The following comparison applies the same eligibility filter to each detector.

| Image group | Files | Original 0.50 | 0.14 | 0.50 | 0.99 |
|---|---:|---:|---:|---:|---:|
| Primary controls | 59,890 | 7,246 | 139 → 142 | 92 → 94 | 41 → 41 |
| Primary without avatars | 53,119 | 674 | 139 → 142 | 92 → 94 | 41 → 41 |
| Photographs | 26,071 | 151 | 32 → 32 | 15 → 15 | 3 → 3 |
| High-resolution Flickr2K | 2,591 | 6 | 13 → 14 | 5 → 5 | 0 → 0 |
| Artwork and graphics | 20,068 | 6,896 | 2 → 2 | 2 → 2 | 0 → 0 |
| Screenshots | 8,194 | 57 | 22 → 24 | 14 → 14 | 3 → 3 |
| Textures | 5,557 | 142 | 83 → 84 | 61 → 63 | 35 → 35 |
| Historical controls | 71,689 | 7,655 | 142 → 145 | 93 → 95 | 42 → 42 |
| Other generators | 8,906 | 114 | 109 → 118 | 47 → 52 | 5 → 5 |
| All expected negatives | 80,595 | 7,769 | 251 → 263 | 140 → 147 | 47 → 47 |
| Signed Google applications | 279 | 146 | 174 → 174 | 141 → 141 | 63 → 63 |
| Earlier confirmed | 123 | 64 | 70 → 71 | 64 → 66 | 24 → 25 |
| Earlier originals | 14 | 11 | 11 → 11 | 11 → 11 | 4 → 4 |

The app requires still JPEG, PNG or WebP, at most 12 MiB, 32–8,192 pixels per side and at most 20 million pixels, plus a matching MIME type. Archive eligibility cannot measure whether a Reddit post, URL, content type or comment attachment will be available.

## Signed credentials

| Image group | Checked | Signed | Pixel 0.99 | Either | Neither |
|---|---:|---:|---:|---:|---:|
| Historical controls | 71,689 | 0 | 42 | 42 | 71,647 |
| Primary controls | 59,890 | 0 | 41 | 41 | 59,849 |
| All expected negatives | 80,595 | 0 | 47 | 47 | 80,548 |
| Earlier confirmed | 123 | 14 | 25 | 34 | 89 |
| Earlier originals | 14 | 9 | 4 | 11 | 3 |
| Signed Google applications | 279 | 279 | 63 | 279 | 0 |

Signed includes recognized trusted declarations of AI use or qualifying Google source history. Either counts each image once. Combining signed and pixel evidence on a credential-selected group is circular. Use pixel-only results above to assess sensitivity. The offline verification code matched all 647 reference file statuses and record lists, including the 15 history cases. The full credential scan re-read eligible image bytes and used no previous absence labels. No external request was made. Checks use the bundled public trust roots without a live revocation service.

The strict pixel setting and signed evidence together flagged 34 of 123 earlier Google-confirmed files, including 11 of the 14 originals. Across 80,595 accepted expected negatives, there were 47 pixel flags and no qualifying signed flags. The reader reported 38 errors and 996 unverified records in that group. A credential error leaves pixel screening available. In signed-only mode it makes the check unavailable. Zero observed signed false flags cannot guarantee that future claims will be correct.

## Engineering validation

The Linux host downloaded or resumed 16 reference archives totalling 32,656,136,952 bytes. The model was rebuilt locally with Zig 0.14.1 and matched the reference WebAssembly digest. The detector uses compact per-output-channel weights, CPU SIMD and a second classifier. Both the unrounded first score and the second-stage margin must pass. Node.js 24.24.0 ran the per-image modules. Their digests match the app source. The complete per-image comparison runs the detector directly, outside Reddit.

The build passed 47 tests, four large PNG streaming comparisons and simulated post and comment checks. A separate, deliberately selected sample of 21 cases exercised the bundled detector. It matched 19 expected supported pixel tiers, checked signed-only behavior on 19 supported files and rejected 2 unsupported files in both modes. This sample measures integration and cannot estimate accuracy.

A fresh process took 1.50 seconds to import and run the first supported example. Median warm inference on different examples was 0.72 seconds. Peak resident process memory was 362.3 MiB. The test host also ran other jobs. These timings exclude fetching media from Reddit and do not predict performance in a Devvit sandbox.

The benchmark ran entirely outside Reddit. Both the default HTTP-off build and a local configuration restricted to the two Reddit media hosts passed build checks. These results measure the portable detector. They do not establish how Reddit transforms images or how quickly Reddit’s runtime can process a submission.

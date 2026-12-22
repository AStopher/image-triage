# Earlier ImageBouncer releases

### 0.4.1 · 2026-12-22

The post and comment settings and rule previews now name the mod queue tabs observed in [private tests](VALIDATION.md#version-041). Visible matches appeared in **Needs Review**. Hidden matches appeared only under **Removed**, including those from a non-moderator. Only **Remove and post a public comment** uses the removal reply. This wording update preserves saved choices, moderation calls, detection thresholds and data handling. All 53 local tests and 80 preview scenarios passed.

### 0.4.0 · 2026-12-21

ImageBouncer now has one action for posts and one for comments. Threshold descriptions explain the trade-off between missed detections and false alarms. Every settings save runs a detector check. The default removal reply names the community and links directly to its modmail. The offline preview follows the same rules. The model, thresholds and internal app ID are unchanged. All 52 local tests and 80 preview scenarios passed. A private live test verified that both Reddit image hosts work, identified a difference between comment events and the current item, and confirmed the revised attachment checks. Visible matches went to **Needs Review**, while hidden ones appeared under **Removed**. See the [validation notes](VALIDATION.md) for scope and limitations.

### 0.3.0 · 2026-12-21

The first public source release adds independent post and comment rules, a configurable removal reply, settings and menu diagnostics, and an offline preview. It removes the 0.2 background queue, scheduled jobs and counters. The detector, trained parameters, thresholds and credential policy are unchanged from 0.2. Lossless packaging reduced the server file from 30,883,997 to 26,704,897 bytes. The locally linked build fits within the platform limit. The installation check uses a generated 64 × 64 PNG to exercise the decoder and model without accessing community content.

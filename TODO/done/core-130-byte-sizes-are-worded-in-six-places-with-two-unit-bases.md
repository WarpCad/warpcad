---
title: Byte sizes are worded in six places with two unit bases, beside other small formatter copies
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-20).** All of it, with one deliberate limit. `src/core/byteSize.js` holds `formatFileSize(bytes, { tenths })` (decimal; 999,500 bytes and up read as MB so nothing prints `1000 KB`; GB added for the storage estimate) and `bytesToBase64`. The six size sites and the three base64 callers use them (`imageAsset`'s `base64FromBytes` is now a re-export, since a dozen specs and `meshAsset` import that name). The Export popover's piece list and the storage estimate now count in 1000s, so `using 480.0 MB of 500.0 MB` replaces `using 480 MB of 500 MB` for the same bytes. The link size in the Share sheet keeps its `0.5 KB` look through `tenths`. `clamp` and the two-decimal `fmt` moved to `joint.common.js` for the nine recipes that carried them. `formatMm` in `timelineLabel.js` is `formatMmBare`, `formatDeg` in `tiltReadout.js` is `formatTiltDeg`, and `sizeText` is in `core/units.js`. **Not merged, on purpose:** `joint.placements.js`, `split.js` and `splitSheet.js` write millimetres to *three* decimals, `gear/mesh.js` to four, and the private `formatMm` in `tessellation.js` and `curves.js` have their own rounding (filed as `core-134`), so folding them into the two-decimal `fmt` would change names and intent text that goldens and saved projects hold.

## Problem

**Byte sizes.** Six sites turn a byte count into "KB" / "MB", on two bases under the same labels:

- Decimal (1000): `src/core/gistExtras.js:512-519` (`formatFileSize`, `approx`), `src/core/gistReadiness.js:262`,
  `src/components/layout/ShareGistGroup.vue:226-230` (`sizeWords`, a line-for-line copy of `approx` plus
  `formatFileSize`, which core already exports), `src/components/layout/ShareSheet.vue:127`.
- Binary (1024): `src/components/storage/ExportPopover.vue:115-119`, `src/storage/persistentStorage.js:84-88`.

The same STL reads about 4.6% smaller in the Export popover's piece list than in the gist size refusal. It matters only
near GitHub's limit, where a file the popover calls under the limit is refused as over it.

**The same class, smaller:**

- Two exported `formatMm` with different output: `core/units.js:57` gives "40 mm", `core/timelineLabel.js:111` gives
  "40". Two more private ones at `core/kernel/tessellation.js:279` and `sketch/curves.js:477`.
- Two exported `formatDeg`: `core/units.js:79` and `core/tiltReadout.js:35` (a tenth of a degree, a true minus sign).
- `sizeText` is identical in `FitBadge.vue:38` and `SplitSheet.vue:114`.
- `const clamp` in eight `core/kernel/recipes/joint.*.js` files; `const fmt` in five of them plus `split.js:683` and
  `joint.placements.js:98`.
- The bytes-to-base64 chunk loop three times: `core/shareLink.js:63`, `storage/hostedBackend.js:136`,
  `sketch/imageAsset.js:317`.

Confirmed by grep per helper name. No task covers them (`core-125` removed unused exports, not duplicates).

## Affected files

- The files named above.

## Proposed fix

- One `formatFileSize` (decimal, as the gist limits and every operating system's file manager use) in `src/core/`,
  used by all six sites. Delete `ShareGistGroup`'s copy.
- One shared `clamp` and `fmt` for the joint recipes (in `joint.profiles.js` or a small `recipes/numbers.js`).
- One `bytesToBase64` in `src/core/` used by the three callers (`storage/` and `sketch/` may import `core/`).
- Rename one of each same-named pair so an import cannot pick the wrong one: `timelineLabel.js`'s becomes
  `formatMmBare`, `tiltReadout.js`'s becomes `formatTiltDeg`. `sizeText` moves to `core/units.js`.
- Recipe output must stay byte-identical: `fmt` feeds names and intent text that golden fixtures pin.

## Effort

S

## Testing

- Unit: one spec for `formatFileSize` at 999, 1000, 1024, 999 999, 1 000 000 and 0 bytes; `bytesToBase64` against
  `Buffer` for empty, one byte, a chunk boundary and 1 MB. The existing recipe goldens and
  `src/core/__fixtures__/` comparisons stay green unchanged, which is the proof the shared `fmt` is the same function.
- E2E: none new; the Export popover's size text changes by a few percent, so refresh its snapshot if one shows a size.
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 11, 30 (sizes shown, not behaviour). **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

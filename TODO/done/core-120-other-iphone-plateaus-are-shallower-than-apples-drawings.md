---
title: Use Apple's drawn camera heights for the other iPhone stand-ins
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by core-110
depends: []
status: done
---

**Shipped 2026-12-17.** Every iPhone row with a drawing now takes its plateau height from Apple's sheet 1 and
marks it `verified` for height only; width, length, position and radius stay `estimate`. The figure built in is the
**back-to-camera-glass** distance (the one `iphone-17-pro` already uses, so a pocket clears the lenses), not the
back-to-plateau-face figure the table's "plateau" wording could be read as. All eight sheets were re-rendered and their
extension lines checked: every one draws its camera-glass span from the back glass, and the 17 Pro Max draws 2.55 back plate
to plateau then 1.88 plateau to glass. Final heights: `iphone-17-pro-max` 4.43 (was 4), `iphone-17` 3.45 (2.5),
`iphone-air` 5.68 (5.2), `iphone-16-pro` and `iphone-16-pro-max` 4.28 (3.5), `iphone-16` and `iphone-16-plus` 3.48 (1.5),
`iphone-16e` 1.68 (1.5). The 16e has one camera and no plateau figure, so its 1.68 is back glass to camera glass, labelled so.
No sheet disagreed with the table's figures; the 1.78, 2.05, 1.85 and 3.03 plateau-face figures are not built in. Eight
golden digests moved (`kit.phone:<row>`), recomputed with the repo's own `tessellationCases`/`digestOf`/`evaluate`, since no
regeneration script exists. The SE, the Android rows and TechWeave are unchanged.

## Problem

`core-110` gave `iphone-17-pro` Apple's drawn camera height and read the other drawings in the same pass. Every other
iPhone row with a drawing has a plateau shallower than the figure on it, so a pocket cut from the stand-in leaves the bare
phone resting on its lenses. The files are
`https://developer.apple.com/download/files/accessories/dimensional-drawings/<name>.pdf`, sheet 1, read 2026-12-13.

| Row | Stand-in mm | Sheet figures, mm (label as drawn) | Sheet date |
|---|---|---|---|
| `iphone-17-pro-max` | 4 | 2.55 back plate to plateau; 1.88 **camera plateau** to rear camera glass, so 4.43 | 2025-09-09 |
| `iphone-17` | 2.5 | 1.78 back glass to plateau; 3.45 back glass to camera glass | 2025-09-09 |
| `iphone-air` | 5.2 | 3.03 back glass to plateau; 5.68 back glass to rear camera glass | 2025-09-09 |
| `iphone-16-pro` | 3.5 | 2.05 back glass to plateau; 4.28 back glass to rear camera glass | 2024-09-19 |
| `iphone-16-pro-max` | 3.5 | 2.05 and 4.28, labelled as the 16 Pro | 2024-09-19 |
| `iphone-16` | 1.5 | 1.85 back glass to plateau; 3.48 back glass to camera glass | 2024-09-19 |
| `iphone-16-plus` | 1.5 | 1.85 and 3.48, labelled as the 16 | 2024-09-19 |
| `iphone-16e` | 1.5 | 1.68 back glass to camera glass; no plateau figure | 2025-03-17 |
| `iphone-se-3` | 1.5 | no drawing found (`iphone-se-3rd-gen.pdf` and `iphone-se.pdf` answer 404) | — |

Only the 17 Pro Max label was checked against its meaning. The 17 Pro sheet labels its second span from the back plate but
draws it from the plateau face, so check each sheet's extension lines before building a figure in.

## Affected files

- `src/core/kernel/recipes/phoneModels.js` (and `phoneModels.spec.js`, `kit.phone.spec.js`)
- `src/core/kernel/__fixtures__/tessellation-legacy-golden.json` (one digest per changed row)
- `docs/hardware-library.md`, and the module comment's `TODO/core-120` note

## Proposed fix

For each row above, set the plateau height to the glass figure and pass the sheet as the height's source, as
`APPLE_17_PRO_HEIGHT` does. Width, length, position and radius stay `estimate`. Leave `iphone-se-3` as it is. The SE, the
Android rows and TechWeave do not change.

## Effort

S

## Testing

Unit, tolerance 0.001 mm: each changed row's plateau protrudes its sheet figure with `case: 'none'`, and is `verified` for
height only. **Acceptance**: none. **Regression surface**: `core-057` (named `body` and `plateau` parts, saved legacy
records), and `e2e/phone-library.e2e.js`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Use Apple's drawn camera heights for the other iPhone stand-ins
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by core-110
depends: []
status: open
---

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

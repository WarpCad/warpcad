---
title: Match Camera Module 3's lens to Raspberry Pi's drawing
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: done
---

> **What shipped (2026-12-13).** The diameter only: the `v3` lens barrel is 5.75 mm across, still 3.105 mm tall and
> centred on the sensor block. Q174 (depth) is not answered, so V1's heights stay and lens front to ribbon back is still
> 12.675 mm. The V1 fixture diff names `v3`'s `lens` as its one departure, and one tessellation golden digest moved
> (`raspberrypi.cameraModule:v3`). If Q174 is answered "follow the drawing", that change needs a new finding.

## Problem

Against Raspberry Pi's Camera Module 3 standard drawing
(<https://datasheets.raspberrypi.com/camera/camera-module-3-standard-mechanical-drawing.pdf>, read 2026-12-05) the `v3`
board, holes, sensor footprint and position, lens ribbon and display ribbon agree within 0.1 mm. Two things do not:

| | Drawing | WarpCad |
|---|---|---|
| Lens barrel diameter | ⌀5.75 | 8.1 (+2.35) |
| Front of lens to back of display ribbon | 11.3 | 12.675 (+1.375): ribbon 2.75, board 1.12, sensor block 5.7, lens 3.105 |

Both are V1's. V1's comment on the 5.7 mm sensor block says the drawing shows 3.875 mm for the sensor and that a sticky pad
under it takes the overall height to about 5.68 mm, so the depth may be a measurement of a real part: that is OWNER.md Q174.

## Affected files

- `src/core/kernel/recipes/raspberrypi.cameraModule.js` (`addClassicFamily`, `v3` sensor and lens)
- `src/core/kernel/recipes/raspberrypi.cameraModule.spec.js` and its V1 fixture

## Proposed fix

Make the `v3` lens 5.75 mm across. For the depth follow Q174; until it is answered keep V1's heights and change the diameter
only.

## Effort

S

## Testing

Unit, tolerance 0.001 mm: `v3` lens size 5.75 across; if Q174 says to follow the drawing, the model's total Z span is 11.3.
The V1 fixture diff names each departure. **Acceptance**: none unless a scenario places a camera. **Regression surface**:
`core-015`'s parts list and `core-033`'s colours.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

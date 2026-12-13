---
title: Put the HQ camera mounting holes where Raspberry Pi draws them
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: done
---

> **What shipped (2026-12-13).** One value: the `hq` hole diameter is now 2.5 mm. V1's placement chain already offsets the
> hole by 1.25 mm, the radius of a 2.5 mm hole, so the centres land at exactly ±15 mm with no other change. The drawing was
> read again before the fix. `arducam-hq` is unchanged at ±14.625 mm and 3.25 mm (no Arducam drawing has been read). One
> tessellation golden digest moved (`raspberrypi.cameraModule:hq`), and `docs/primitive-placement.md` now gives the camera
> boards' hole sizes.

## Problem

The `hq` camera's four mounting holes are 29.25 mm apart (centres 4.375 mm in from the edges of the 38 mm board) and
3.25 mm across. Raspberry Pi's CS-mount mechanical drawing
(<https://datasheets.raspberrypi.com/hq-camera/hq-camera-cs-mechanical-drawing.pdf>, read 2026-12-05) dimensions a hole
centre 4 mm in from the side edge and ⌀2.5, and draws the four holes symmetrically, which is a 30 mm spacing. A plate drilled
from the model's holes is 0.75 mm off pitch each way (0.375 mm a hole), outside the ±0.25 mm `testing-055` allowed a hole
centre. The numbers are V1's (`hq_camera-module.js`, `snap(board, 'xy', 'inside+', 1.25).translate([-4, -4, -5])`).
The `arducam-hq` model shares the holes and was **not** compared: no Arducam drawing was read.

## Affected files

- `src/core/kernel/recipes/raspberrypi.cameraModule.js` (`addHqFamily`, `hole1` and its three turns)
- `src/core/kernel/recipes/raspberrypi.cameraModule.spec.js` and its V1 fixture (the diff against V1 must name this departure)

## Proposed fix

For `model: 'hq'` only, place the hole centres at ±15 mm and drill them 2.5 mm. Leave `arducam-hq` as it is unless its
maker's drawing is read. A saved project that subtracts these holes will move them by 0.375 mm: say so in the commit.

## Effort

S

## Testing

Unit, tolerance 0.001 mm: `hq` hole centres at (±15, ±15), size 2.5; `arducam-hq` unchanged; the V1 fixture diff lists only
the `hq` holes and the drilled board. **Acceptance**: none unless a scenario places the HQ camera. **Regression surface**:
`core-034` (the board stays drilled, the holes stay hidden named parts). Docs: any page that gives the HQ hole size.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

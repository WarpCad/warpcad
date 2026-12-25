---
title: Measure surface area from each face's outline, not JSCAD's measureArea
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `core-162`)
depends: []
status: done
---

**What shipped** (2026-12-25): the proposed sum, in one `surfaceAreaOf` helper used by both functions; flat (2D) and
line geometry still go to `measureArea`. The two things left unchecked: an **Offset** of a turned part with a hole did
hand a real document body with such faces to `measure` (a 30 x 20 x 10 mm plate with an 8 mm hole, turned 30° about Z,
Offset -1 mm, read 1711.79 mm² instead of 1838.79), and nothing else tried did. The other readers: JSCAD's booleans
split by the same planes and return broken solids after such an Offset, filed as `core-166`.

## Problem

`analyseGeometry` and `intersectionOf` (`src/core/kernel/measure.js`) take surface area from
`measurements.measureArea`. JSCAD measures each face along a plane whose normal is the sum of one unit normal per
corner, so a face with corners along a straight edge (noise for a normal) or bowed inward reads wrong. The number is
shown to users as `surfaceAreaMm2` by the Assistant's and MCP server's `measure` tool; `intersectionOf`'s area also
feeds an overlap's `thicknessMm`.

Measured 2026-12-25 (`core-162`):

- A right-angled wedge, 10 mm legs, 1 mm thick, four corners along its long side bowed inward by 0.0005 mm: true area
  134.13 mm², `analyseGeometry` returns 34.14 mm² (equal bow) or -65.85 mm² (curved bow). Volume is right.
- A drilled box, a tee and a cube with a boss, after `makeWatertight`, over 40 placements each: from 516 mm² low to
  203 mm² high. The same solids before repair measure exactly.

Not checked: which document features hand `analyseGeometry` a solid with such faces (unrepaired boolean results did
not), and whether the other readers of `poly3.plane` (printability, overhang) are affected on repaired solids.

## Affected files

- `src/core/kernel/measure.js` and `src/core/kernel/measure.spec.js`

## Proposed fix

Sum `Math.hypot(...newellOf(vertices)) / 2` over the faces (`newellOf`, `kernel/watertight.js`), in both places.

## Testing

- **Unit:** the wedge above measures 134.13 mm² within 0.01; a repaired, turned drilled box measures the same as
  before repair. Existing `measure.spec.js` stays green.
- **Acceptance scenarios that could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

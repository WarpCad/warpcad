---
title: Measure bed faces in layFlat without JSCAD's measureArea, which can read a large face as 0
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `core-160`)
depends: []
status: open
---

## Problem

`layFlat` (`src/core/printPrep.js`), which **File ▾ → Export… → Print pieces** uses to choose which face a piece rests
on, ranks faces by `geometries.poly3.measureArea`. That function measures along a plane whose normal is the sum of a
unit normal per corner, however little the outline bends there. A face with several corners bowed slightly inward along
one side can have normals that cancel (area reads 0) or point backwards (area reads negative), and `layFlat` then skips
it (`!(area > 1e-9)`), so a smaller face is chosen.

Measured 2026-12-25 on a constructed shape only: a right-angled wedge, 10 mm legs, 1 mm thick, with four corners along
its long side bowed inward by 0.0005 mm. Both 49.99 mm² caps read 0 and `layFlat` reports a 10 mm² bed face. No
boolean result or imported file has been seen to do this.

## Affected files

- `src/core/printPrep.js` and `src/core/printPrep.spec.js`

## Proposed fix

Sum each face's area from its outline (the Newell vector, half its length), which does not depend on corner normals.
Take the plane's normal from the same vector for the faces it ranks.

## Testing

- **Unit:** the wedge above lays on a cap (`bedFaceAreaMm2` 49.99 within 0.01). Existing `printPrep.spec.js` stays green.
- **Acceptance scenarios that could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

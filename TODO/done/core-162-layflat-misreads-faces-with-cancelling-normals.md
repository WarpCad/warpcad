---
title: Measure bed faces in layFlat without JSCAD's measureArea, which can read a large face as 0
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `core-160`)
depends: []
status: done
---

**What shipped (2026-12-25).** The fault was wider than the Problem below says. Repairing a turned boolean result
(`makeWatertight`, which Print pieces runs first) leaves corners along straight edges, where JSCAD's unit corner
normals are rounding noise. A 30 x 20 x 10 mm plate with a drilled hole, turned 30 degrees about X, Y and Z, was laid
on a 300 mm² side instead of its 550 mm² face, and flagged "may need supports". `layFlat` now reads each face's Newell
vector (`newellOf`, exported from `kernel/watertight.js`) and uses it where JSCAD's plane or area disagree with it, for
both the ranking and the support hint. Where they agree, JSCAD's values are kept, so equal faces tie as before: across
880 solids (11 shapes, 40 placements, raw and repaired) the output is identical on every solid without a disagreeing
face, and the 58 that differ were all wrong before. The same JSCAD measure gives the Assistant's `measure` tool a wrong
surface area (filed `core-164`).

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

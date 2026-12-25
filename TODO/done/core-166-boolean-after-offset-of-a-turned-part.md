---
id: core-166
title: A boolean after Offset on a turned part returns a broken solid
category: core
kind: finding
priority: high
model: opus
milestone: none — Findings table (filed 2026-12-25 by `core-164`)
depends: []
status: done
---

**What shipped** (2026-12-25): the proposed cut. `cutUnsteadyFaces` in `offset.js` triangulates, with its own corners,
each face of an Offset result that has a corner on a straight side (the narrower test was that rule, not "the plane
disagrees", since an unturned part's planes are right only until a transform). No corner moves. Offset then turn then
bisect was broken too and is now right, as is `sectionOutline` after an Offset. A sweep of 1,600 parts: 1,157 of 7,905
later operations broken before, 0 after; 56 splits once refused as "no room" now work, and 3 tongue splits that returned
broken pieces are now refused. In the app, built at its normal resolution, the drive's sphere subtract and union rows
came out right even before the fix and the bisect did not: which rows fail depends on the engine's rounding.

## Problem

Offset on a turned part with a hole returns faces whose JSCAD plane (`poly3.plane`, a sum of one unit normal per
corner) is wrong, because `makeWatertight` leaves corners along straight edges and `offsetSolidWithReport` keeps
them. JSCAD's booleans split polygons by that plane, so any later union, subtract, intersect, bisect or split with
joint can return a solid with holes in it and the wrong volume. Turning the part after the Offset does the same,
since a transform recomputes the planes.

The part: a 30 x 20 x 10 mm cube less an 8 mm cylinder, turned 30 degrees about Z, then Offset. The Offset result
itself is closed, with the right volume. Measured 2026-12-25 (`core-164`), open edges by
`openEdgesOf(makeWatertight(...))`:

| Offset, then | Turn | Open edges | Volume, mm³ (unturned control) |
|---|---|---|---|
| -1 mm, subtract an 18 mm sphere at the centre | 30° Z | 36 | 2289.5 (2155.1) |
| 2 mm, subtract the same sphere | 30° Z | 30 | 8835.4 (8620.8) |
| -1 mm, union with the sphere | 30° Z | 36 | 5294.4 (5160.0) |
| -1 mm, subtract the sphere | 10, 20, 30° | 20 | 2198.9 (2155.1) |
| 2 mm, union with the sphere | 30, 30, 30° | 34 | 11697.0 (11625.7) |
| -1 mm, bisect on Z at 1 mm | 30° Z | 34 and 45 | 392.5 + 2460.2, which is 554 mm³ short of 3406.5 |

The unturned part has 0 open edges in every case. A plain box is unaffected. Giving each face of the Offset result
the plane of its outline (`newellOf`) before the subtract gives 0 open edges and exactly the control volume, so the
planes are the cause.

Offset is not on the Operations toolbar: a user reaches it through the Assistant's or MCP server's `operate` tool, or a
project file that already holds it.

**Other readers of these planes, checked the same day.** `measure`'s surface area was wrong and is fixed
(`core-164`). Print pieces' bed face is right (`core-162`). The thinnest-wall check is unaffected (no concave face,
same minimum turned or not). The hinge edge finder and the flush check compute their own outline normals. Not
measured: `sectionOutline` (`kernel/recipes/joint.common.js`), which takes a cut face's segment normals from the
planes; the ASCII STL size estimate reads them for a byte count only; `topopt/extract.js` also returns a repaired
solid.

## Affected files

- `src/core/kernel/offset.js` and `src/core/kernel/offset.spec.js`

## Proposed fix

Make the Offset result one JSCAD measures correctly: triangulate (`triangulateFace`, keeping every corner) each
face whose `poly3.plane` disagrees with its outline. Setting `polygon.plane` alone is not enough, because the next
transform computes it again.

## Testing

- **Unit:** the rows above through `evaluate` give 0 open edges and the control volume within 0.01 mm³; Offset
  results that are right today keep their polygons.
- **Acceptance scenarios that could break:** 11 (export). Re-run `offset.spec.js`, which holds the closed Offset
  findings' cases.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

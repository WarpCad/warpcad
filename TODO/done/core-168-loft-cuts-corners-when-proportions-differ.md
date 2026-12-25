---
title: Loft cuts corners off when the two outlines differ in proportion
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-25 (found by step2warpcad's core-009)
depends: []
status: done
---

**Shipped 2026-12-25.** Neighbouring slices with the same number of points are joined corner to corner when that
gives clearly flatter walls than joining by distance round the outline, which is still how different counts and corners
that do not correspond are joined. A starting corner the old matching got wrong is also corrected (an L whose arm goes
from 4.9 to 4.7 mm; a squashed hexagon). No Loft in the repository changes its rings; 50 synthetic airfoil combinations
moved their start by one point (0.1 mm³ or less in the three inspected).

Two results to know:

1. A rectangle to a rhombus is joined corner to corner, as asked, but the solid is 600 mm³ against 716.667 before and
   800 with smooth walls, so it is **further** from the smooth shape. The walls are warped and the kernel appears (not
   confirmed) to split each one inward. A square to a diamond was already like that (1200 mm³, smooth 1600). Filed as
   `core-171`.
2. In a Twist sweep of 16 × 6 on 20 × 10 the solid slips to the next corner between 64.6° and 64.7°. It did before, and
   the step is now larger: 686 mm³ built (554 before), 223 mm³ with smooth walls (98 before). Filed as `core-173`.

A point in the middle of a straight side still makes the counts differ (`core-172`).

**For the release notes** (`CHANGELOG.md` is generated from commit subjects, so the commit subject says it too): a saved
project with a Loft between outlines of the same corner count and different proportions changes shape when next opened.
The 20 × 10 to 16 × 6 mm block, 6 mm tall, goes from 867.2 to 872.0 mm³; a rectangle to a rhombus goes from 716.7 to
600 mm³.

## Problem

The request, as written in `TODO/NEW-TODO.md` ("kernel: Loft cuts corners off when the two outlines differ in proportion"):

> Found by step2warpcad's `core-009`, WarpCad 1.36.0, through `parseProject` and `loadEntries`; not looked at on screen. A Loft between a 20 × 10 mm rectangle and a 16 × 6 mm one 6 mm above it, both centred,
> should be a block with four flat slanted sides: 8 corners and 872.0 mm³. It has 12 corners and 867.2 mm³: the lower outline gets extra points at (10, 3.182) and (-10, -3.182), the upper one at (±6.667, ±3), and
> faces run from a corner of one outline to the middle of a side of the other. With 16 × 8 mm above, the same proportions, it is right (976.0 mm³). Cause: `loftRings` (`src/sketch/resample.js`) pairs points by
> their distance along the outline, not corner with corner. Repro: a sketch of two slices, Z 0 and 6, one centred rectangle in each with the sizes above, extruded with **Loft**. Fix idea: when both outlines have the
> same number of corners, pair them in order. Then a slanted chip package from a STEP file could be one step with sizes to type, where step2warpcad now needs two crossing outlines and an Intersect.

The solid is wrong with no message, and the numbers look plausible (0.6 % of the volume here).

## Affected files

- `src/sketch/resample.js` (`loftRings`, `sharedStations`) and `resample.spec.js`
- `src/core/kernel/registry.js` (`primitive.sketch`, the Loft branch) calls it; probably no change
- `src/core/analysis/aero/planform.spec.js` also calls `loftRings`

## Proposed fix

When every outline has the same number of corners, pair them in order: vertex *i* of one with vertex *i* of the next, from the
corresponding start `rotateToMatch` finds. If more points are asked for (`resolution`), split the same edge into the same number
of parts on every outline, so the pairing holds.

Not worked out yet:

- **Same count, different shapes.** Two airfoils of 80 points each, with the points at different places along the chord, are
  paired correctly by distance today (`sketch-008`). Pairing them by index could bring back the skew that task fixed. Decide
  how to tell this from a rectangle to a rectangle, and test it: for example, pair by index only when the corners are real
  corners (a sharp turn), or when the pairing's worst twist is the smaller of the two.
- **The start vertex.** Pairing in order is only as good as the start. `rotateToMatch` compares shapes by distance along the
  outline, so check that it picks the right corner when proportions differ, 20 × 10 to 10 × 20 included.
- **Different counts** (a rectangle to a circle or a hexagon) keep today's method.
- **Saved projects.** The kernel rebuilds from the sketch, so an existing Loft with outlines like these changes shape when it
  is next opened. That is the fix, but say it in the changelog.

"One step with sizes to type" for `step2warpcad` is what this makes possible there. It is not work in this repository.

## Interaction model

Does not apply: Loft's controls do not change, only the solid it makes.

## Documentation

- **Page:** `docs/sketch-mode.md` ("Tapered and twisted lofts"): a sentence saying outlines with the same number of corners are
  joined corner to corner. **Example:** the 20 × 10 to 16 × 6 mm block, 6 mm tall. **Media:** none needed.

## Effort

M

## Testing

- **Unit:** `resample.spec.js`: 20 × 10 to 16 × 6 gives 4 points on each ring, corner to corner; 16 × 8 is unchanged; 20 × 10 to
  10 × 20; three slices; opposite windings; a different first vertex; `resolution` above the corner count. The
  `sketch-008` airfoil cases stay green, plus two different airfoils with the same point count.
- **Unit, kernel:** the built solid has 8 corners and 872.0 mm³ (`toBeCloseTo`, 3 places; the prismatoid formula gives
  6 / 6 × (200 + 4 × 144 + 96) = 872), 976.0 mm³ for 16 × 8, and is closed. Degenerate: a repeated point, and a point in the
  middle of a straight side, which makes the counts differ.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`, navigating to `/`: the repro's two slices with **Loft**; read the volume.
- **Viewports and engines:** laptop for the drawing; all three engines (kernel results).
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008` (trailing edge to trailing edge), `sketch-010` (twist sign).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Ignore points in the middle of a straight side when a Loft matches corners
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: done
---

**Shipped 2026-12-26.** When a Loft's slices have different numbers of points, points that only lie along a straight
side are no longer counted as corners. The outlines are matched on their real corners, and each side point is placed at
the same share along the matching side of every other ring, so no drawn point is lost. The rule, its tolerance and the
rejected options are in `docs/decisions/geometry-kernel.md`, "Loft corner matching".

**Limit: when every slice has the same number of points, the Loft is built exactly as before.** 5 points over 5 points
with the extras on different sides still gives 869.576 mm3 where 872 is right (`core-180`). Rounded rectangles with a
point in the middle of a side are not improved, because they count as curves (`core-181`).

Volumes in mm3, slices 6 mm apart, before (unreleased code with `core-171`) and after:

| Lower / upper | Before | After |
|---|---|---|
| 20x10 / 16x6 with 1 extra point, or 3 on one side | 869.576 | 872 |
| 20x10 with 1 / 16x6 with 2 | 846.242 | 872 |
| 20x10 / 10x20 with 1 | 1200 | 1300 |
| 20x10 / rhombus with 1 | 850 | 800 |
| 20x10 / trapezoid with 1 | 1051.087 | 1050 |
| L / L with 1 | 1683 | 1692 |
| Triangle / triangle with 1 | 542.053 | 560 |
| Three slices of 5, 4, 4 points | 1841.576 | 1844 |
| 32 Points per slice | 869.576 | 872 |
| Twisted +30 / -30 degrees with 1 extra | 813.600 / 851.176 | 834.487 both |

Unchanged: 20x10 / 16x6 without extras (872), 16x8 with 1 extra (976), rounded rectangles with 1 extra on one
(847.766). Old and new modules compared exactly: rings identical on 3,888 airfoil pairs, 144 flat-bottomed sections,
243 circle, ellipse and regular-polygon pairs, 75 rounded-rectangle pairs and the tugboat fixture's 2 Lofts; rings and
built polygons identical on 3,000 equal-count Lofts, 48 polygon-to-circle or airfoil Lofts and 237 sampled from the
others. The two wing fixtures were not compared (outlines stored as curves). Of 3,155 random polygon pairs with extras,
3,104 changed, all to or towards the volume of the same outlines without the extras; no vertices were lost, and the 1 in
8 checked for closure were all closed.

One `core-168` unit test was deleted, "a point in the middle of a straight side on one outline only keeps the
by-distance pairing": it pinned this bug.

**Release note:** the combined paragraph in [core-171](core-171-warped-loft-walls-all-split-inward.md) covers this too.

## Problem

Loft joins two outlines corner to corner only when they have the same number of points (core-168). One extra point in
the middle of a straight side, such as a 5-point upper outline over a 4-point rectangle, makes the counts differ, so
they are joined by distance round the outline again and corners are cut off when the proportions differ.

Since `core-171` (curved walls built on the smooth surface) the 5-point upper outline over a 20 x 10 mm rectangle (the
16 x 6 mm case) builds 869.6 mm3, up from 867.2. The target is still 872.

## Affected files

- `src/sketch/resample.js` (`loftRings`, `inOrderShift`) and `resample.spec.js`

## Proposed fix

Count and match only points where the outline turns. Put the straight-side points back on the matching side of every
ring, so the point count stays shared and no vertex is lost.

## Testing

- **Unit:** 20 x 10 to 16 x 6 with a point added to the middle of one upper side gives 872 mm3 and a closed solid; an
  airfoil, a circle and a rounded rectangle are unchanged.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`, the same case drawn as a Line outline.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Documentation:** `docs/sketch-mode.md`, "Tapered and twisted lofts".

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

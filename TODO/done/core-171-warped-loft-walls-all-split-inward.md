---
title: Choose the diagonal of each warped Loft wall
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: done
---

**Shipped 2026-12-26.** A Loft wall that is not flat gets one extra point at the middle of the smooth (ruled) wall and
four triangles round it, where it had two. The point is inside the wall, so neighbours and caps are untouched and the
solid stays closed. A wall whose triangles stray no more than 1/20,000 of the longer outline's perimeter is built as
before. The options and measurements are in `docs/decisions/geometry-kernel.md`.

**The cause in the title and Problem was wrong.** The split was not always inward. The kernel always uses the diagonal
from lower point i to upper point i + 1, which is inside the smooth wall when the upper outline is turned one way and
outside when turned the other, so left and right twists, and mirrored Lofts, came out different sizes. So no diagonal
is "chosen": neither is nearer the smooth wall.

Figures: rectangle to rhombus 600 to 800 mm3, square to diamond 1,200 to 1,600 mm3, a 20 mm square twisted 30 degrees
6,309 one way and 8,976 the other to 7,643 both ways. Lofts with only flat walls, gears, threads and bolts are
unchanged. One thing can stop building: a rim Fillet on a rectangle-to-rhombus-to-rectangle Loft was accepted at 0.2
and 0.5 mm only because of how the diagonal leaned, and is now refused as "not prismatic".

**For the release notes** (`CHANGELOG.md` is generated from commit subjects). This note covers `core-168`, `core-172`,
`core-173` and `core-178` too, so paste these three paragraphs only. Every "from" figure is what the last release, v1.36.0, builds:

> A saved Loft can change size when next opened. Outlines with the same number of corners and different proportions are
> now joined corner to corner (a 20 x 10 to 16 x 6 mm block, 6 mm tall, goes from 867.2 to 872.0 mm3), and curved walls
> are now built with the smooth surface's volume (a 20 x 10 mm rectangle to a rhombus goes from 716.7 to 800 mm3; a
> two-slice wing with washout is about 0.2 to 0.3 % lighter; a 20 mm square twisted 30 degrees is 7,643 mm3 whichever
> way it turns). Points in the middle of a straight side no longer stop a Loft joining corner to corner when the slices
> have different numbers of points (a 16 x 6 mm outline with one such point over 20 x 10 mm, 6 mm tall, goes from 867.2
> to 872 mm3; a rhombus with one such point over the rectangle goes from 729.2 to 800 mm3). A rim Fillet on a Loft with
> curved walls may now be refused.
>
> A slice's Twist now turns the Loft by the angle typed. Before, past about 30 to 65 degrees depending on the outline, the
> solid slipped to the next corner. A 20 x 10 mm rectangle to a 16 x 6 mm one, 6 mm tall and twisted 90 degrees, goes from
> 972 to 592 mm3, and a 20 mm square twisted 90 degrees from 2,400 to 1,600 mm3, because the walls run straight between
> slices and the middle narrows. Add slices for a fuller twist. Where the walls would run through each other, mostly past
> 130 degrees between two slices, corners are joined to the nearest ones as before.
>
> A Loft of mirrored outlines is now the mirror image of the original, so some saved Lofts between irregular outlines
> change shape when opened: a 15 x 20 mm L with 4 mm arms under a 16 x 6 mm rectangle, 6 mm tall, goes from as little as
> 450 to 703 mm3. Rectangle and circle Lofts do not change.

## Problem

A Loft wall between two edges that do not run the same way is not flat, so it is built as two triangles. The kernel
appears (not confirmed) to split every such wall along the same diagonal, inward, which takes volume out of the solid.
Both cases below are centred outlines 6 mm apart. "Smooth" is the volume with walls ruled straight from each point of
the lower edge to the matching point of the upper one.

| Lower to upper | Built, before core-168 | Built, after core-168 | Smooth walls |
|---|---|---|---|
| 20 x 10 mm rectangle to 20 x 10 mm rhombus | 716.667 mm3 | 600.000 mm3 | 800 mm3 |
| 20 mm square to diamond with 20 mm diagonals | 1200.000 mm3 | 1200.000 mm3 | 1600 mm3 |

So core-168, which joins the rectangle and rhombus corner to corner as asked, made that solid **further** from the
smooth shape. The square to diamond was already like this.

## Affected files

- `src/core/kernel/registry.js` (`primitive.sketch`, the Loft branch, `extrudeFromSlices`)
- `src/sketch/resample.js` if the fix is extra points along a warped wall

## Proposed fix

First confirm the split by reading the built polygons. Then choose each warped wall's diagonal (the one nearer the
smooth surface), or divide warped walls finely enough that the choice stops mattering. Keep the solid closed. The
herringbone and bevel gears also use `extrudeFromSlices` and must not change.

## Testing

- **Unit, kernel:** both rows above within a stated tolerance of the smooth volume, closed; flat-walled Lofts (872,
  976, 1300 mm3) unchanged to 3 places; a twisted Loft stays closed and symmetric under mirrored twist.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`, a rectangle to a rhombus, read the volume.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Documentation:** `docs/sketch-mode.md`, only if what a user sees needs saying.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

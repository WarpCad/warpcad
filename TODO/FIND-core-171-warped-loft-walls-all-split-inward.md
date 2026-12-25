---
title: Choose the diagonal of each warped Loft wall
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: open
---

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

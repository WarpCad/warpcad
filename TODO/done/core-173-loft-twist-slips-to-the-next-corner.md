---
title: A twisted Loft jumps near 64 degrees as the solid slips to the next corner
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: done
---

**What shipped (2026-12-26).** Corners are matched on the outlines before their Twist (`loftRings` takes an optional
`untwistedMm` per slice, passed by `registry.js`) and the points turn afterwards, so a typed Twist turns the Loft by that
angle. Larger than the proposed fix in two ways. Round outlines (12 or more evenly spaced points on a circle) are matched
as before. A pair whose straight walls would cross, or whose waist falls under 1 % of the smaller end's area
(`src/sketch/loftWalls.js`), goes back to the previous joining with no message, so **a jump remains, much later**: a Twist
is followed to 144.5 degrees for 20 x 10 to 16 x 6 mm, 168.5 for equal squares or rectangles, 169.5 for a hexagon, 134 for
an L, 133 for a 2412 wing, and a median of 133.5 (minimum 46.5) over 200 random irregular pairs. From 0 to 90 degrees both
ways the rectangle pair is 592 + 280 cos(twist) mm3 and no 0.1 degree step between 60 and 70 reaches 0.5 mm3. Saved
twisted Lofts change shape when opened (OWNER.md Q319). Filed `ui-230`, `core-183` and `ai-093`. The unit test
for closedness after a cut and a union was never seen red for the bug (it failed first on a missing import); the e2e test
was red against the old source (935.551 mm3 at 64.7 degrees where 711.66 is expected).

## Problem

Sweep the upper slice's **Twist** on a Loft from a 20 x 10 mm rectangle to a 16 x 6 mm one, 6 mm up. Between 64.6 and
64.7 degrees the upper outline is joined from the next corner, so the solid changes shape all at once. It did this
before core-168 too. Since `core-171` the built solid has the smooth walls' volume:

| | 64.6 degrees | 64.7 degrees | Step |
|---|---|---|---|
| Built solid, before core-168 | 366.8 mm3 | 920.5 mm3 | 553.7 mm3 |
| Built solid, after | 712.1 mm3 | 935.6 mm3 | 223.5 mm3 |
| Smooth walls, before | 677.1 mm3 | 775.6 mm3 | 98.5 mm3 |
| Smooth walls, after | 712.1 mm3 | 935.6 mm3 | 223.5 mm3 |

**Since `core-172`, this reaches more Lofts.** With one extra point in the middle of a side on the upper rectangle, the
Twist sweep used to be smooth (913.0 mm3 at 64 degrees, 913.1 at 65) and now jumps from 714.7 to 936.4 like the 4-point
Loft. The starting corner is now chosen in `planLoft`.

## Affected files

- `src/sketch/resample.js` (`rotateToMatch`, `lineUpShift`) and `resample.spec.js`

## Proposed fix

The typed Twist is known where the slices are built, so match starting corners on the outlines before the twist and
turn afterwards, or pass the twist in as the expected turn. Keep `sketch-010` (twist sign).

## Testing

- **Unit:** the sweep from 0 to 90 degrees has no step above a stated tolerance; 0 degrees stays 872 mm3. Run the sweep again with a fifth point in the middle of a side of
  the upper outline.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`, two Twist values either side of 64.65.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-010`.
- **Documentation:** none unless what a user sees changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

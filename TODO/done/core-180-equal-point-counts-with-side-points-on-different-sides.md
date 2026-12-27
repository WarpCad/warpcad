---
title: A Loft with equal point counts still cuts corners when the side points are on different sides
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-172)
depends: [core-172]
status: done
---

**Shipped 2026-12-26.** The equal-count gate in `chooseLoftPlan` is gone, and a joint with every point counted now
passes as corner to corner only if, where both outlines have as many real corners, every corner meets a corner. The
reported case is 872 mm3. Figures and limits are in `docs/decisions/geometry-kernel.md`, "Equal point counts".

**Release note:** saved Lofts with points along straight sides can change size when opened: about 1 % at the median
(4 % with a typed Twist), some much more. No drawn point is lost.

## Problem

`core-172` looks past points in the middle of a straight side only when the slices have different numbers of points.
With 5 points over 5 points and the extra points on different sides, a 20 x 10 to 16 x 6 mm Loft, 6 mm tall, still
gives 869.576 mm3 where 872 is right. A user sees the same bug `core-172` fixed.

**After `core-173` (2026-12-26):** unchanged. The fix now belongs in `chooseLoftPlan(rings, asTheyStand)`, which takes
`{ built, untwisted }` rings.

## Affected files

- `src/sketch/resample.js` (`chooseLoftPlan`, `jointBetween`) and `resample.spec.js`

## Proposed fix

Removing the equal-count gate in `chooseLoftPlan` corrects about 340 of the 900 or so random cases that miss. The rest
need the in-order check to stop accepting corners joined to the middle of a side. Outlines that are already right must
not change: compare rings old against new as `core-172` did.

## Testing

- **Unit:** the case above gives 872 mm3 and a closed solid; airfoils, circles and rounded rectangles are unchanged.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`.
- **Documentation:** `docs/sketch-mode.md`, "Tapered and twisted lofts" (drop "every point counts").

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

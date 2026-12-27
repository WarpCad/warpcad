---
title: A rounded rectangle with a point in the middle of a side is still matched by every point
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-172)
depends: [core-172]
status: done
---

**Shipped 2026-12-27.** A point in line with a straight side of a rounded outline is looked past when a neighbouring slice's
sides and arcs run the same way. The reported case is 850.915 mm3. Rule, figures and limits are in
`docs/decisions/geometry-kernel.md`, "Straight sides of rounded outlines". No e2e case was added: nothing but the volume
changes, and `registry.spec.js` builds the solid through the evaluator.

**Release note:** a saved Loft with a point on a straight side of a rounded rectangle or slot can change size when
opened: 0.7 % or less at the median and 25 % at most without a Twist (1.8 % and 37 % with one), in 1,000 random shapes
per case. No drawn point is lost.

## Problem

A rounded rectangle counts as a curve, so `core-172` does not look past a point in the middle of one of its straight
sides. With one such point on one of two rounded rectangles the Loft builds 847.766 mm3, the same as before `core-172`.

## Affected files

- `src/sketch/resample.js` (`onStraightSide`) and `resample.spec.js`

## Proposed fix

Find straight sides in outlines that mix sides and arcs, without flattening the samples of an airfoil or an ellipse.

## Testing

- **Unit:** the rounded pair with a side point builds as the pair without it; airfoils and ellipses are unchanged.
- **Viewports and engines:** unit only unless what is drawn changes.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Documentation:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: One Loft plan serves every slice, so a slice with another number of corners can cancel a mend
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-180)
depends: [core-180]
status: done
---

**Shipped (2026-12-28).** Each neighbouring pair now decides for itself. The corners-only matching is planned for the whole
Loft, and only a pair that would lose the corner match it has goes back to counting every point; a mixed plan whose walls
would cross where the old ones do not is refused. Driven by script on a production build, Chromium, Firefox and WebKit
1440x900: the two Lofts of three slices read 1776 mm3 (20 x 10, 8 x 16, house; 1676 before, in Chromium on a build of
`HEAD`) and 1396 mm3 (20 x 10, 16 x 6, house), and both exported with 0 open sides. **Saved Lofts of three or more slices
with such points can change shape**, covered by `TODO/OWNER.md` Q328. Rules, figures, rejected rules and leftovers are in
`docs/decisions/geometry-kernel.md`, `core-195`.

**For the release notes** (`CHANGELOG.md` is generated from commit subjects): "In a Loft of three or more slices, one
slice with another number of corners no longer stops the others joining corner to corner; some saved Lofts change shape."

## Problem

A Loft has one matching plan for all its slices. With three slices where one has another number of real corners, the
corners-only matching can be refused for the whole Loft, and the pair that does have equal corners stays matched by
every point: a corner joined to a side point, as before `core-180`. Measured on random shapes: 227 of 2,000 such Lofts,
a median of 2 % off the volume without the side points, at most 22 %.

## Affected files

- `src/sketch/resample.js` (`chooseLoftPlan`, `cornersMeet`, `planLoft`) and `resample.spec.js`

## Proposed fix

Judge the side points per neighbouring pair, so the pair with equal corners is matched on corners whatever the third
slice is. Ring length and station order are shared by all slices, so this needs design. Compare old and new rings as
`core-180` did, and report how many saved Lofts would change.

## Effort

M

## Testing

- **Unit:** three slices, two with a side point on different sides and one with another number of corners: the equal
  pair has the volume it has without the points (tolerance 1e-6 mm3); closed solid; no drawn point lost.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-172`, `core-180`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

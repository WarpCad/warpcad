---
title: Ignore points in the middle of a straight side when a Loft matches corners
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: open
---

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

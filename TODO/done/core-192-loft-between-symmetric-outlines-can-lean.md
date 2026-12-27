---
title: A Loft between two symmetric outlines can lean to one side
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-178)
depends: [core-178]
status: done
---

**Shipped (2026-12-27).** A rectangle has no vertex on its line of symmetry, so a Loft joined by distance started at a
corner and every wall leaned. A last step in `chooseLoftPlan` (`evenedOut`) now lines such pairs up where the common
line of symmetry, through each outline's own centre, crosses them, adding a temporary point where there is no vertex.
The finding's "The volume is the same either way round" was wrong: the lean changed volumes too (a 5 mm radius circle
under a 6 x 16 mm rectangle was about 424 mm3 and under 16 x 6 about 515; both are now 531.81). **Saved Lofts between
symmetric outlines change shape.** Figures by family and the reasoning are in `docs/decisions/geometry-kernel.md`,
`core-192`.

Limits: at a large Twist, where the even walls would cross and the old ones do not, the old walls are used (a
20 x 10 mm rectangle under a 6 mm hexagon steps from about 444 to 586 mm3 near 120 degrees, a step it did not have);
a rectangle under a rhombus or a square under a diamond still leans, being joined corner to corner; more than 256
shared stations keeps the old walls; an explicit high resolution may place the extra points unevenly. One `core-181`
test number changed (480.196472 to 482.194969): it had recorded a leaning joint.

## Problem

Where both outlines are each their own mirror image, as a rectangle and a circle or a hexagon, the walls can lean one
way, so the solid is not quite symmetric. The volume is the same either way round. Two starts tie and the old one
(farthest +X) is kept.

## Affected files

- `src/sketch/resample.js`, `resample.spec.js`

## Proposed fix

Match from the line of symmetry, not from one of the two tied corners, when both outlines share it.

## Testing

- **Unit:** rectangle to circle and rectangle to hexagon give rings that are mirror images of themselves.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `core-168`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

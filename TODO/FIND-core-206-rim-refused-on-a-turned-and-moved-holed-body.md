---
title: A Fillet or Chamfer is refused on some upright bodies with a hole that were turned and moved
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-187)
depends: []
status: open
---

## Problem

The rim sweep refuses with `the rim profile's slices do not correspond — contour 2 of the cross-section has no inset
ring whose corners sit where a …mm inset puts them … please report it` on plain upright bodies that have a hole.

Reproduced 2026-12-27, the same before and after `core-187`, in Node with `filletRim` / `chamferRim`, radius 1,
`orientation: 'z+'`: a 20 × 15 × 10 mm cuboid less a 2 mm radius cylinder (24 segments, centre X 2), then
`rotateZ(0.3)` and `translate([123.4, -56.7, 8.9])`. Both ops refuse. Unmoved, moved only, or turned only, both work.
Over 250 random upright holed bodies: refused 179 turned and moved, 30 moved only, 19 turned only, 0 neither.

## Affected files

- `src/core/kernel/fillet.js` (`sidesInBaseOrder`), `src/core/kernel/offset.js`

## Proposed fix

Find why the corner match fails away from the origin (a hole's section corners carry rounding that the inset ring's do
not) and match with a tolerance that scales with position, or section the body in a frame moved to the origin.

## Testing

- **Unit:** the case above and a random sweep of turned and moved holed bodies are accepted, with the same volume as
  unmoved.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

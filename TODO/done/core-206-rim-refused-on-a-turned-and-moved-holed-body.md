---
title: A Fillet or Chamfer is refused on some upright bodies with a hole that were turned and moved
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-187)
depends: []
status: done
---

**Shipped 2026-12-28.** The cause was not rounding away from the origin, so neither proposed fix was used. The
section keeps leftover corners in the middle of straight edges, where a boolean's cuts met them, and
`expansions.offset` slides such a corner along the edge (up to 0.34 mm). `dropStraightCorners`
(`src/core/kernel/fillet.js`) removes them from the section before it is inset; the body is not touched. Over 250
random holed bodies in each placement, refusals went from up to 228 to none, and builds that already worked are
unchanged. One `core-176` test row became its own test: that Loft's 0.02 mm Chamfer now builds.

**For the release notes** (`CHANGELOG.md` is generated from commit subjects): Fillet and Chamfer no longer refuse some
parts with a hole, most often after the part was turned and moved.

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

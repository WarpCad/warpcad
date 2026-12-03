---
title: Right-hand thread crests are further off round than left-hand ones
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-100
depends: [core-100]
status: open
---

## Problem

`pushWalls` (`src/core/kernel/thread.js`) always splits a twisted wall quad from `lower[i]` to `upper[j]`. On a
right-hand thread that diagonal spans two bearing steps, so it falls about four times further inside the crest circle
than on a left-hand one. Measured on the mesh at the default ring counts after `core-100`: right hand M4 80 µm, M6 58,
M8 49, M20 86; left hand 20, 14, 12, 21. A right-hand M4 also loses 3.7 % of its volume against a 360-ring reference.

## Proposed fix

Tried in `core-100` and reverted: split right-hand thread walls along the other diagonal (`b–d`), keep `a–c` for
left hand and the nut's collar, and keep a hole's triangles the solid's turned inward. Crests then match the left hand
(M4 20 µm), the nut tests pass and rod and hole fit with no interference. One cut opens: `thread.rod` M16 buttress
right. Its block's top face keeps a pair of sliver triangles lying on each other along an 80 nm by 18 mm strip, so at
the weld one edge is used four times. Teach the cleanup (`watertight.js` or `flatFaces.js`) to drop such a pair, then
apply the split. Choosing the shorter diagonal quad by quad is worse (flat triangles, a moved box).

## Affected files

- `src/core/kernel/thread.js`, `src/core/kernel/flatFaces.js` or `watertight.js`
- `src/core/kernel/recipes/thread.rod.spec.js`, `src/core/kernel/watertightThreadCut.spec.js`,
  `bench/thread-cut-sweep.mjs`

## Effort

M to L

## Testing

- At the default counts, a right-hand crest dips no further than the chord does, for M4, M20 and a two-start M6.
- The 80-setting sweep reads 0 open edges, no flat triangle and no moved box; confirm the cuts in CuraEngine 5.13.0.
- A nut's bore stays the hole cutter's surface triangle for triangle; rod and hole keep their clearance.
- Acceptance scenario 11 with a thread cut from a block. Core only, one engine.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

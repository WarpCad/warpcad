---
title: A tangent hinge posed at 90° leaves open edges in a body on side B
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-101
depends: [core-101]
status: done
---

**What shipped (2026-12-03):** the guess was right. At each B knuckle four faces shared the line y = 0, z = −4: two
bottom facets of the knuckle and the box's front and top faces. Posed off the bottom, leaf B shows only its knuckles
there, and at any pose a whole number of facets (7.5°) a row of corners was lowest. No fixed turn can fix that, so in
`hinge.butt.js` side B's knuckles now turn half a facet less the pose, which leaves a flat facet lowest (8.6 µm clear)
at every angle. This also closes a centred hinge posed half a facet off (41.25°), open before and not filed. Side B's
knuckles turn at 0° too (8.6 µm), so the posed leaf stays the flat leaf turned; its mounting face is still the slab at
−4. Side A, the keep-outs, `hinge.common.js` and `watertight.js` are unchanged. The sweep found 51 variant-pose
readings go to 0 and none get worse. `core-105` has the same cause and is wider than filed; its file says so.

## Problem

A tangent `hinge.butt` with `angleDeg: 90`, a box `size [44, 19, 9]` on side B with its top at z = −4 and its front edge on
the axis (centre `[0, 9.5, -8.5]`), unioned with `leafB` and less `keepOutA`, has 2 open edges after `makeWatertight`
(1 with `knuckles: 3`). At pose 0° it reads 0.

Found by `core-101`'s sweep, and older than its change (the same reading before and after).

## Proposed fix

List the faces sharing the edge first. It is likely the same family as `core-101`: the turned knuckle shows a row of
corners at z = −4 that no slab covers.

## Affected files

- `src/core/kernel/recipes/hinge.common.js`, `hinge.butt.js`, `hinge.clevis.js` and their specs

## Effort

S

## Testing

- The case above reads 0 open edges, pinned in the recipe's spec. The other leaf stays clear.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

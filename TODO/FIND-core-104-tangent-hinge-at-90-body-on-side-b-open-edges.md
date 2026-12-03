---
title: A tangent hinge posed at 90° leaves open edges in a body on side B
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-101
depends: [core-101]
status: open
---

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

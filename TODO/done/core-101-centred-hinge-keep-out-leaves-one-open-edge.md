---
title: A centred hinge leaf in a flush body leaves one open edge after the keep-out
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-02 by core-097
depends: [core-097]
status: done
---

**What shipped (2026-12-03):** the cause was not the keep-out. Four faces shared the edge: two bottom facets of leaf A's
middle knuckle and the box's front and top faces. A centred leaf (z = −1 to 1) leaves its knuckles' undersides bare, and
a 48-sided knuckle had a row of corners at z = −4, on the box's top front edge. The keep-out's ends only cut that line
short, so the repair could no longer close it. The fix is in `hinge.butt.js`, not `hinge.common.js`: a centred leaf's
knuckles turn half a facet (`knuckleTurn`), putting a flat facet lowest, 8.6 µm clear, with every corner still on radius
4. The mirror case (a body under side B, less `keepOutA`: 2 open edges) closes too. The keep-out records and the 390 µm
swept clearance are unchanged, as are the tangent leaf, the clevis and `watertight.js`. Follow-ups: `core-104`,
`core-105`.

## Problem

Found by `core-097`, and older than its change. With `hinge.butt` `leafAlign: 'centred'`, a box `size [44, 19, 9]` on
side A with its top at z = −4 (centre `[0, -9.5, -8.5]`), unioned with `leafA` and then less `keepOutB`, has **1 open
edge** after `makeWatertight`, at (0, 0, −4). It looks like a second line contact, between the keep-out cylinder and the
box's top front edge. That cause is not yet confirmed.

## Proposed fix

Confirm which faces share the edge in the raw subtraction. If it is a line contact, turn the keep-out's facets as
`core-097` turned the captive pin (`hinge.common.js`, `pinTurn`), keeping the swept clearance.

## Affected files

- `src/core/kernel/recipes/hinge.common.js`, `src/core/kernel/recipes/hinge.butt.spec.js`

## Effort

S

## Testing

- The case above reads 0 open edges, pinned in `hinge.butt.spec.js`. The keep-out proof still keeps leaf B clear.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

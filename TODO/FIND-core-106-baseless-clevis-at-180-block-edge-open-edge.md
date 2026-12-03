---
title: A clevis with no base, posed at ±180°, leaves an open edge in a body under the tang
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-105
depends: [core-105]
status: open
---

## Problem

A `hinge.clevis` with `clevisBase: 'none'` and `angleDeg: 180` or `-180`, a 44 × 19 × 9 box with its top at z = −7.5
(centre `[0, 9.5, -12]`), unioned with `tang` and less `keepOutA` (either order), has 1 open edge after
`makeWatertight`. Found by `core-105`'s sweep, and older than its change. Only this variant's range reaches ±180°.

At 180° the tang's block lies flat along −Y, so its bottom edge meets the box's top front edge. Four faces share the
line y = 0, z = −7.5: the block's bottom, a 16 µm strip of the block's end face left showing under the disc's flat
facet, and the box's front and top faces.

## Proposed fix

Turning the disc cannot help, since the block makes the contact. Try carrying the block a little past the axis, or
chamfering that edge to the disc's facet. Confirm with the faces first.

## Affected files

- `src/core/kernel/recipes/hinge.clevis.js` and its spec

## Effort

S

## Testing

- The case above reads 0 open edges in both orders, pinned in the recipe's spec. The clevis stays clear, and the
  `core-105` cases stay closed.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

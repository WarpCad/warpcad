---
title: A rod clevis posed at 90° leaves an open edge in a body under the tang
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-101
depends: [core-101]
status: open
---

## Problem

A `hinge.clevis` with `pin: 'rod'` and `angleDeg: 90`, a 44 × 19 × 9 box under the tang with its top at z = −6, unioned with
`tang` and less `keepOutA`, has 1 open edge after `makeWatertight`.

Found by `core-101`'s sweep, and older than its change (the same reading before and after).

## Proposed fix

List the faces sharing the edge in the raw union and subtraction, then turn the facets or fix the repair, whichever the
faces show.

## Affected files

- `src/core/kernel/recipes/hinge.common.js`, `hinge.butt.js`, `hinge.clevis.js` and their specs

## Effort

S

## Testing

- The case above reads 0 open edges, pinned in the recipe's spec. The other leaf stays clear.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A posed clevis leaves an open edge in a body under the tang
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-03 by core-101
depends: [core-101]
status: done
---

**What shipped (2026-12-03):** the guess was right. With the rod clevis at 90°, four faces shared the line y = 0,
z = −6: two bottom facets of the tang's disc and the box's front and top faces. The tang's disc now turns half a facet
less the pose, through `sideBTurnDeg` in `hinge.common.js`, which `hinge.butt` uses too. The lugs and the butt hinge's
geometry are unchanged. At 0° the tang's disc end is 13 µm (rod) or 16 µm (bolted) inside its old extent. A sweep of
231 readings under the tang went from 95 open to 2 in each boolean order, none worse. Those 2 have another cause and
are filed as `core-106`.

## Problem

A `hinge.clevis` with `pin: 'rod'` and `angleDeg: 90`, a 44 × 19 × 9 box under the tang with its top at z = −6, unioned with
`tang` and less `keepOutA`, has 1 open edge after `makeWatertight`.

Found by `core-101`'s sweep, and older than its change (the same reading before and after).

**Wider than filed (`core-104`'s sweep, 2026-12-03):** the default bolted clevis reads 1 open edge too, at 30, 45, 60
and 90°, and the rod clevis also at 135°. The cause looks like `core-104`'s: the tang's disc (`hinge.clevis.js`, `tab()`)
puts a row of corners at world −R once posed.

## Proposed fix

Likely `core-104`'s turn (`turnOf` in `hinge.butt.js`) on the tang's disc: half a facet less the pose. Confirm with the
faces first, and cover the bolted clevis and the other poses in the spec.

## Affected files

- `src/core/kernel/recipes/hinge.common.js`, `hinge.butt.js`, `hinge.clevis.js` and their specs

## Effort

S

## Testing

- The case above reads 0 open edges, pinned in the recipe's spec. The other leaf stays clear.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

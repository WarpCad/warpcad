---
title: A flush body less the keep-out keeps a sliver inside the pin’s clearance
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-02 by core-097
depends: [core-097]
status: open
---

## Problem

Found by `core-097`, and older than its change. `keepOutB` spares a cylinder of radius pin plus half the radial
clearance (2.2 mm). A body flush with a default `hinge.butt`'s leaf top (z = −2), unioned with `leafA` and less
`keepOutB`, therefore keeps material under the pin: **0.71 mm³** in a 6 mm sample at the middle of a B knuckle, y −0.91
to −0.01, z −2.2 to −2. A body top at −2.1 keeps 0.25 mm³, and the agent reported that a top between −2.2 and −2
leaves it as a separate floating piece (not re-measured). It does not reach leaf B, but in a print it would partly fill
the gap under the pin.

## Proposed fix

Make the spared cylinder under leaf B's knuckles the pin's own radius, or subtract the clearance ring from bodies while
still sparing the pin itself. Check that the union of the body with leaf A stays closed afterwards.

## Affected files

- `src/core/kernel/recipes/hinge.common.js`, `src/core/kernel/recipes/hinge.butt.spec.js`

## Effort

S to M

## Testing

- For body tops −2, −2.1 and −2.2, no body material lies between the pin's radius and its bore under a B knuckle,
  and the result has 0 open edges.
- Acceptance scenario 11. Core only, so one engine is enough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

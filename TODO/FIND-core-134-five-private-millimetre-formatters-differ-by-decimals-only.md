---
title: Five private millimetre formatters differ from the shared ones by decimal count only
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-20 while closing core-130
depends: []
status: open
---

> Filed 2026-12-20 while closing [`core-130`](done/core-130-byte-sizes-are-worded-in-six-places-with-two-unit-bases.md), which merged the two-decimal `fmt` of the joint recipes and left these alone.

## Problem

Same-class copies `core-130` did not fold, because each rounds to a different number of decimals and the output is pinned by goldens or saved text:

- `fmt` to three decimals in `src/core/kernel/recipes/joint.placements.js:98`, `src/core/kernel/split.js:683` and `src/stores/splitSheet.js:237`; to four in `src/core/gear/mesh.js:325`.
- A private `formatMm` in `src/core/kernel/tessellation.js:279` and `src/sketch/curves.js:477`.

## Affected files

- The files named above.

## Proposed fix

- One `trimMm(value, decimals)` in `src/core/units.js` (its private `trim` already does this), exported, taking the decimal count; each site calls it with its own count, so output stays byte-identical.
- Leave the sites' names and wording alone. Check each site's golden or spec is unchanged.

## Effort

S

## Testing

- Unit: `trimMm` at 2, 3 and 4 decimals, with trailing zeros dropped and `0.1 + 0.2`.
- The existing split, gear and tessellation specs and recipe goldens stay green unchanged.
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `core-130`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

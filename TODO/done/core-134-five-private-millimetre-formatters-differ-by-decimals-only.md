---
title: Five private millimetre formatters differ from the shared ones by decimal count only
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-20 while closing core-130
depends: []
status: done
---

> Filed 2026-12-20 while closing [`core-130`](core-130-byte-sizes-are-worded-in-six-places-with-two-unit-bases.md), which merged the two-decimal `fmt` of the joint recipes and left these alone.

> **What shipped.** Smaller than proposed. `trimMm(value, decimals)` is exported from `core/units.js`, and the four
> `fmt` helpers (three and four decimals) call it. It writes `NaN` and `Infinity` as they did; the dash for a
> non-finite value stays in `formatMm` and its siblings. **The two private `formatMm` were not merged:** they do not
> differ by decimal count only. `curves.js` rounds with `Math.round` (`-0.125` reads `-0.12`, not `-0.13`), and
> `tessellation.js` drops one trailing zero at most (`1.0`, `0.00`). Each now says so in its comment (Q270).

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

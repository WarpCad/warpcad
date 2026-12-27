---
title: Union, Subtract and Fillet still merge flat faces with JSCAD's faulty sweep
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-177)
depends: [core-177]
status: open
---

## Problem

`core-177` corrected two faults in how `@jscad/modeling` merges flat faces after a boolean, but only Split, Bisect and
the joint booleans use the corrected sweep. The kernel's other booleans (`registry.js`, `fillet.js` and others) still
use JSCAD's. On a 24-slice wing, 90 of 90 Union and Subtract runs differ from the corrected sweep, by up to 3.3 mm3.
None of those 90 was open, but the same faults left a Split piece open about one cut in eight, and Export refuses an
open piece.

Medium, not low: these are the more used operations. Not high: no open result has been seen from them.

## Affected files

- every caller of `modeling.booleans.union`, `subtract` and `intersect` on solids under `src/core/`
- `src/core/kernel/retessellate.js`

## Proposed fix

Route them through `retessellate.js`. JSCAD's booleans also accept 2D shapes, so keep those on JSCAD's. Then re-check
the `core-091` thread cuts, whose open edges may change.

## Effort

M

## Testing

- **Unit:** a wing Union and Subtract match the true volume; solids with no fault come out number for number as before;
  the `core-091` thread cases stay closed.
- **Acceptance scenarios this could break:** 4, 5, 9, 11, 17.
- **Viewports and engines:** the kernel worker changes, so the e2e specs that run booleans run on all three engines.
- **Documentation:** none.
- **Closed findings to re-run:** `core-091`, `core-163`, `core-166`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

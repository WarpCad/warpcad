---
title: Union, Subtract and Fillet still merge flat faces with JSCAD's faulty sweep
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-177)
depends: [core-177]
status: done
---

**Shipped 2026-12-28.** `union`, `subtract` and `intersect` in `retessellate.js` now take what JSCAD's take, and every
boolean on solids goes through them. 2D outlines, and anything refused, still go to JSCAD's own. Callers only changed
their import, and `booleans.spec.js` fails on a file under `src/` that goes back to `modeling.booleans`. The Problem
below said no open result had been seen from Union or Subtract. **That was too mild:** on the old code a 24-slice wing
with a plain box, through the registry, was still open after repair in 10 of 90 runs (6 to 16 edges). It is 0 of 90 now,
and the largest volume error fell from 1.66 mm3 to 0.0006 mm3. In the built app (driven by script, Chromium, Firefox and
WebKit) the old build wrote a wing and box Union and Subtract as STL files with 9 open sides each and said `Exported`;
the new build writes both closed.

Of 3,981 default-built ops and recipes, 3,979 are bit-identical and the other two differ by at most 0.0003 mm3; 767 of
767 bodies from example, docs and e2e projects are bit-identical; no closed body became open. No slower. Saved wing-like
models rebuild very slightly differently.

One cost: the export of a block cut with an M6 left-hand ISO `thread.rod` now holds 2 triangles with no area (was 0) and
10 fold lines in the Cura check (was 8), all on one 23 um side. It stays closed and its volume is slightly nearer the
truth. The two limits in `watertightThreadCut.spec.js` moved for that setting only. No slicer was tried.

Not fixed: open results that come from the cutting step itself. Wing profiles with normal point counts still refuse
Fillet at 0.2 mm and above, as before. No task filed.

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

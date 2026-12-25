---
title: The lightening bench's mesh case no longer matches what lighten_part lands
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found by core-153)
depends: [core-153]
status: done
---

**Shipped (2026-12-25 UTC).** As proposed: the bench now cuts, moves and decimates its `mesh` case as `lighten_part` does, and
prints how far the named faces are from the original's (0.0000 mm on `ai-081`'s block, was 0.3024; 17.58 g, the tool's own
answer, was 17.93). Every row of the decision's results table was run again on the block's new cells and recorded there,
dated. The verdict holds (five of seven block runs), with new failures of the whole-grid `pockets` route and one edit check
that matter to `core-154` and `core-155`.

## Problem

`bench/lighten-as-features.mjs` calls `voxelize` and `decimateSurface` itself and its header says the `mesh` case is
"what `lighten_part` lands today". Since `core-153` the tool passes `fitBox` to `voxelize`, moves the surface onto the
original's planes (`topopt/keptFaces.js`) and decimates with those `planes`; the bench does none of it. So a new run
compares the pocket routes with a mesh whose faces are up to 0.3 mm off and, on the 60 x 20 x 30 mm block, whose cells
are 2.289 mm where the tool's are 2.5 mm. `core-154` and `core-156` measure against this bench.

## Affected files

- `bench/lighten-as-features.mjs` (`setUp`, the `free` run and the header)

## Proposed fix

In `setUp`, call `voxelize` with `fitBox: true` (falling back without it over the cell cap, as `lighten.js` does). In
the `free` run, pass the original's face maps as `lighten.js` builds them (`originalSurfaceOf`, `keptFaceOf`,
`axisMapsOf`) before decimating. The fitted pocket routes are cut on the same lattice, so check their figures still
come out, and date the earlier figures in `docs/decisions/3d-print-analysis.md` as measured before this.

Small, but more than a one-line change: the move takes each named face's nodes, so it was not folded into `core-153`.

## Effort

S

## Testing

- **Bench:** `node bench/lighten-as-features.mjs --case block`; the `mesh` row's mass matches `lighten_part`'s for the
  same inputs (17.6 g at 40 % on `ai-081`'s block), and its kept faces are in the original's planes.
- **Acceptance scenarios this could break:** none (nothing under `src/`).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

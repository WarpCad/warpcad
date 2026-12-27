---
title: A lightened part's peak stress is solved on cubes the stored mesh has moved from
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found by core-153). Parked 2026-12-27 (filing bar): failed 2026-12-25; since core-175 it may be nothing to do
depends: [core-153]
status: deferred
---

## Problem

`lighten_part` solves the new part's peak stress on the solid cells, then stores a surface that `core-153` moves onto
the original's flat faces by up to half a cell (before decimation). Where the cells did not fit the body's box, or a
face sits between two cell planes, the stored part is that much thicker or thinner than the one solved.
`accuracy.statement` names the chamfer the solve does not see, and says nothing about the move.

**Since `ai-086` (2026-12-25):** moot when pockets land, because the figures are then those of the pocketed part
itself, cut afresh. Unchanged for the mesh fallback.

**Since `core-175` (2026-12-26):** a landed mesh's figures are those of the stored mesh itself, cut afresh and solved, so
the move is in them. What is left is the rare fallback to the coarse figure, whose statement already says it is not the
stored mesh. Read this against the code before building it; it may be nothing to do.

## Affected files

- `src/ai/tools/lighten.js` (`accuracy.statement`), `lighten.spec.js`

## Proposed fix

When the move is more than 0.001 mm, add one sentence to `accuracy.statement` with the largest move, in mm, and that the
solve is on the cells as they were. Solving on a moved lattice is not proposed: the solver takes cubes.

## Effort

S

## Testing

- **Unit:** `lighten.spec.js`: a box with no common cell size (61.3 x 19.7 x 29.1 mm) names the move; a box the cells
  fit does not.
- **Acceptance scenarios this could break:** none (wording of the result).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

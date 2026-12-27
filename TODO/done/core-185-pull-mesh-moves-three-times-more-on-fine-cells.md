---
title: "The pull case’s lightened mesh moves 2.9 times more on fine cells than on coarse ones"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found by core-175)
depends: [core-175]
status: done
---

**What shipped (2026-12-27).** A real fault, not a thickened member. `extract.js` bevels two edges of each face and leaves
two square, so the loaded face of the stored mesh is off the middle, and the fine check applied the axial pull off the
bar's axis. A load in Lighten's checks now acts through the middle of the original's face (`distributeForce`'s
`throughMm`): `pull` moves 0.27 mm on fine cells for 0.26 on coarse ones. The lopsided shape itself is `core-201`, and
Stress analysis on a landed mesh is `core-202`. Figures: `docs/decisions/3d-print-analysis.md`, "The load keeps its
line of action".

## Problem

Measured for `core-175` in Node: the mesh of the `pull` case moves 0.26 mm on the optimiser's 2.0 mm cells and 0.75 mm on
0.5 mm cells (75,871). Every other case measured is between 1.04 and 1.14 times. The cause was not looked into: a thin
member the coarse cells thicken, or a fault in one of the two solves, would both look like this. The figure shown since
`core-175` is the fine one.

## Affected files

- `src/core/analysis/topopt/`, its specs

## Proposed fix

Rebuild the case, find where the two solves differ (the mesh's thinnest section, crumbs dropped, the supports and loads
put on each lattice), and either fix the fault or record why the difference is real.

## Effort

S

## Testing

- **Unit:** one spec if a fault is found.
- **E2E spec:** none new.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

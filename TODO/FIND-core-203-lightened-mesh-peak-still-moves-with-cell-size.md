---
title: "A lightened mesh's peak and margin still move by up to 30 % with the cell size"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (the half of core-186 left open). Parked 2026-12-27 (filing bar): the leftover of core-186: the peak depends on cell size
depends: [core-186]
status: deferred
---

## Problem

`core-186` says which figure is at the held and loaded faces and which is farther off. Neither is steady. The cell sizes
the check allows give, on `long-x`, 16.3 to 21.2 MPa for the peak (30 %) and 10.9 to 13.2 MPa for the highest 5 mm
clear (21 %). The margin a person reads turns on which size happened to weigh the mesh truest. The table is in
`docs/decisions/3d-print-analysis.md`, "The landed mesh's stress (`core-175`)".

## Affected files

- `src/core/analysis/topopt/asPockets.js`, its spec

## Proposed fix

Measure first. Candidates: solve the landed mesh on two or three sizes and show the highest, or the range (each solve
is 2 to 5 s in Node); or find why sizes that all weigh the mesh within a few percent differ this much (a surface cut
into stair steps differently on each lattice). Keep a candidate only if it narrows the spread on the ten cases without
adding a wait a person notices.

## Documentation

`docs/strength-checks.md`: "What to trust".

## Effort

M

## Testing

- **Unit:** `asPockets.spec.js`.
- **E2E spec:** `e2e/analysis-panel.e2e.js`'s Lighten tests on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

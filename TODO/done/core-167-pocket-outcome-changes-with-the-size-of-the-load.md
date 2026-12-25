---
title: Whether Lighten lands pockets changes with the size of the load
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found driving ai-086)
depends: [ai-086]
status: done
---

**Shipped 2026-12-25.** The cause was rounding, amplified by the optimiser, not a load-dependent constant. The loads are
divided by their largest component and rounded to a multiple of 2⁻³² (`topopt/unitLoads.js`); the optimiser, the pocket
fit and the gate run at unit load and every figure is multiplied back. The block now gets the same pockets and verdict at
100, 222 and 300 N in each of Chromium (10 pockets), WebKit (10) and Firefox (8). Browsers still differ from each other
(`core-169`). In Node one test part, `held-out-push`, now gets the mesh (`core-170`); in the three browsers it still
gets pockets.

## Problem

In a linear analysis every stress and movement scales with the load, so the same part, held and loaded in the same
places, should get the same layout and the same verdict at any load. It does not. A 60 x 20 x 30 mm block, held at
−X with that face kept, loaded straight down on +X, 40 %, PLA, printed as it sits (Chromium, production build,
2026-12-25):

| Load | Lands |
|---|---|
| 100 N | the mesh: pockets 12 % over it (limit 10 %), twice, with the block at two positions |
| 222 N | *Editable: 10 pockets in one sketch*; over the MCP endpoint, pockets 10.909 MPa against the mesh's 10.583 (3 % over) |

The cause was not looked for. Places to start: fixed constants in the optimality-criteria update and its bisection
bounds (`topopt/simp.js`), and in the pocket layout and fit (`topopt/cuts.js`, `pockets.js`).

A lead from `perf-013`, **untested** against this finding: the layout is very sensitive to tiny numerical differences.
A difference of about 1e-7 in the starting solve moved `long-z` from 15 % to 12 % over the mesh in Node, and `long-z`
sits near the 10 % gate.

## Affected files

- `src/core/analysis/topopt/`, their specs

## Proposed fix

Find what is not proportional to the load and make it so, or solve with the loads scaled to a unit size and scale
the figures back.

## Effort

M

## Testing

- **Unit:** the block problem at 1 N, 100 N and 222 N gives the same densities and outlines, and stresses in ratio.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: 'The pocket layout Lighten cuts turns on tiny differences, such as the browser engine'
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found by core-167)
depends: [core-167]
status: open
---

## Problem

The optimiser held to cuts amplifies very small differences. `core-167` removed one source, the size of the load, but
the sensitivity stays.

- Before `core-167`, rounding alone (1 N against 100 N, about 1 part in 10¹² in the starting solve) changed the
  pockets' stress against the mesh's on the 60 × 20 × 30 mm block by up to 20 points (Node, −0.1 % to +19.6 %).
- After it, the same block held at −X, 222 N down on +X, 40 %, PLA, printed as it sits, built app, 2026-12-25: Chromium
  10 pockets at 1.9 % over the mesh, WebKit 10 at 2.8 %, Firefox 8 at 8.3 %, near the 10 % gate. Node gives 8 at 8.45 %.

- `perf-014` tilted the load by up to 4e-9 (Node): on `long-z` the pockets' stress over the mesh's ran from −0.5 to +22 %,
  and pockets landed in 4 of 7 runs, the same with either inner solver for the mesh. `slab-edge` landed 2 of 3; the block
  and `pull` 3 of 3. So the spread comes from the perturbation.
- `core-156` (cuts along two axes, Node): on `corner` (three 5 mm walls meeting) the pockets' stress over the mesh's ran
  from +0.7 to +18.3 % between runs whose load was tilted by 1e-9 or 1e-7, and one run fell in pieces; `post` on -Z ran
  from +1.9 to +13.6 % with the iteration count. So these flip between pockets and a mesh. `sideload` on -X fell in two
  pieces at 180 iterations. The table is in `docs/decisions/3d-print-analysis.md`, "Cuts along two axes".

So a part near the gate can get pockets in one browser and a mesh in another, and a very small change of the part's
shape can change the layout a great deal. `perf-013` saw the same from a 1e-7 change in the starting solve.

## Affected files

- `src/core/analysis/topopt/`, their specs

## Proposed fix

Measure first: run a set of parts with tiny perturbations and record the spread of the pockets' stress against the
mesh's. Then try what makes the layout settle (a continuation schedule, a wider filter, a symmetric starting layout),
and keep a change only if it narrows the spread without raising the median.

## Effort

L

## Testing

- **Unit:** a perturbation of 1e-9 in the loads or the body gives the same outline on a small slab, or a recorded bound.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

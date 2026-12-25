---
title: Use multigrid in the optimiser's inner solves
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found by perf-013)
depends: [perf-013]
status: open
---

## Problem

After `perf-013` what remains of **Lighten**'s wait is mostly the optimiser: the mesh optimisation took 21 to 145 s and
the pocket layout 4 to 93 s across ten test cases (Chromium, one laptop, one run each). Their inner solves, and the
optimiser's starting solve, still use Jacobi's preconditioner.

They were left alone on purpose. The layout is very sensitive: a difference of about 1e-7 in the starting solve changed
layouts (in Node, `long-z` moved from 15 % to 12 % over the mesh), and `long-z` sits near the 10 % gate.

## Affected files

- `src/core/analysis/topopt/simp.js`, its spec
- `src/core/analysis/fem/multigrid.js` (the densities differ cell by cell, which it has not been asked to handle)
- `docs/decisions/3d-print-analysis.md`, "A faster static solve" and "Lighten lands pockets"

## Proposed fix

Precondition the inner solves with multigrid, built for the densities of each step (or kept for a few), and measure the
set-up against the iterations saved. Then run all ten cases of the decision's table again and judge each outcome, not
only its time, because layouts will change.

## Effort

M

## Testing

- **Unit:** the existing `topopt` specs; the gradient and the compliance agree with the Jacobi solve within tolerance.
- **E2E spec:** `e2e/analysis-panel.e2e.js` (Lighten) and `e2e/ai-lighten.e2e.js`, all three engines (worker).
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

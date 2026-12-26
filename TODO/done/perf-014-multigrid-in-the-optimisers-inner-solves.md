---
title: Use multigrid in the optimiser's inner solves
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found by perf-013)
depends: [perf-013]
status: done
---

> **What shipped (2026-12-26).** Multigrid, set up afresh at every step, preconditions the **mesh** optimisation's
> solves (`topopt/innerSolve.js`), with Jacobi as the fallback; the tolerance and warm start are unchanged. **The premise
> below is wrong about the pocket layout:** it uses a sparse direct factor and never used Jacobi, so it is unchanged and
> is now the largest part of the wait on most parts (`TODO/perf-015`). The starting solve also stays on Jacobi. Ten
> cases went from about 1,031 s to 554 s in total with the same outcomes (one laptop, mostly one run each); some parts
> use about 100 MB more memory. Figures: `docs/decisions/3d-print-analysis.md`, "The optimiser's own solves".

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

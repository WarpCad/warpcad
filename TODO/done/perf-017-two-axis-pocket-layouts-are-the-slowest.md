---
title: "Lighten's layout for pockets cut along two axes is now the slowest"
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found by perf-015)
depends: [perf-015]
status: done
---

> **What shipped (2026-12-27).** The same additions in the same order with less waiting, so every result is the same to
> the last bit: the matrix-free product takes four cells by four rows at once (`fem/assemble.js`), multigrid's first
> downward sweep shares one pass with the residual and its transfers do three axes at once (`fem/multigrid.js`, not
> `linalg/multigrid.js` as written below), and the density filter runs on a padded lattice (`topopt/filters.js`).
> `simp.js` and `innerSolve.js` needed no change. In the built app the docs' bracket waits about 45 s in Chromium (was
> 75), 34 in WebKit (was 80) and 69 to 80 in Firefox (was 178 to 192). The factor was tried and not used. Figures:
> `docs/decisions/3d-print-analysis.md`, "The two-axis layout's solve".

## Problem

`perf-015` made the sparse factor of the pocket layout about three times as fast, so parts cut along one axis now wait
much less. A layout along **two** axes does not use that factor: it runs on multigrid, and gained nothing. In Node, one
run each on one shared laptop, the layout took 131.8 s on the `corner` case, 72.9 s on the docs' bracket and 41.8 s on
`post`, the slowest layouts measured (`docs/decisions/3d-print-analysis.md`, "The pocket layout's factor"). In
the built app the docs' bracket waits about 1 ¼ minutes in Chromium and 3 in Firefox.

## Affected files

- `src/core/analysis/topopt/simp.js`, `topopt/innerSolve.js`, `linalg/multigrid.js`, their specs
- `docs/decisions/3d-print-analysis.md`, "Cuts along two axes"

## Proposed fix

Capture the two-axis layout's steps and measure where the time goes (set-up, smoothing, the coarsest solve, the number
of iterations) before changing anything. Ways to try: the factor where it fits and is faster, or cheaper multigrid
cycles. The layout turns on differences of 1e-9 (`core-182`), so a change to the arithmetic redraws layouts: judge each
case's outcome and not only its time, or keep the results bit-identical.

## Effort

L

## Testing

- **Unit:** the solver's specs and the `topopt` specs.
- **E2E spec:** `e2e/analysis-panel.e2e.js` (Lighten) and `e2e/ai-lighten.e2e.js`, all three engines (worker).
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

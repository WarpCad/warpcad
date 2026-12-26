---
title: Speed up the factoring in Lighten's pocket layout
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found by perf-014)
depends: [perf-014]
status: done
---

> **What shipped (2026-12-26).** The numeric pass of `linalg/ldl.js` works on blocks: a node's three rows of L together,
> against up to six columns that share a row list. L and D are the same to the last bit, so no layout, outline or
> verdict changed. About 3 times as fast a factor on captured steps (Chromium 3.2, WebKit 2.6, Firefox 3.7); in the
> built app a one-axis Lighten wait fell by about a quarter to a half, and a Vibration solve runs about 1.75 times as
> fast. `factorStiffness.js` and `simp.js` needed no change. Parts cut along two axes do not gain (`TODO/perf-017`).
> Figures: `docs/decisions/3d-print-analysis.md`, "The pocket layout's factor".

## Problem

Since `perf-014` the mesh optimisation is short, and **the pocket layout is the largest part of Lighten's wait on most
parts**. The layout solves each step with a sparse direct factor (`fem/factorStiffness.js`, `linalg/ldl.js`), and its
numeric factoring is nearly all of the cost: about 43.7 of 50.1 s on the `long-y` case (one laptop, one run).

## Affected files

- `src/core/analysis/linalg/ldl.js`, `src/core/analysis/fem/factorStiffness.js`, their specs
- `src/core/analysis/topopt/simp.js` (the layout's inner solve)
- `docs/decisions/3d-print-analysis.md`, "The optimiser's own solves"

## Proposed fix

Make the numeric factorisation faster, and measure it first on captured steps.

Already ruled out or weighed by `perf-014`:

- Caching the symbolic step will not help: the time is numeric.
- Multigrid in the layout gains about 1.4x on `long-y` (150 against 210 ms a step) but loses on `slab-edge`'s late steps
  (780 against 340) and on the block (about 45 against 40). It would need a rule for when to use it.

The layout is very sensitive to small differences (`TODO/core-169`), so judge each case's outcome and not only its time.

## Effort

L

## Testing

- **Unit:** the factor's solves agree with today's within tolerance; the existing `topopt` specs.
- **E2E spec:** `e2e/analysis-panel.e2e.js` (Lighten) and `e2e/ai-lighten.e2e.js`, all three engines (worker).
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

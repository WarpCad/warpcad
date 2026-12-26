---
title: "Lighten's pocket layout still turns on tiny differences in the load or the part"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (the half of core-169 left open)
depends: [core-169]
status: open
---

## Problem

`core-169` made every browser engine give the same layout. It did not make the layout steady: a load turned by 1e-9 of its
size can still give other pockets and another verdict, so two parts that are almost the same can get pockets and a mesh.

Measured on the landed code (`bench/lighten-spread.mjs`, Node, seven tilts, `choose` parts): the pockets' stress over the
mesh's spreads by 21.4 points on long-z, 67.9 on slab-edge, 6.6 on held-out-push and 30.7 on corner; 21 of 28 runs land.
The documented example block held at −X now gets the mesh (20 % over) in every browser. The tables, the rule and the
rejected candidates: `docs/decisions/3d-print-analysis.md`, "How far the pocket layout moves on tiny differences".

**Cause.** On long-z the largest design step sits at the 0.05 move limit on all 200 steps, and a 1e-9 difference grows
about tenfold every five steps between steps 20 and 60.

## Affected files

- `src/core/analysis/topopt/` (`simp.js`, `cuts.js`, `columns.js`), their specs
- `bench/lighten-spread.mjs`

## Proposed fix

Not known. A smaller exponent in the optimality-criteria update (0.35) passed on `choose` and failed on `held`, and was
rejected. Screened only, not measured against the rule: a 3.5 mm filter radius, smoother sharpening, adaptive step sizes,
snapping densities to 1/1024 (hides 1e-9, nothing at 1e-7). Not tried: a symmetric starting layout, longer runs, and a
second, damped layout only when the first fails the check.

**The `held` parts have been looked at.** Add held-out parts of its own to the bench, and fix the rule, before running
any candidate. Keep the loop on `topopt/sameMaths.js`: `**`, `Math.tanh`, `log`, `hypot` and `cbrt` differ by engine.

## Effort

L

## Testing

- **Unit:** `cuts.spec.js`'s "a load turned by 1e-9" case holds its bound, or a tighter one.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

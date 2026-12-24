---
title: Vibration of a thin-walled open box still passes the two-minute cap
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 by perf-011
depends: []
status: open
---

## Problem

`perf-011` made **Vibration** fast by factoring the stiffness once (`src/core/analysis/fem/factorStiffness.js`), up to
`MAX_FACTOR_BYTES` = 512 MiB (`src/core/analysis/fem/solveModal.js`). A larger factor is refused and the solves fall back
to Jacobi-preconditioned conjugate gradient, which is the slow path on a thin part.

A 60 × 40 × 30 mm open box with 2 mm walls is such a part. Measured on 2026-12-24 (M4 Pro, shared machine): the voxel
cut refines the 8,000 cells asked for to 38,880, the factor would take 585 MiB, and the Jacobi solve had not finished at
90 s, when it was stopped. It was not timed to the two-minute cap (`LIMITS.stressSolveMs`), but it is unlikely to make it.
`docs/strength-checks.md` says so.

## Interaction model

Does not apply: no new control. The same button gives an answer instead of the time-cap sentence.

## Documentation

`docs/strength-checks.md`, "Vibration" and "Natural frequencies": change the sentence about thin, open boxes to what is
then measured.

## Affected files

- `src/core/analysis/fem/factorStiffness.js` (`dissectionOrder`: the ordering decides the fill)
- `src/core/analysis/linalg/ldl.js`
- `src/core/analysis/fem/solveModal.js` (`MAX_FACTOR_BYTES`, the fallback)
- `src/core/analysis/mesh/` (the 2 % volume rule that refines the cut)
- `bench/analysis-solve.mjs` (a new case)

## Proposed fix

Measure first: the box's fill, factor time and factor bytes in a bench case. Then take the cheapest of these that brings
it under 60 s, without raising the two-minute cap:

1. A better ordering for a shell (the dissection cuts whole lattice planes; separators that follow the walls, or a
   minimum-degree order within a piece, may fill less).
2. A smaller factor: store L's values as 32-bit floats. It is only a preconditioner, and every solve is checked against
   the true residual.
3. A cheaper preconditioner when the full factor does not fit (incomplete Cholesky).
4. Refine less for a modal solve, and say so in the result's assumptions.

## Effort

M

## Testing

- **Target:** the box at the default settings finishes in under 60 s in the browser on this Mac, all three engines.
- **Unit:** its frequencies with the new path agree with the Jacobi ones on a smaller box, to 6 digits; a factor that
  does not fit still falls back and answers.
- **Closed findings re-run:** `perf-011` (the bracket), `core-142`.
- **Acceptance scenarios this could break:** 37.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

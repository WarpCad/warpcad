---
title: Vibration runs past the two-minute cap on the docs' L-shaped bracket
category: perf
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (owner, OWNER.md Q301)
depends: []
status: done
---

**What shipped (2026-12-24).** The cause was the conjugate gradient, not the step count or the worker: the voxel cut
refines the bracket to 18,900 cells (64,170 unknowns), where Jacobi CG to 1e-10 took about 832 iterations a solve, 96
solves over 8 steps. K + s·M is now factored once (sparse LDLᵀ in plain JavaScript, `linalg/ldl.js` and
`fem/factorStiffness.js`, no dependency) and preconditions the same `solvePcg` to 1e-6, at most 20 iterations; a solve
that misses that is refused, not reported. Iterations went from 79,828 to 84; Node from 482 s (one run) to 12.3 s
(median of 3); in the browser 13.0 s (Chromium, tablet size), 19.4 s (Firefox, laptop) and 10.4 s (WebKit, phone size),
one run each on a shared M4 Pro. The lowest frequency is 741.36 Hz before and after. The cap, the default cell count and
the mode count are unchanged. No phone or tablet was measured. A factor over 512 MiB falls back to Jacobi, so a
thin-walled open box is still slow: `perf-012`.

## Problem

In the Analyse panel, **Vibration** on the docs' L-shaped bracket (a 40 × 20 × 4 mm arm and a 4 × 20 × 34 mm plate in one
body, held at −X) did not finish inside `LIMITS.stressSolveMs` (2 minutes, `src/ai/tools/limits.js`) in chromium
(`ui-209` #2, chromium-tablet, 8,000 cells). The person waits two minutes and gets the time-cap sentence, no frequency.
**Stress** on the same bracket finishes in about ten seconds with 30,000 cells, and a clamped bar's modal run finishes in
`src/ai/tools/stress.spec.js`.

The cause is not known. Things to check, none measured yet:

- Every subspace step solves q = max(2p, p + 4) systems (p modes asked) by Jacobi-preconditioned conjugate gradient to
  `SOLVE_TOLERANCE` = 1e-10. Thin parts are badly conditioned, and `build-049` found a direct LDLᵀ solve fixes thin parts
  where conjugate gradient is slow.
- The steps stop only when no wanted eigenvalue moves by more than `EIGEN_TOLERANCE` = 1e-9, up to `MAX_STEPS` = 200.
- The voxel cut may refine this shape past the 8,000 cells asked for (`voxelize`'s 2 % volume rule).
- The analysis worker, against the same solve in Node.

## Interaction model

Does not apply: no new control. The same button gives an answer instead of the time-cap sentence.

## Documentation

`docs/strength-checks.md`, "Vibration" under "Stress and vibration analysis without the Assistant": update how long it takes,
with the figure measured.

## Affected files

- `src/core/analysis/fem/solveModal.js` (`SOLVE_TOLERANCE`, `EIGEN_TOLERANCE`, `MAX_STEPS`, `subspaceIteration`)
- `src/core/analysis/linalg/` (the solver it calls)
- `src/ai/tools/stress.js` (`DEFAULT_MODAL_CELLS`, `DEFAULT_MODES`)
- `bench/analysis-solve.mjs` (a new case)

## Proposed fix

1. Add the bracket to `bench/analysis-solve.mjs` beside `fem-modal-cantilever`. Record cells used, unknowns, subspace steps,
   conjugate-gradient iterations per step and time, in Node and in the browser's worker.
2. Fix what the figures show to be the cost. Candidates: looser tolerances matched to the 5 % accuracy the result claims, or
   `build-049`'s direct factorisation reused across all the solves, since the matrix does not change between steps.
3. Only if that is not enough, lower the default cell count or mode count, and say so in the result's assumptions.

Do not raise the two-minute cap: a person is waiting on it.

## Effort

M

## Testing

- **Target:** the bracket at the default settings finishes in under 60 s in the browser on this Mac, all three engines.
- **Unit:** the bracket case in `solveModal.spec.js` with a bound on steps or iterations, not wall-clock time. The five cases in
  `__fixtures__/validation/modal.json` stay inside their stated tolerances. Degenerate cases: a free body (rigid motions at
  exactly 0 Hz) and a square bar's repeated frequencies as a pair.
- **E2E:** `e2e/analysis-panel.e2e.js`, at `/`: the Vibration test stops its run today because the answer takes too long; let
  one run finish and check that a frequency shows.
- **Closed findings re-run:** `core-142`, `ui-209` #2 (`TODO/VERIFY.md`).
- **Acceptance scenarios this could break:** those that run `analyse_stress`; check `TODO/ACCEPTANCE.md` for them first.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

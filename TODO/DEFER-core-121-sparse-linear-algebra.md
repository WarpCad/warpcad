---
title: Sparse matrices and a conjugate-gradient solver in typed arrays
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [docs-047]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** nothing visible. A stress analysis of a whole part is a system of a hundred thousand equations; this is the engine that solves it without a dependency.

**Done** is a framework-free CSR matrix type, assembly from triplets, matrix-vector product, and a preconditioned conjugate-gradient solver with progress and cancellation, running in a worker and in Node.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-062`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-062`.

## Affected files

- `src/core/analysis/linalg/csr.js`, `pcg.js`, `dense.js`, each with a `.spec.js` (new)
- `bench/analysis-solve.mjs` (new)

## Proposed fix

- `Float64Array` and `Int32Array` only; no per-iteration allocation.
- Jacobi preconditioner first; incomplete Cholesky or a multigrid step only if the benchmark shows the need.
- A matrix-free path (the voxel mesh's elements are identical, so K·x needs one 24 × 24 block) is the likely fast route; keep the solver's interface a function `apply(x, out)` so both fit.
- Cancellation through the kernel's existing primitives (`CLAUDE.md`, Performance).
- Rejected in the record: `mathjs` (size), `ml-sparse-matrix` and `@thi.ng/sparse` (no solver seen). Re-check at `docs-047`.

## Effort

L (multi-session / needs design discussion)

## Testing

Residual below 1e-8 relative on: a 1D and 3D Laplacian, a random symmetric positive-definite matrix, an identity. Benchmark target, measured on the reference laptop and a phone: 100,000 unknowns in under 10 s; record the real figure and revisit the design if it misses.

- Degenerate: a singular matrix (stop with a reason at the iteration cap), a zero right-hand side, a 1 × 1 system, an empty row, duplicate triplets (summed), cancellation mid-solve.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-062`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-085` and `core-086` (main-thread blocks and a GC pause when a dense result landed): transfer the solution buffer, do not copy it, and check `scripts/main-thread-readings.spec.js`.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

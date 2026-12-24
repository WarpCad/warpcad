---
title: Sparse matrices and a conjugate-gradient solver in typed arrays
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [docs-051]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

**Shipped 2026-12-23.** As specified: `csr.js`, `dense.js`, `pcg.js` (async, yields every 100 ms when given a signal; cancellation returns `reason: 'cancelled'`; a non-positive curvature stops with `not-positive-definite`), each with a spec, and `bench/analysis-solve.mjs`. Jacobi was enough: 100,000 unknowns solve in 0.14 to 4.2 s on the laptop (see `bench/results/2026-12-23-core-139.md`). The phone figure waits on OWNER.md. Matrix-free costs about 1.6x per iteration but about 9x less memory.

## Goal

**In user terms:** nothing visible. A stress analysis of a whole part is a system of a hundred thousand equations; this is the engine that solves it without a dependency.

**Done** is a framework-free CSR matrix type, assembly from triplets, matrix-vector product, and a preconditioned conjugate-gradient solver with progress and cancellation, running in a worker and in Node.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `src/core/analysis/linalg/csr.js`, `pcg.js`, `dense.js`, each with a `.spec.js` (new)
- `bench/analysis-solve.mjs` (new)

## Proposed fix

- `Float64Array` and `Int32Array` only; no per-iteration allocation.
- Jacobi preconditioner first; incomplete Cholesky or a multigrid step only if the benchmark shows the need.
- A matrix-free path (the voxel mesh's elements are identical, so K·x needs one 24 × 24 block) is the likely fast route; keep the solver's interface a function `apply(x, out)` so both fit.
- Cancellation through the kernel's existing primitives (`CLAUDE.md`, Performance).
- Rejected in the record: `mathjs` (size), `ml-sparse-matrix` and `@thi.ng/sparse` (no solver seen). Re-check at `docs-051`.

## Effort

L (multi-session / needs design discussion)

## Testing

Residual below 1e-8 relative on: a 1D and 3D Laplacian, a random symmetric positive-definite matrix, an identity. Benchmark target, measured on the reference laptop and a phone: 100,000 unknowns in under 10 s; record the real figure and revisit the design if it misses.

- Degenerate: a singular matrix (stop with a reason at the iteration cap), a zero right-hand side, a 1 × 1 system, an empty row, duplicate triplets (summed), cancellation mid-solve.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-085` and `core-086` (main-thread blocks and a GC pause when a dense result landed): transfer the solution buffer, do not copy it, and check `scripts/main-thread-readings.spec.js`.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

**Decided 2026-12-24 (owner, /owner), Q279:** Keep both: a cancelled solve is a result with a reason, and a singular system stops early with its reason.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

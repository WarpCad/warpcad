---
title: Linear static stress analysis of a whole body
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-136, core-139, core-140, testing-075]
status: done
---

**What shipped (2026-12-23).** `src/core/analysis/fem/`: `hex8.js` (eight-node hexahedron, isotropic; the incompatible-modes element of Wilson and Taylor by default, condensed to 24 x 24, full integration kept), `assemble.js`, `stress.js` and `solveStatic.js` (matrix-free conjugate gradient on `core-139`'s solver with held degrees of freedom eliminated, tolerance 1e-8); `analysis.worker.js`, `analysisClient.js` and `analysisJob.js` (the worker protocol, testable in Node, as `kernel/evaluationJob.js` is) with progress and cancel, and a main-thread fallback that slices 100 ms. Out: displacement, von Mises, maximum principal (an addition), and the stress across the print layers (`layerNormalMpa`, n^T s n with the build direction defaulting to z) with its in-plane shear, the peak tensile layer stress judged against `core-136`'s across-layer allowable (PLA 36.6 MPa); interlayer shear is reported, not judged. Stress is at cell centres. Corpus (`__fixtures__/validation/fem.json`, five cases): patch test exact (4e-13 MPa), bar in tension -0.53 % (tolerance 1 %), cantilever tip at the default 140 x 14 x 14 mesh -0.20 % (tolerance 5 %) and converging 0.9894 to 0.9971 on refinement, plate with a hole -2.9 % against the finite-width K_t of 2.506 on maximum principal (tolerance 15 %; the stair-stepped hole edge is stated), no supports refused ("rigid"). Differs from the proposal: two islands with one unsupported is refused, not solved (Q282); Poisson's ratio is 0.35 for table materials, which carry none (Q282); the plate is judged on finite-width K_t, not 3 (Q283); a peak beside a fully held face grows under refinement, stated in `notChecked`, for `ai-080` to carry (Q283). The phone step: 94,500 unknowns in 5.6 s in a worker, 24 s at 4x and 36 s at 6x CPU throttle on the main-thread fallback; see the decision record. `axia-fem` was read and not adopted. `bench/analysis-validation.mjs` and `bench/analysis-solve.mjs` (new `fem-cantilever` case) run the corpus and the timing. Not done, left as notes: a 16 ms slice for the fallback instead of 100 ms, and a node-stencil product (about 2.4 times fewer multiply-adds) as a possible speed task. Unit tests only; nothing existing changed in behaviour, so no acceptance scenario is affected (`scripts/import-cycles.spec.js` green); `scripts/main-thread-readings.spec.js` green. `bench/evaluation-mainthread.mjs` was not run, since nothing in the app can start a solve until `ai-080`; a real client and worker were measured in Chromium instead.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** for a shape no hand formula fits, compute how it deforms and where the stress peaks under a load, and return a field that can be drawn on the part.

**Done** is a framework-free solver: voxel mesh, material, fixed faces and loaded faces in; displacement, a stress measure per cell (von Mises, and the stress across the print layers, which is the one that matters for FDM), the peak and its location out. It runs in a worker with progress and cancel, and under Node.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `src/core/analysis/fem/hex8.js`, `assemble.js`, `solveStatic.js`, `stress.js`, each with a `.spec.js` (new)
- `src/core/analysis/analysis.worker.js` and a client, after the pattern of `src/core/kernel/evaluationClient.js` (new)

## Proposed fix

- Eight-node hexahedra, isotropic linear elasticity to start. Orthotropic stiffness (weaker across layers) is a second step, behind the same interface.
- Report the stress resolved on the layer plane against `core-136`'s across-layer allowable, not only von Mises.
- **First step is a measurement, not the solver:** a throwaway matrix-free hex8 product on 100,000 unknowns on the reference phone. If it cannot finish in tens of seconds, stop and revisit the decision record (Pyodide and `scikit-fem` are the recorded fallback).
- A superseded solve is cancelled, not awaited. Results live in plain non-reactive typed arrays.
- Out of scope: contact, plasticity, large deflection.

## Effort

L (multi-session / needs design discussion)

## Testing

Against `testing-075`'s corpus: cantilever tip deflection within 5 % at the default mesh and converging on refinement; a bar in tension within 1 %; a plate with a hole within 15 % of K_t = 3 (stair-stepping; state it); a patch test exactly.

- Degenerate: no supports (rigid-body motion: refuse and say so), a load on a face with no surface nodes, two islands with one unsupported, zero load, a one-cell body, cancel mid-solve.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-029`, `core-079`, `core-085` (work kept off the main thread): `scripts/main-thread-readings.spec.js` and `bench/evaluation-mainthread.mjs` with a solve running.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

**Decided 2026-12-24 (owner, /owner), Q282:** Keep refusing a body with an unsupported piece, and keep the stated default Poisson's ratio of 0.35.

**Decided 2026-12-24 (owner, /owner), Q283:** Judge the plate-with-a-hole case on the finite-width factor (2.506) and maximum principal stress, and keep the warning about a peak beside a clamp, which `solveStatic.js` and `analyse_stress` already give.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

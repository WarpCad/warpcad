---
title: Linear static stress analysis of a whole body
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-136, core-139, core-140, testing-075]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

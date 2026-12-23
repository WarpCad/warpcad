---
title: Remove material a load does not need, keeping the result printable
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-141]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "A shelf bracket with the least plastic that still holds 50 lb." Start from a block, keep the mounting faces, and carve away what carries no load, without producing overhangs that need support.

**Done** is a framework-free optimiser: a design volume, kept regions, loads, supports, a target volume fraction, a build direction and a maximum overhang angle in; a density field and a watertight surface extracted from it out.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-081`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-081`.

## Affected files

- `src/core/analysis/topopt/simp.js`, `filters.js`, `extract.js`, each with a `.spec.js` (new)

## Proposed fix

- SIMP with a density filter on the voxel grid, optimality-criteria update, `core-141` as the inner solve.
- Printability as constraints: an overhang filter along the build direction, a minimum member size no smaller than `PRINT_DEFAULTS.minWallMm`.
- Surface by marching cubes, then `makeWatertight`. The result is a mesh, so in the document it is a mesh asset, not editable features: say so plainly in the result.
- Tens of inner solves: progress, cancel, and a hard cap on iterations and cells.

## Effort

L (multi-session / needs design discussion)

## Testing

The textbook cantilever and bridge cases reach the published topology class (member count, not pixel match) and a compliance within 10 %; with the overhang filter on, no surface exceeds the limit angle by more than one cell; the output is watertight.

- Degenerate: a target fraction of 0 or 1, a kept region that is the whole volume, loads on removed material, a disconnected result (reject it).

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-lighten.e2e.js`, owned by `ai-081`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-111` (booleans and near-flush faces): the extracted surface must survive a union with the kept mounting faces.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

## As built (2026-12-22)

Built as proposed, in `src/core/analysis/topopt/` (`simp.js`, `filters.js`, `extract.js`, specs, and a top88 port under `__fixtures__/`), plus an `optimise` job in `analysisJob.js` and an optional per-cell stiffness factor in `fem/assemble.js`. Textbook numbers: bridge c = 234.547 against 233.71 published (+0.36 %, 2 holes); cantilever c = 109.057 against 108.488 from the top88 port (+0.52 %, 2 holes). Overhang on the final cells is within one cell, members hold the 1.2 mm minimum, the surface is watertight, and the `core-111` union re-run (flush, proud and short variants) is green. Five deviations (marching tetrahedra, the member window, volume-preserving threshold, kept cells and islands, overhang reported not repaired) are in `docs/decisions/3d-print-analysis.md`, "As built (core-143)". `analysisClient.js` has no `optimise` method yet; `ai-081` adds it. No acceptance scenario touched: no UI surface, and the one change to existing code is an optional argument.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

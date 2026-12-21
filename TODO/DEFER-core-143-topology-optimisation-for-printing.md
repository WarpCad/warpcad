---
title: Remove material a load does not need, keeping the result printable
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-141]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

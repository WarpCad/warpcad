---
title: 'Spike: boundary-fitted tetrahedral meshing through WASM, licence first'
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [docs-051, core-141]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** nothing visible. Voxels overstate stress at curved surfaces. A tetrahedral mesh that follows the surface fixes that, but every good mesher is a C++ library with its own licence.

**Done** is a dated section in the decision record: which meshers were built to WASM, their size, their time and failure rate on the app's own bodies (including meshes that are barely watertight), each licence read from source, and a recommendation. Nothing is adopted.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `bench/analysis-tet-mesh.mjs` (new, not shipped)
- `docs/decisions/3d-print-analysis.md`

## Proposed fix

Candidates and reported licences, to be confirmed by `docs-051`: TetGen (AGPL-3.0, which would match this project's own licence but is not on the `npm run licenses` allow-list), fTetWild (MPL-2.0, on the list, heavy build), Gmsh (GPL). Shewchuk's Triangle is excluded (non-commercial terms). **Any adoption is the owner's decision and a separate task**, with a ten-node tetrahedron element added to `core-141`.

## Effort

L (multi-session / needs design discussion)

## Testing

No shipped code. If adoption follows: the plate-with-a-hole case within 5 % of K_t = 3, and WASM load on all three engines under the production CSP.

- Degenerate inputs the spike must try: a thin wall, a sharp trailing edge, two islands, a near-degenerate triangle soup from a boolean.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-111` (faces within 0.01 mm): feed the mesher a body with a near-flush cut.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

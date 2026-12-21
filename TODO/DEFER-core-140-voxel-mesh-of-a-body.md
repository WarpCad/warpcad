---
title: Turn a body into a voxel (hexahedral) mesh for analysis
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-135]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** nothing visible. A stress solver needs the part cut into small blocks. Voxels are crude at curved surfaces but cannot fail on a messy mesh, and need no outside library.

**Done** is a framework-free function from a watertight body and a cell size to an occupancy grid with node numbering, surface-node lookup (for applying loads and supports to a picked face) and a volume within a stated tolerance of the body's.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `src/core/analysis/mesh/voxelize.js`, `grid.js`, each with a `.spec.js` (new)

## Proposed fix

- Scanline parity along one axis per column, from the same triangles the export writes.
- Cell size from a target cell count, capped; return the size used.
- Stair-step surfaces overstate peak stress at corners. Say so in the result (`notChecked`), and leave boundary-fitted cells to `core-148`.
- The grid is geometry derived from the timeline: never persisted (`CLAUDE.md`, Architecture).

## Effort

M (a few hours)

## Testing

Volume within 2 % for a box, sphere, tube and the bracket fixture (`e2e/fixtures/bracket.warpcad`) at the default cell count; symmetric bodies give symmetric grids.

- Degenerate: a body thinner than one cell (refine or refuse, never an empty grid in silence), two islands, a cavity, an open or non-manifold body, a zero-volume body, a cell count over the cap.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-093` (thin features misread on a helical gear): voxelise that gear and check the teeth are connected to the hub.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

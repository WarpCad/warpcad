---
title: Turn a body into a voxel (hexahedral) mesh for analysis
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135]
status: done
---

**What shipped (2026-12-23).** `src/core/analysis/mesh/grid.js` (the `VoxelGrid`: occupancy, hex8 element nodes in the corner order `bench/analysis-solve.mjs` uses, node numbering both ways, `islandsOf`, surface-node lookups by point, by face and by solid) and `voxelize.js` (scanline parity along z over the same closed shells `massPropertiesOf` measures, 30,000 solid cells by default, capped at 100,000 solid and 4,000,000 lattice cells, the size used returned). Measured at the default against the faceted body, tolerance 2 %: box -1.74 % (0.585 mm), sphere Ø40 -0.22 % (1.035 mm), tube Ø40/Ø20 x 50 -0.24 % (1.162 mm), `bracket.warpcad` -0.37 % (0.572 mm), helical gear (24 teeth, m2) -1.27 %. A 40x40x0.4 plate is refined once to 0.2 mm; a 100x100x0.05 sheet is refused with a sentence. `core-093` re-run: the gear is one island with 24 tooth groups beyond the root. Different from the proposal: a box-fitting size is tried only after a miss (always snapping made the bracket worse), and a body is refused rather than returned with a warning when 2 % cannot be met at the cap (Q280). Touching parts are one bonded grid, noted in `notChecked` (Q281). Unit tests only; nothing existing changed, so no acceptance scenario is affected (`scripts/import-cycles.spec.js` green).

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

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

**Decided 2026-12-24 (owner, /owner), Q280:** Keep how the voxel mesh refuses, caps and sizes itself.

**Decided 2026-12-24 (owner, /owner), Q281:** Keep both: parts touching face to face are bonded, and edge-only or corner-only contacts are separate pieces.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

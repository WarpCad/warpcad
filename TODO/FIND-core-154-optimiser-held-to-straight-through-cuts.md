---
title: The topology optimiser can be held to straight-through cuts along one axis
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (core-152's go)
depends: [core-143, core-152]
status: open
---

## Goal

**In user terms:** none on its own; `ai-086` uses it so a lightened part comes back as sketched pockets.

**Done** is `optimiseTopology` taking a **cut axis**: every cell in a column along it gets one density, so the layout is a 2D
outline, and the solution carries that outline's field. Without the option every existing result is unchanged.

**Stop here if it does not hold up.** `core-152`'s prototype beats the mesh on a 60 × 20 × 30 mm block except when the part prints
as it sits: 26 % over the mesh with a load straight down, 155 % over with the same load pushed sideways too. This task has to bring
both within 10 % (peak von Mises 5 mm clear of the clamps, equal mass, 0.625 mm lattice). If it cannot, record the figures in
the decision, close `core-155`, `ai-086` and `core-156` unbuilt, and leave the mesh. Do not tune for these two cases alone:
the five that pass today must still pass.

`core-152` proved this in `bench/lighten-as-features.mjs` (`optimiseCuts`, `slabOf`, `planeOf`); the figures and the reasons are
in `docs/decisions/3d-print-analysis.md`, "A lightened part as editable features". Re-derive the code to `src/`'s standard: the
prototype has no cancel, no progress and no unit tests.

## Interaction model

Does not apply: a `core` change with no UI surface.

## Documentation

Does not apply: no UI surface.

## Affected files

- `src/core/analysis/topopt/cuts.js` and `.spec.js` (new)
- `src/core/analysis/topopt/simp.js` (share the loop, do not copy it), `src/core/analysis/analysisJob.js`, `analysisClient.js`

## Proposed fix

- **A slab when the body is already an extrusion** along the axis with nothing kept across its ends: a grid one cell thick,
  the load scaled by its share of the width. Cells can then be 1 mm where the 3D grid's are 2.3 mm. Coarse cells do not
  work here: at 2.29 mm the traced part hinged at a node (see the decision's figures).
- **A slab needs loads and supports that are the same all along the axis.** A point load at one corner is not, and the slab
  cannot see the twist. Refuse the axis unless every loaded and held region spans the body along it.
- The projection (Wang, Lazarov & Sigmund 2011, η = 0.5, sharpness doubling to 16) and the penalty climbing from 1 to 3.
  Without the projection the outline is a guess inside a grey band.
- The overhang filter runs in the outline's plane; a cut along the build direction needs none.
- **Pinched joints** are the failure to fix. More iterations and a smaller member did not help. Try first: a robust
  formulation (the same paper's eroded and dilated outlines), then the overhang filter's order against the projection. With the
  part on its side, where no overhang filter runs, both loads pass.
- Kept faces at least 1.2 mm deep in the fine grid.
- Out of scope: cuts along two axes at once (`core-156`).

## Effort

L

## Testing

- **Bench:** `node bench/lighten-as-features.mjs --case block,block-long,askew`, and the last two with `--build 1,0,0`,
  `0,1,0` and `0,0,1`: the seven block rows of the decision's table, restated.
- **Unit:** the MBB and cantilever cases of `simp.spec.js` through the slab, against `__fixtures__/top88.js` with the same
  projection; the gradient against finite differences (relative error under 1e-4); a slab and a full-width 3D run of the same
  prism agree on compliance within 5 %.
- **Degenerate cases:** a cut axis both of whose ends are kept faces (refused: a closed cavity); a body that is not an extrusion
  along the axis (refused with that sentence); a target the kept layers already pass; cancel mid-run.
- **Regression:** `simp.spec.js` and `analysisJob.spec.js` unchanged and green.
- **Acceptance scenarios this could break:** none; nothing in the app calls it yet.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

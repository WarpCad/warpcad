---
title: A lightened mesh misses the faces it was told to keep, by up to 0.3 mm
category: core
kind: finding
priority: high
model: opus
milestone: none — Findings table, filed 2026-12-24 (found by core-152)
depends: [ai-081]
status: done
---

**What shipped** (both parts of the proposed fix, plus two additions). `voxelize` takes `fitBox`, passed only by
`lighten_part`; the surface is moved onto the original's planes by one increasing map per axis
(`topopt/keptFaces.js`) before decimation, which then never moves a vertex off a plane. A named flat face the cells
would miss by more than half a cell is refused before optimising, and the result carries `keptFaces`, with a sentence
in `assumptions`. Only faces flat and square to the world axes are moved; others are stepped by the cells and their
distance is reported. On the 60 x 20 x 30 mm block the cells are now 2.5 mm, the worst offset 0 mm (was 0.302) and the
mass 17.6 g (was 17.9). Follow-ups: `core-157` (the research bench no longer matches) and `core-158` (the peak is
solved on the unmoved cubes).

## Problem

`lighten_part` promises that the kept faces "stay as they are". On `ai-081`'s own 60 × 20 × 30 mm block they do not. The
default 3,000 cells come out 2.289 mm across, which does not divide the box, so the design grid is 59.53 × 20.60 × 29.76 mm and
the stored mesh has that size: each x face 0.24 mm short, each y face 0.30 mm proud, the bottom 0.12 mm up and the top 0.12 mm
down (`core-152`, measured on the decimated surface). No part of the mesh lies in a kept face's plane.

`voxelize` tries cell sizes that fit the box only when the grid's volume misses by more than 2 % (`mesh/voxelize.js`). This
grid's volume is within that, so it is accepted. A 40 × 10 × 10, 50 × 25 × 25, 80 × 30 × 12 and 100 × 20 × 30 mm block
came out exact, and so did the docs' bracket, so it depends on the size.

A second, smaller loss is by design: the surface chamfers every convex edge by half a cell, so on the docs' bracket the
back face keeps 653.3 of its 680.0 mm². `accuracy.statement` says that; nothing says the faces move.

## Affected files

- `src/core/analysis/mesh/voxelize.js`, `src/ai/tools/lighten.js`, `src/core/analysis/topopt/extract.js`, their specs

## Proposed fix

Prefer the first of these that holds up:

1. Ask `voxelize` for a size that fits the box in whole cells whenever one lies within its 10 % search, by an option only
   `lighten_part` passes, so no other analysis changes. This block then gets 2.5 or 2 mm cells.
2. Where none fits, move the surface's vertices on a kept side onto that side's plane before decimating, and check the
   surface is still closed. A move of more than half a cell is a refusal.

State in the result how far any kept face is from the original's, measured on the stored mesh.

If the editable-features route (`core-154`, `ai-086`) lands first, this still matters: the mesh stays as the fallback.

## Effort

M

## Testing

- **Unit:** `lighten.spec.js`: on the 60 × 20 × 30 mm block every kept side of the stored mesh lies in the original's plane
  within 1e-3 mm, and the mesh stays closed. Write it first; it fails today by 0.12 to 0.30 mm. The same on a box with no common
  cell size (say 61.3 × 19.7 × 29.1 mm) and on the docs' bracket.
- `voxelize.spec.js`: the default (no option) gives the grids it gives today.
- **Closed findings re-run:** `ai-081`'s reproduction (44.6 g to 17.9 g on this block). The mass may move; restate it, and
  update `e2e/ai-lighten.e2e.js`, which asserts it.
- **Acceptance scenarios this could break:** 11 (export), 24 (edit while the Assistant works).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

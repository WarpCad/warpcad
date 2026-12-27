---
title: "A lightened mesh of a symmetric part has two bevelled edges and two square ones"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-185). Parked 2026-12-27 (filing bar): half a cell of bevel on a lightened mesh
depends: []
status: deferred
---

## Problem

`core/analysis/topopt/extract.js` splits every cube along the same diagonal. On the stored mesh, two of the four edges
round a face are then bevelled (half a cube wide) and two are square, along each axis, although the part and its loads are
symmetric. What is left of a held or loaded face sits up to a quarter of an optimiser cell off the middle each way.

`core-185` kept the force through the middle of the original's face in Lighten's own checks. The shape itself is
unchanged: the printed part is slightly lopsided, and anything else that reads the stored mesh sees it so.

## Affected files

- `src/core/analysis/topopt/extract.js` and its spec

## Proposed fix

Choose each cube's split so that mirrored cubes split as mirror images (for example by the parity of the cell's indices,
measured from the middle of the grid), and check the surface stays closed where neighbouring splits meet. Every lightened
mesh changes, so re-measure the figures in `docs/strength-checks.md` and the mesh rows in
`docs/decisions/3d-print-analysis.md`.

## Effort

M

## Testing

- **Unit:** a box's mesh, mirrored in y and in z about its middle, is the same set of triangles to within a tolerance, and
  stays closed.
- **E2E spec:** none new; re-run `e2e/analysis-panel.e2e.js`'s Lighten tests.
- **Acceptance scenarios this could break:** those that run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

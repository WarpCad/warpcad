---
title: 'Research: re-express a lightened part as editable features'
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (owner, OWNER.md Q291)
depends: [ai-081]
status: done
---

**Done 2026-12-24: go, in stages, with the mesh kept as the fallback. It is not a clean pass.** Sketched pockets subtracted from
the original beat the mesh in five of seven block runs at equal mass, with the kept faces exact. Printing as it sits (+Z)
fails: 26 % over the mesh's clear peak stress with a load straight down, 155 % with the same load pushed sideways too. The
L-shaped bracket is borderline, 7 to 11 % over. The evidence is narrow (two shapes, one plastic, one main target), part of the
win is the slab's smaller cells, the cells are stair-stepped and nothing was timed in a browser. Figures and limits:
`docs/decisions/3d-print-analysis.md`, "A lightened part as editable features"; prototype `bench/lighten-as-features.mjs`.
Filed [`core-153`](../FIND-core-153-lightened-mesh-misses-the-kept-faces.md),
[`ui-214`](../FIND-ui-214-lighten-panel-asks-which-way-it-prints.md),
[`core-154`](../FIND-core-154-optimiser-held-to-straight-through-cuts.md),
[`core-155`](../FIND-core-155-pocket-sketches-from-a-cut-layout.md),
[`ai-086`](../FIND-ai-086-lighten-part-lands-editable-features.md) and
[`core-156`](../FIND-core-156-cuts-along-two-axes.md); owner questions Q304 and Q305.

**Decided 2026-12-24 (owner, /owner), Q291:** `lighten_part`'s result should be re-expressed as editable features, not left as
a generated mesh. This is the research half. Until something better ships, `lighten_part` and `ui-210` keep landing the mesh
asset, which exports, prints and undoes whole.

## Goal

**In user terms:** after "make this bracket lighter", the new part can be edited like any other: move a rib, thicken a web,
resize a hole. Today it is a mesh with no sketch, dimensions or history.

**Done** is a dated section in `docs/decisions/3d-print-analysis.md` with a working prototype's figures on the shapes below, a
go or no-go recommendation, and, on a go, the implementation tasks filed. Nothing in the app changes in this task.

## Interaction model

Does not apply: research with no UI surface. The tasks it files carry their own.

## Documentation

Does not apply: no UI surface. `docs/strength-checks.md`, "Lighten a part", changes with the implementation.

## Affected files

- `docs/decisions/3d-print-analysis.md`
- `bench/` (a prototype script; not shipped code)
- Read only: `src/core/analysis/topopt/` (the optimiser and `decimate.js`), `src/ai/tools/lighten.js`

## Proposed fix

1. **Compare routes**, using only features the timeline already has where possible:
   - Keep the original body's features and subtract fitted pockets and holes (sketched outlines, extruded along one axis).
   - Rebuild from the inside: fit webs and ribs to the optimised layout's skeleton and union them with the kept faces.
   - Constrain the optimiser first (one extrusion direction, so the layout is a 2D outline), then trace that outline as a
     sketch.
2. **Prototype the most promising one** on `ai-081`'s 60 × 20 × 30 mm block (50 lb, 40 % target) and the docs' L-shaped bracket.
3. **Measure** for each: feature count, mass against the mesh result, peak stress from `solveStatic` against the mesh result,
   unsupported overhang, and whether the kept faces are exact.
4. **Recommend.** The result is only approximately as strong as the optimised layout, so say how the tool would re-check and
   report the fitted part's own stress, never the mesh's. Say what happens when fitting fails (the mesh stays the fallback, or a
   refusal).

New dependencies are not assumed; one that looks necessary is an owner question.

## Effort

L (multi-session / needs design discussion)

## Testing

No shipped code. The prototype's figures are the evidence; state the tolerance used for "as strong" (propose peak stress within
10 % at equal mass). Degenerate cases to try: a layout with a web thinner than two cells, a hole that breaks through a kept
face, and a layout with no symmetry. **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

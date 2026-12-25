---
title: Trace a cut layout into a sketch of pockets and subtract it from the original
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (core-152's go)
depends: [core-154]
status: done
---

**What shipped (2026-12-25).** `fitPockets` and `pocketRecords` in `src/core/analysis/topopt/pockets.js`; nothing in the app
calls them (`ai-086` will), and the bench's slab route now does. One difference from the prototype: outline points are placed
where the level falls between two samples, so the 0.2 % volume band can be met. Limits:

- It says nothing about strength. `ai-086`'s stress check of each part, with the mesh as the fallback, stays mandatory.
- Three of the ten bench rows were run again (`docs/decisions/3d-print-analysis.md`, "The fit as shipped"), on blocks only.
- Nothing was run in a browser or a real worker.
- The optimiser still refuses a kept end (`slabOfCut`), so blind pockets are reached only by tests.
- A cancel is not heard inside one boolean.
- A kept face is measured over its whole plane, so one kept only under a load's patch could be refused wrongly.

No acceptance scenario applies: nothing in the app calls it.

## Goal

**In user terms:** none on its own; it is the half of `ai-086` that turns an outline into features a person can edit.

**Done** is a framework-free function: the outline field from `core-154`, the original body and a target volume in; out, the
records to append (one `primitive.sketch` of pocket outlines, a `transform.rotate` when the axis is not Z, one
`boolean.subtract`), or a refusal that says why the fit failed. It writes nothing.

`core-152`'s prototype is `smoothField`, `pocketsAt`, `recordsOf` and `fit` in `bench/lighten-as-features.mjs`.

**Decided 2026-12-25 (owner, OWNER.md Q307):** go ahead for every print direction. Each part is stress-checked on the finer lattice, and lands as today's mesh, with the reason, when the pockets do not pass. `core-154` met its gate on the seven agreed rows, but fragilely:
a fresh block is 31 to 63 % over the mesh (`docs/decisions/3d-print-analysis.md`, "Straight cuts that hold when the part prints as it sits").

**From `core-154`:** the input is `solution.outline` (`axis`, `plane`, `dims`, `originMm`, `cellSizeMm`, `fromMm`, `toMm`, `density`, `kept`,
`inside`; `CutOutline` in `src/core/analysis/topopt/cuts.js`). Drop free-standing crumbs as the bench's `withoutCrumbs` does.

## Interaction model

Does not apply: a `core` change with no UI surface.

## Documentation

Does not apply: no UI surface.

## Affected files

- `src/core/analysis/topopt/pockets.js` and `.spec.js` (new)
- Read only: `src/sketch/trace.js` (`contoursOf`, `ringSelfIntersects`), `src/sketch/simplify.js`, `src/sketch/profile.js`,
  `src/core/operationRecords.js` (build the Subtract with its builder)

## Proposed fix

- Trace the level curve of the smoothed field and simplify it. Kept cells stay solid whatever is beside them, so no pocket
  reaches a kept face. A cut runs 1 mm past an open face, and stops at the kept layer on a kept end.
- Bisect the level until the evaluated body has the target volume, within 0.2 %.
- Drop a pocket under two walls each way (5.76 mm²): not worth a feature.
- **Refuse, do not repair**, when: the result is not one closed solid (try up to four nearby levels first, because the boolean
  can leave open edges where outlines meet), it is in more than one piece, no level reaches the volume, or a kept face's area
  changed.
- Round outline points to 0.01 mm. Put the pockets in one sketch, so a rib is moved by editing the outlines on both its sides.

## Effort

M

## Testing

- **Unit:** a synthetic field with one round hole gives one outline of the right area within 1 %; the evaluated volume meets the
  target within 0.2 %; the kept faces' area is the original's within 1e-6 mm²; each of the three axes puts a pocket where the
  field has it (an off-centre hole, so a mirrored turn fails); a point moved in the sketch evaluates to one closed body.
- **Degenerate cases:** a web thinner than two cells; a layout cut into two pieces (refused); a kept face at one end of the cut
  (a blind pocket) and at both (refused); an island of material inside a pocket; an empty field; an outline that crosses itself
  after simplifying.
- **Acceptance scenarios this could break:** none; nothing in the app calls it yet.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

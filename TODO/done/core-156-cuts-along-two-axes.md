---
title: Lighten a bracket with cuts along two axes
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (core-152's go)
depends: [ai-086, perf-013, perf-014]
status: done
---

**What shipped** (2026-12-26): Lighten tries cuts along two axes when no one-axis layout passes and a usable axis was
refused because the body is not an extrusion that way; two sketches, two Subtracts, one Undo, the same 10 % gate. Of 14
cases on 6 bodies, 7 passed in every run made, 4 only in some and 3 never. Brackets wait 45 to 165 s longer. New code is
in `topopt/columns.js`; the figures are in `docs/decisions/3d-print-analysis.md`, "Cuts along two axes".
`bench/lighten-as-features.mjs` was not extended. Filed `perf-016` and `core-174`.

## Goal

**In user terms:** an L-shaped bracket, not only a block, comes back as editable pockets: one sketch trims the plate, another
cuts windows in the arm.

**Done** is a measured answer first, then the code if it holds up: the docs' bracket and at least two more bodies that are not
extrusions along any one useful axis, each within the 10 % gate or a stated reason why not.

**Decided 2026-12-25 (owner, OWNER.md Q307):** go ahead for every print direction. Each part is stress-checked on the finer lattice, and lands as today's mesh, with the reason, when the pockets do not pass. `core-154` met its gate on the seven agreed rows, but fragilely:
a fresh block is 31 to 63 % over the mesh (`docs/decisions/3d-print-analysis.md`, "Straight cuts that hold when the part prints as it sits").

**From `core-154`:** `cutAxis` takes one axis only.

**From `ai-086`:** what two axes need that is not there:

- the density product over the two axes in the optimiser (below);
- `fitPockets` and the landing (`pocketRecords`, `writeLightened`) for two sketches;
- the "in two sketches" wording of the result line.

It waited on `perf-013` too, which closed on 2026-12-25, and on `perf-014`, which closed on 2026-12-26: it can start. A
fully checked one-axis case takes about 25 to 110 s of the same 300 s on a laptop.

**From `perf-014`:** call `solveScaled` (`core/analysis/topopt/innerSolve.js`) for the two-axis solves, the stress
adjoint included: the pocket layout's direct factor relies on a layout one cell thick. Very sharp, thin layouts may need
more iterations (86 seen on one). `simp.js` still sends every run with `cut` set to the factor.

## Interaction model

Same surface as `ai-086`; no new control. The result line reads "Editable: 5 pockets in two sketches".

## Documentation

`docs/strength-checks.md`, "Lighten a part": the bracket example's figures and what it lands, with its picture retaken.

## Affected files

- `src/core/analysis/topopt/cuts.js`, `pockets.js`, `src/ai/tools/lighten.js`, their specs
- `bench/lighten-as-features.mjs` (more cases)

## Proposed fix

A cell's density is the product of its columns' densities, one per axis, so a cut along either empties it. `core-152` got the
docs' bracket to work this way, with less margin than the block: the decision's table has the figures. What it left open:

- **It is on the line.** 7 to 11 % over the mesh, by lattice. One axis is not enough: 37 MPa along Z alone against 23.
- **It depends on the member size.** A 2.5 mm filter held together; 1.5 mm cut the arm off its loaded end. Find a rule from the
  wall thickness, not a constant picked for one bracket.
- **The start matters.** Without the penalty climbing from 1 to 3, the arm's root came out about 8 mm of its 20 mm wide.
- **It is slow**: no slab, about 100 s beside the mesh's 110 s in Node, so running both may pass the five-minute cap in a browser. A faster
  inner solve comes first.
- **Outlines from two axes meet inside the part**, and the boolean sometimes left open edges. The prototype keeps the second
  axis's pockets an eighth of a cell further from the kept faces.

## Effort

L

## Testing

- **Unit:** the product's gradient against finite differences; the bracket's fitted peak against the mesh's at equal mass.
- **Degenerate cases:** an arm two cells thick; pockets from both axes meeting at a kept face; an asymmetric load.
- **E2E spec:** `e2e/analysis-panel.e2e.js`: the bracket fixture lands two sketches and one Undo removes both. Three viewports,
  three engines.
- **Acceptance scenarios this could break:** 10, 11, 12, as `ai-086`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: "A lightened mesh's peak stress reads a third low on the docs' bracket, so its margin looks too good"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while checking core-156)
depends: [core-156]
status: done
---

**What shipped (2026-12-26).** A landed mesh now shows the peak, margin, place and movement of the stored mesh solved
on about 60,000 cells, however the pocket search ends. The search does that solve first (worker phase `mesh`), so **Use
the mesh now** is offered once the figure is known, about 2 to 6 s later than before, rather than solving after the press.
Only when that solve cannot be made, or time ends during it, does the coarse figure stand, with a caution that it reads
low. On the docs' bracket printed on -X: 17.1 MPa and margin 2.14, where 10.5 and 3.47 were shown. Measurements, the
rejected options and the limits: `docs/decisions/3d-print-analysis.md`, "The landed mesh's stress (`core-175`)".

## Problem

When **Lighten** lands a mesh, the peak stress and margin it shows are solved on the optimiser's own cells. When it looks
for pockets it solves the same mesh again on about 60,000 cells, only to compare, and does not show that figure.

On the docs' bracket (`e2e/docs/fixtures/l-bracket.ndjson`, held at −X, 20 N down on +X, −X kept, 40 %, PLA, printed as
it sits), one body, 2026-12-26:

| Solved on | Mesh's peak | Where |
|---|---|---|
| The mesh stage's cells (what the panel shows after **Use the mesh now**) | 15.7 MPa, margin 2.33 | (−13.5, −6.5, 3.5) mm |
| 59,268 cells of 0.33 mm (the pocket check) | 23.4 MPa, margin about 1.56 | (11.5, 8.17, 3.5) mm |

The finer peak is 31.5 mm from the held face, so it is not the clamp's own. A person who compares the mesh with the
pockets (25.0 MPa on the finer cells) is misled: they look 59 % apart and are 6.6 % apart. Other parts were not looked at.

`core-158` is another matter: the stored surface moving off the solved cells.

## Affected files

- `src/ai/tools/lighten.js`, `src/core/analysis/topopt/asPockets.js`, their specs

## Proposed fix

Measure first: the mesh's peak on both sets of cells for the ten cases of `perf-014`'s table. Then, when the search for
pockets has solved the mesh on the finer cells and the mesh lands, show that peak, margin and movement. When it has not
(**Use the mesh now**, out of time, no axis to try), either solve it on the finer cells before showing it, about 2 to 6 s
on a laptop, or say plainly that the figure is from coarse cells and may read low.

## Documentation

`docs/strength-checks.md`: "Lighten a part" and the bracket example, whose note on 15.7 MPa then goes.

## Effort

M

## Testing

- **Unit:** the bracket's mesh result carries the finer figure; without a pocket search the statement or the figure is
  the one chosen above; the pocket result is unchanged.
- **E2E spec:** `e2e/analysis-panel.e2e.js`'s Lighten tests on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

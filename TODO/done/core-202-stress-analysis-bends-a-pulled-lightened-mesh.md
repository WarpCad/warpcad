---
title: "Stress analysis bends a lightened part that is pulled straight: 2.6 times the movement Lighten worked out"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-185)
depends: [core-185]
status: done
---

**What shipped (2026-12-28).** Settled at `analyse_stress`, not at the source. A lightened mesh now saves one new,
optional field when it lands, `faceMiddlesMm` in its `import.mesh` params: the middle of the original's flat face on
each side that is loaded or kept. A load on a side acts through it while the body is still that mesh, moved, turned,
resized or mirrored (`src/core/analysis/loadLine.js`). The `pull` mesh moves 0.267 mm at the default cells, from 0.704,
for Lighten's 0.261, so the Testing section's 25 % is met. This adds to the saved file; older builds ignore and keep it.
Meshes landed earlier keep the old answer until lightened again. The options that lost and the figures are in
`docs/decisions/3d-print-analysis.md`, "Stress analysis on a landed mesh". Left over, one line each in
`TODO/NOTICED.md`: Strength check and Vibration still read what is left of the face, `corner-55` still moves more than
Lighten said, and a second lightening takes the bevelled face for the original's. No owner question was added.

**Driven (2026-12-28), by script, production builds, Chromium and WebKit, 1440x900.** `pull` bar: 17.2 MPa on the
`main` build, 15.2 MPa with the new sentence on this one, unchanged by Undo and Redo, a move, a quarter turn, and a save
and reload; a project saved by the `main` build still gave 17.2 MPa. Re-run: `core-185` (Lighten's mesh peak 17.6 MPa,
and 0.260 mm at 100,000 cells for 0.261), `core-184` and `core-186` (the docs' 2000 N block: the "would break" line at
margin 0.204 and the near-face sentence).

## Problem

`analyse_stress` (**Analyse → Stress analysis**) loads the whole of what is left of an end face. On a lightened mesh that
remainder is off the middle (`core-201`), so a straight pull is applied off the bar's axis and bends it. Lighten's own
check no longer does this (`core-185`), so the two disagree about the same body. The tool's reply (the Assistant and MCP)
gives the movement; the panel shows the peak stress only. In the built app (Chromium and WebKit) the panel gave 17.2 MPa
on the landed `pull` mesh, as in the table below, where Lighten had shown 17.6 MPa on its own cells.

Measured in Node, with the steps `src/ai/tools/stress.js` takes, on the mesh of the `pull` case (80 x 30 x 10 mm, held at
-X, 200 lbf along +X, 40 %). The second column puts the force through the bar's axis, as Lighten now does:

| Cells asked for | Cell, mm | Largest movement, mm, as now / through the axis | Peak, MPa, as now / through the axis |
|---|---|---|---|
| 10,000 | 1.00 | 0.646 / 0.298 | 14.5 / 14.0 |
| default (30,000) | 0.68 | 0.704 / 0.267 | 17.2 / 15.2 |
| 100,000 | 0.46 | 0.886 / 0.261 | 21.3 / 17.9 |

The other cases `core-185` measured differ far less, because their loads bend the part anyway.

## Affected files

- `src/ai/tools/stress.js`, `src/core/analysis/fem/`, and their specs

## Proposed fix

`solveStatic` already takes a point the force acts through. Decide where `analyse_stress` should take it from for a body
that came from Lighten (the original's face, which the mesh asset does not record today), or settle it at the source with
`core-201` and measure what is left.

## Effort

M

## Testing

- **Unit:** the `pull` mesh's movement in `analyse_stress` is within 25 % of F·L/(E·A) scaled as Lighten reports it.
- **E2E spec:** none new.
- **Acceptance scenarios this could break:** those that run Stress analysis.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

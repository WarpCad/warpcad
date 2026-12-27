---
title: "Stress analysis bends a lightened part that is pulled straight: 2.6 times the movement Lighten worked out"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-185)
depends: [core-185]
status: open
---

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

---
title: One step to hinge two selected bodies together
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-11-29 by core-095 (its "Out of scope" follow-up)
depends: [core-095, ui-165]
status: open
---

## Goal

`core-095` said to file this if the manual path to hinge two bodies takes more than six actions. It takes eight, for
the PiPiece camera and screen: place the camera housing, place the screen housing, drag **Bolted clevis pivot** in, snap
it to the camera's edge, Union the clevis part with the camera, Union the tang part with the screen, Subtract `keepOutB`
from the camera, and Subtract `keepOutA` from the screen. The order matters too: each Union must take the hinge's part
first, or the whole hinge is retired (`ui-165`, "Union order").

**Done**: with exactly two bodies selected, a **Hinge between** operation (Operations toolbar, disabled unless exactly
two bodies are selected) asks which edge, places a hinge there with the axis along that edge, and does the two unions
and two subtracts as **one** undoable step. The hinge record stays editable afterwards (`ui-052`'s dependent repair).

## Open design questions (for the implementing run to settle, or ask)

- How the edge is picked: the shared edge nearest the two bodies' contact, or a pick in the viewport.
- Butt or clevis by default, and which body gets side A.
- Whether it writes one composite record or the six records the manual path writes (the second keeps each step visible
  in History, the first is one row).

## Interaction model

- **Precondition**: exactly two bodies selected, neither a hinge.
- **Trigger**: an Operations toolbar button beside Union (operation, never in the creation list).
- **Feedback**: both bodies hinged, the hinge selected, History shows the operation as one row (or one group).

## Documentation

`docs/hinges.md`, a third example: the PiPiece in one step.

## Testing

An `e2e/hinges.e2e.js` case that selects two boxes, runs the operation, and confirms one Undo restores both. Phone,
tablet and laptop, three engines. **Acceptance**: 4 (boolean gating), 6 (group vs sub-part selection).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

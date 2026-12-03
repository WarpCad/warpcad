---
title: One step to hinge two selected bodies together
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-11-29 by core-095 (its "Out of scope" follow-up)
depends: [core-095, ui-165]
status: done
---

> **Retirement note (2026-12-03 UTC):** shipped as the owner's three decisions describe. **Hinge between** arms an edge
> pick in the 3D view, previews the hinge, and appends the hinge (posed), two Subtracts and two Unions in one undoable
> step (`src/core/hinge/edges.js`, `between.js`; `docs/hinges.md` Example 3). The frame comes from the tapped edge's
> faces, with the axis on the edge, so each half sits half inside its body. **Different from the file below:** the
> button sits after Group, at the end of the Combine cluster. The Inspector sheet folds to its tab while the tool is
> armed, found by driving the phone layout. The operation does not move or trim the bodies, so the docs ask for a
> 0.4 mm gap before a print-in-place hinge (spec-pinned for all four kinds). Assumptions are `TODO/OWNER.md` Q167;
> the real-finger edge tap is E8.

## Goal

`core-095` said to file this if the manual path to hinge two bodies takes more than six actions. It takes eight, for
the PiPiece camera and screen: place the camera housing, place the screen housing, drag **Bolted clevis pivot** in, snap
it to the camera's edge, Union the clevis part with the camera, Union the tang part with the screen, Subtract `keepOutB`
from the camera, and Subtract `keepOutA` from the screen. The order matters too: each Union must take the hinge's part
first, or the whole hinge is retired (`ui-165`, "Union order").

**Done**: with exactly two bodies selected, a **Hinge between** operation (Operations toolbar, disabled unless exactly
two bodies are selected) asks which edge, places a hinge there with the axis along that edge, and does the two unions
and two subtracts as **one** undoable step. The hinge record stays editable afterwards (`ui-052`'s dependent repair).

## Design decisions (owner, 2026-12-02)

- **Edge pick: tap an edge in the 3D view.** Mouse and touch.
- **Default kind: bolted clevis pivot.** The panel switches among the four Library kinds. The first-selected body gets
  side A, and **Swap sides** exchanges them.
- **History: the records the manual path writes** (the hinge, two Subtracts, two Unions), appended in **one**
  transaction, so one Undo restores both bodies. No new kernel op.

The Goal's list puts the Unions before the Subtracts. `docs/hinges.md` Example 2 is current: **cut first, then join**
(a Subtract cannot pick two parts of one body).

## Affected files

- `src/core/hinge/edges.js` (new): the straight feature edges of a body's evaluated mesh (collinear segments merged,
  smooth tessellation edges left out), each with the in-face directions of the faces beside it.
- `src/core/hinge/between.js` (new): the hinge frame on a picked edge, and the records for the whole operation.
- `src/core/operationRecords.js`: reuse `booleanRecord`. No second way to write a boolean.
- `src/render/`: screen-space edge picking (mouse and touch tolerance), edge highlight, and a hinge preview.
- `src/components/viewport/OperationsToolbar.vue` plus a new panel component; the store or composable that arms the mode.

## Proposed fix

1. The axis lies along the picked edge, centred on it. Side A reaches into the first body and side B into the second.
   The frame comes from the edge's own faces, so a box edge gives a hinge square to the box, whichever body owns the edge
   and however the bodies are turned.
2. Records, in order: the hinge (the Library's own record for that kind, posed on the edge), Subtract `keepOutB` from
   body A, Subtract `keepOutA` from body B, Union A with side A's half, Union B with side B's half. A bolted kind's
   `boltBore` must end up cut through anything unioned over a lug, as Example 2 leaves it.
3. All appended in one transaction with the `ui` origin. A refusal (kernel or parameter) appends nothing.
4. All geometry and coordinate math is in `src/core/`; the component only lays out and calls it.

## Interaction model

- **Precondition**: exactly two bodies selected, neither a hinge. Otherwise the button is disabled.
- **Trigger**: **Hinge between**, an Operations toolbar button beside Union (operation, never in the creation list).
  It arms edge picking: a panel reads "Tap an edge of either shape", the two bodies' straight edges are drawn, and the
  edge under a mouse pointer is highlighted. A tap picks the nearest edge within tolerance. Orbit, pan and zoom still
  work while armed, and a drag is never read as a pick.
- **Panel**: **Kind** (default Bolted clevis pivot), **Swap sides**, **Hinge** (commit, disabled until an edge is
  picked) and **Cancel** (also Escape). At phone width it must not cover the bodies' middle of the view or scroll
  sideways.
- **Feedback**: a preview of the hinge on the picked edge; on commit both bodies are hinged, the result with side A is
  selected, History shows the new rows, and one Undo restores both bodies.

## Documentation

`docs/hinges.md`, a third example: the PiPiece in one step.

## Testing

- Unit: `edges.spec.js` (a box gives 12 edges; a cylinder gives no side-wall facet edges; a turned box; degenerate and
  zero-length triangles) and `between.spec.js` (frame on each kind of box edge, tolerance 1e-6 mm; Swap sides; edge
  owned by either body; two touching boxes fold to two closed bodies with all four hinge kinds; a refusal yields no
  records).
- `e2e/hinges.e2e.js`: select two boxes at `/`, run the operation by tapping an edge, confirm both are hinged and one
  Undo restores both; button disabled for one and three bodies; Cancel appends nothing. Phone (touch), tablet and laptop,
  all three engines.
- **Acceptance**: 4 (boolean gating), 6 (group vs sub-part selection). Re-run `core-095`'s PiPiece flow and `ui-165`'s
  union-order repro.

## Out of scope

An AI `operate` entry for this operation, and picking curved edges.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

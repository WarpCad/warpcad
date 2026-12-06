---
title: Set a body's or part's opacity from the Inspector's Color control
category: ui
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: []
status: done
---

> **What shipped (2026-12-06).** The Opacity slider (10 to 100 % in 5 % steps, `color-opacity`) and the **See-through** chip
> (30 %, then back to 100 %, `color-see-through`) sit under the swatch in the Color section (`ColorOpacity.vue`),
> for a body or a drilled-into part. They preview through `colorPreview` (now carrying alpha) and write one `style.recolor`
> record on release (`useColorCommands.setOpacity`). Four things differ from the spec:
>
> 1. **A whole body of several colours** (a Pi, a bolt, a group of coloured shapes) has no one colour to write beside the alpha,
>    so one record would have painted every piece the same. The record carries an optional `keepPartColors: true` instead:
>    each piece keeps its recipe colour at that opacity (`screenPaintOf`, `core/colorOverride.js`). Still one record, one Undo
>    step; Reset clears it; a later hue pick drops the flag and keeps the opacity. OWNER.md Q191.
> 2. **The Objects list has no row swatch**, so there was nothing to put a checkerboard under. A small swatch over a checkerboard
>    appears on a row (or part row) whose own opacity the user set below 100 %. OWNER.md Q190.
> 3. **A hidden part has the control switched off**, with a line saying why: a shown hidden part always draws at 35 %. Q192.
> 4. **Translucent sort order was wrong** (spec step 4): three.js sorts by bounding-sphere centre, so from below a Pi's 75 % board
>    drew over a 90 % case. `bodyMeshes.orderTranslucent` sets `renderOrder` by the distance to each mesh's nearest surface,
>    farthest first, when the camera or a material changes. Logged in `TROUBLESHOOTING.md`.
>
> Also: History reads `Color #6f8fb8 at 30 % on Union 1` (or `Opacity 30 % on …` for a keep-colours row), a part's own opacity is not
> overwritten by the whole body's, and the e2e build exposes `window.__e2eBodyMaterials` so a spec can read what a mesh is drawn with.
> The row's layout is asserted by geometry, not a per-project snapshot (Q189). Docs: `docs/checking-fit.md` (new, in the README
> index) and "Making a shape see-through" in `docs/selection-and-inspector.md`; 35 Inspector pictures were re-recorded because the row
> is in every one. Specs: `e2e/color-opacity.e2e.js`, `ColorOpacity.spec.js`, and cases in `useColorCommands`, `colorOverride`, `mesh`,
> `bodyMeshes`, `objectList`, `userPart`, `groupMerge` and `timelineLabel` specs.

## Goal

A person can make a case see-through, so the board inside shows through it, the way a JSCAD v1
project did with `color([r, g, b, 0.3])`. The owner asked for this while checking whether the
`picam-touch` project's Pi case hits the Pi 5's ethernet jack: "It seems that I can't set the alpha
channel on a part color."

Everything below the Inspector already supports opacity. `Body.colorOverrides` entries carry
`colorAlpha` in (0, 1] (`document.setColorOverride` validates it), `src/render/mesh.js` draws a
translucent material with `depthWrite = false` (around line 478), and recipe parts such as the Pi
board are already translucent. The missing piece is the control. The Color control is a native
`<input type="color">`, which has no alpha channel, and `useColorCommands.setColor` deliberately
keeps whatever alpha is already there. So a person can never set one.

Done when the Color control has an **Opacity** control that writes `colorAlpha` through the command
layer, for the whole body or for the drilled-into part, as one Undo step. It must preview live while
it is dragged, persist through save and reload, and show the part translucent in the viewport.

## Interaction model

- **Precondition** — exactly one body selected, or one part of a group drilled into (the same
  precondition the Color control already has, `TODO/ui-037`).
- **Trigger** — an **Opacity** slider (`data-testid="color-opacity"`) directly under the colour swatch
  in the Inspector's Color section, from 10 % to 100 % in 5 % steps, with a number readout beside it.
  Next to it is a **See-through** toggle chip (`data-testid="color-see-through"`) that sets 30 %, or
  goes back to 100 % if the opacity is already below 100 %. The chip covers the common case in one
  tap. Below 10 % a part is too faint to pick or find again, so the slider stops there.
- **Feedback** — the body or part turns translucent in the viewport while the slider is dragged
  (through `colorPreview`, extended to carry alpha). Releasing commits one `style.recolor` record. The
  readout shows the percentage. In the Objects list, the row's swatch draws over a checkerboard when
  its opacity is below 100 %. **Reset** clears colour and opacity together, as it does today.
- **Placement** — n/a (no geometry).
- **Selection response** — unchanged apart from the new control. The gizmo still attaches.
- **Selection count** — exactly 1, as for Color.
- **Small-screen behavior** — the slider fills the Inspector sheet's width at 390 px, with a thumb
  at least 44 px tall. The chip and readout share one row above it. No horizontal scroll.

Changing only opacity keeps the colour that is in force. If the part has no colour override yet, the
record takes the colour on screen (recipe colour, else theme colour) so that making it translucent
does not also recolour it. Changing only the hue keeps the opacity, as `setColor` already does.

## Documentation

- **Page** — `docs/selection-and-inspector.md`, "Colouring a shape" (new subsection "Making a shape
  see-through"), and the new page `docs/checking-fit.md` that `ui-175` and `ui-176` also extend.
  This task creates `docs/checking-fit.md` with its sidebar entry (`.claude/commands/docs.md`
  Step 4), holding only its first section, "See through a case".
- **Example** — place a Raspberry Pi 5 from the Library, then a Cube over it sized 95 × 67 × 25 mm.
  Select the cube, tap **See-through** under its colour in the Inspector: the cube turns 30 % opaque
  and the board, its USB and ethernet jacks show through it. Drag Opacity to 60 % for a stronger
  outline, then tap **Reset** to make it solid again.
- **Media** — a shot in a new `e2e/docs/checking-fit.docs.js`, `docs/screenshots/checking-fit-see-through.png`
  (a translucent cube over a Pi 5), embedded in both pages.

## Affected files

- `src/components/inspector/Inspector.vue` (Color section, around line 539) or a new
  `src/components/inspector/ColorOpacity.vue` if the section passes about 30 lines
- `src/composables/useColorCommands.js` (`setOpacity(bodyId, alpha, subPart)`; `preview` takes alpha)
- the `colorPreview` store and `src/render/bodyMeshes.js` paint pass (preview carries `colorAlpha`)
- `src/components/inspector/ObjectList.vue` (checkerboard swatch)
- `src/core/colorOverride.js` (only if a helper for "the colour on screen" is missing; the four-tier
  rule must not be restated in the component)

## Proposed fix

1. Extend `colorPreview` to `{ bodyId, color, colorAlpha?, subPart }`, and make the paint pass hand
   the alpha to `src/render/mesh.js`'s colour-keyed material cache, which already keys on alpha.
2. Add `setOpacity` to `useColorCommands`. If the alpha is the one already in force, it is not a
   mutation (the `own.color === color` rule `setColor` uses). Otherwise it writes `{ color, colorAlpha }`,
   taking `color` from `paintColorOf` when there is no own override, and drops `colorAlpha` at 1.
3. Mount the slider and chip. While dragging, call `preview`; on `change` (release), call `setOpacity`.
   A slider moved with the keyboard commits on each step, which is one Undo step per key press, the
   same as the hue picker.
4. Check translucency sort order with two translucent bodies overlapping, and with a translucent case
   around an opaque board that itself has translucent parts (the Pi's green board). If it draws in
   the wrong order, set `renderOrder` per body by camera distance once per camera change, not per
   frame, and log the cause in `TROUBLESHOOTING.md`.

## Effort

M

## Testing

- **Unit** — `useColorCommands.spec.js`: `setOpacity` writes one record with the colour on screen
  when there is no own override, keeps hue on a later `setColor`, drops `colorAlpha` at 1, refuses to
  write when nothing changed, and passes `subPart` through. Also test the alpha at 0.1, at 1, and an
  out-of-range value clamped by the slider before it reaches the store.
- **E2E** — extend `e2e/inspector-color-control.e2e.js`, or add `e2e/color-opacity.e2e.js`, navigating
  to `/`: place a cube, tap **See-through**, assert the readout shows 30 % and the mesh's material has
  `transparent` and `opacity ≈ 0.3` (through the existing test hooks). Then undo (opaque again), redo,
  save, reload, and assert it is still 30 %. Then drill into a Pi 5's `ethernet` part and set it to
  50 % alone. Pixel check: a red opaque box behind a translucent white cube changes the colour of the
  pixel at its centre (the `testing-015` translucency pattern).
- **Viewports** — phone, tablet and laptop, with a snapshot at each (the control is new layout).
- **Engines** — Chromium, Firefox and WebKit: translucent WebGL blending and sort order differ by
  engine (`testing-015`).
- **Acceptance** — re-drive 13 (Recolor a placed body), 6 (Group vs. sub-part selection) and 10
  (Save, reload, and confirm nothing changed).
- **Closed findings re-run** — `ui-098` (a colour preview on the selected cutter shows on the other
  one), `ui-099` (a hidden-by-default part loses its colour) and `core-077` (a plain group loses its
  user colour). Each original reproduction is repeated with an opacity below 100 %.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

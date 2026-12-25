---
title: The Inspector's note on a combined shape names shapes that can't be selected
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by step2warpcad's wcad-002)
depends: []
status: done
---

**Shipped 2026-12-25.** The repro was driven first: **Edit** on the used sketch already opened the editor, a new
height landed and the hole was cut again. Its **Position** could not be changed without rolling back (the editor takes a
rectangle's, circle's or polygon's centre in X and Y only, and nothing sets Z), which `ai-086` had caused, so the
sketch's History row gained a **Position** button beside **Edit** that opens the old three boxes. The note now sends the
reader to History and **Edit**. Also fixed in the same sentence: "a Intersect", and a Mirror printing its raw id
(`transform.mirror`). The movies under `docs/media/` were not re-recorded: those that end on a combined shape still show
the old note in small text.

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ui: History's Edit on a sketch step offers only its position, not its height or outline"):

> Found by step2warpcad's `wcad-002`, WarpCad 1.36.0, Chromium at 1440 x 900. Once a sketch is used by a Subtract, its History row is the obvious place to change it, as it is for a cube or
> cylinder, but **Edit** shows three Position fields and nothing else. Repro: drag **Sketch** in, draw a rectangle, **Done**; drag **Cylinder** onto it; select the sketch, then the cylinder too, and
> press **Subtract**; open **History**, select `Sketch 1 — placed`, press **Edit**. What does work: **Roll back to here**, select the sketch, change Height or press **Edit sketch**, **Done**, **Roll forward**
> (the holes are cut again), but nothing on screen says so. The Inspector's note on the result, "Select one of the shapes it was built from to change its size", can't be followed either: those shapes are not in the
> object list. Fix idea: offer the extrusion's numbers and an **Edit sketch** button in the row's form, or a line there that names the way round.

**Partly fixed since.** The request was seen on 1.36.0. `c6fa61b5` (`ai-086`, 2026-12-25, not in a release yet) made
**Edit** on a sketch step open the sketch editor, where the outline and the extrusion's height are, and
`docs/timeline.md` says so. That was read in the code and its unit spec (`TimelineRowSketch.spec.js`, a Lighten pocket),
not driven with this repro. What is left:

1. The Inspector's note on the result still says "Select one of the shapes it was built from to change its size", and those
   shapes are not in the object list.
2. The three Position fields the form had for a sketch step are no longer reachable from **Edit**, because the editor opens
   instead. Whether a used sketch can still be moved without rolling back was not checked.

## Affected files

- `src/components/inspector/ParamFields.vue` (the last `inspector-params-note` branch) and its spec
- `src/components/timeline/TimelineRow.vue` (`startEdit`), only if Position has to come back

## Proposed fix

Drive the repro first, on current `main`. Then:

- Make the note name the way that works: the shapes are in **History**, where **Edit** on a shape's row changes it. The
  `group.merge` branch just above already words it that way. A button that opens History at that row is an option, not
  required.
- If a used sketch's position can't be changed, add a way (a Position line in the row beside **Edit**, for example). If that
  turns out larger than this task, file it on its own.

## Interaction model

- **Precondition:** one shape made by a Union, Subtract or Intersect is selected. **Trigger:** none new; the note is text.
- **Feedback:** the note says where the shapes are and which button changes them.
- **Placement:** n/a. **Selection response:** the Inspector as today, with the new note. **Selection count:** exactly 1.
- **Small-screen behavior:** same text; it wraps in the Inspector sheet at 390 px.

## Documentation

- **Page:** `docs/timeline.md` ("Changing a step"), and `docs/booleans.md` if it repeats the old advice.
- **Example:** "Cut a cylinder out of a sketched plate with **Subtract**. Open **History**, tap `Sketch 1 — placed`, press **Edit**,
  change Height to `8`, press **Done**. The hole is cut again." **Media:** none needed.

## Effort

S

## Testing

- **Unit:** the `ParamFields` spec: the note for a boolean names History; the `group.merge` and recipe notes are unchanged.
- **E2E spec:** `e2e/timeline-panel.e2e.js`, navigating to `/`: the repro with a hand-drawn sketch: **Edit** opens the editor,
  a new height lands and the hole is still there.
- **Viewports and engines:** three viewports with a snapshot of the note; all three engines (kernel results).
- **Acceptance scenarios this could break:** 9, 12.
- **Closed findings re-run:** `ai-086` (**Edit** on its *Pockets* sketch), `ui-102` (a cube's History form).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

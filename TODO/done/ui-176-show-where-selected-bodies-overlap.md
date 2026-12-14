---
title: Show where the selected bodies overlap, in red, and name the parts that hit
category: ui
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-113, ui-177]
status: done
---

> **Shipped 2026-12-14.** As proposed, with these differences. The check stays open while the
> selection narrows to one of the checked bodies, so it can be picked alone and moved; selecting
> anything else, or nothing, closes it (read literally, "selection changes" would have made the
> live update unreachable, since a numeric edit and the gizmo need a single selection). In the
> icons-only toolbar (phone, tablet pane) **⧉** shares **Mirror**'s slot, which keeps the phone
> toolbar at three rows. The worked example cuts the jack with a 4 × 14 × 12 mm cube, not a
> 95 × 67 × 25 mm one (a solid that size over the board lists every part). The movie is a GIF like
> the others, not a `.webm`. `core/kernel/overlap.js` also gained `closestParts`, so "closest gap"
> can name the part. A tapped row is framed from further back on a narrow view, so the list does not
> cover it.

## Goal

A person selects the case and the board and taps **Overlap**. Every place they hit is drawn in red,
on top of the model, and listed by part: "Pi case × Pi › ethernet: 101 mm³, 21.4 × 3.0 × 13.8 mm".
As the case is moved, the red updates, so it can be nudged until the red is gone. This is the tool
the owner asked for "to look at issues like the case hitting the ethernet port when placing it on
the pi". See-through (`ui-174`) and Section (`ui-175`) show the parts. This one says where they
collide.

**What this does not catch.** It checks the bodies where they are now. The owner's actual problem
(follow-up, 2026-12-05) is a case that has to be rotated onto the Pi, where the screw mount hits the
ethernet jack on the way in, not once seated. That is the Tilt test (`ui-177`), which runs
first. This task is the check for bodies where they stand, the right one for a part that simply drops
into place, and it reuses the red overlay and the `overlap` scene colour `ui-177` creates.

Done when the control is in the operations toolbar, gated on selection count. The overlap solids draw
in a warning colour that shows through other geometry, with a result list naming body, part, volume
and size. Results recompute after each committed change to the operands, and the overlay clears when
the selection changes or the person closes it.

## Interaction model

- **Precondition** — two or more bodies selected (up to 8, `core-113`'s cap). A group counts as one
  body. Its parts are reported separately but are not separate operands.
- **Trigger** — an **Overlap** button (`data-testid="op-overlap"`) in the operations toolbar
  (`OperationsToolbar.vue`), beside **Align**. It does not change geometry, but it is a multi-operand
  tool gated on selection, which is what that toolbar's enablement rule is for. It is disabled below
  2 selected, with the hint "select 2 or more solids", and disabled above 8 with "select at most 8".
  The label is **Overlap** rather than "Fit", because **Fit** is already `modify.fit`.
- **Feedback** — after the worker answers (a spinner on the button while it works):
  - each overlap solid draws in the `overlap` scene colour (`ui-177` adds it, from the `--danger`
    token) as an x-ray overlay (depth test off, a
    lighter fill and a solid outline), so it shows through a case wall without needing See-through;
  - a result popover (`data-testid="overlap-results"`) lists each overlap as body × body › part,
    volume and size. Tapping a row frames the camera on that overlap and flashes it;
  - with no overlaps, the popover says "No overlaps", followed by the closest gap: "closest gap
    0.4 mm, Pi case to Pi › usb".
  - an **Include clearance zones** checkbox (`overlap-include-hidden`) re-runs with hidden parts and
    labels those rows "plug clearance", such as `clearance-ethernet`.
- **Live update** — while the popover is open, a committed change to any operand (a gizmo release, a
  numeric edit, Undo) re-runs the check, and the superseded run is cancelled. Nothing runs during a
  drag, so the 16 ms frame budget is untouched. The previous red stays until the new answer arrives,
  dimmed, so it does not flicker.
- **Dismissal** — closing the popover, **Esc**, or changing the selection away from the operands
  removes the overlay. Nothing is written to the document and nothing enters Undo.
- **Placement** — n/a (no geometry is created).
- **Selection response** — the Inspector is unchanged. The gizmo stays on a single selected body if
  it would otherwise show (a multi-selection shows none, as today).
- **Selection count** — 2 to 8, as above. The button's enabled state follows the count live.
- **Small-screen behavior** — at 390 px the button lives where the toolbar's overflow puts it
  (`OperationsGroupPopover.vue`), and the results open as a bottom sheet with 44 px rows. On tablet
  and laptop they open as a popover under the toolbar.

## Documentation

- **Page** — `docs/checking-fit.md`, new section "Find where parts hit" (saying it checks the bodies
  where they stand, and pointing to "Check a part that tilts into place" from `ui-177` for parts
  that rock into place), and a row in the operations
  table in `docs/booleans.md` (or wherever the toolbar's tools are listed) pointing to it.
- **Example** — place a Raspberry Pi 5 and a 95 × 67 × 25 mm cube over it, with the cube's wall
  passing through the ethernet jack. Select the cube, then tick the Pi's row in the Objects list so
  both are selected. Tap **Overlap**: the part of the jack inside the wall turns red, and the list
  reads "Cube × Raspberry Pi › ethernet" with its volume. Tick **Include clearance zones** to see
  where a plug would hit. Close the list, move the cube 3 mm along X with the gizmo, and tap
  **Overlap** again until it says "No overlaps".
- **Media** — `docs/screenshots/checking-fit-overlap.png` (red overlap and the result list) and
  `docs/media/checking-fit-overlap.webm` (moving the case until the red clears), from
  `e2e/docs/checking-fit.docs.js`. Scoped `moviesDir`, not `docs:gifs`.

## Affected files

- `src/components/viewport/OperationsToolbar.vue` (button and gating)
- `src/components/viewport/OverlapResults.vue` (new: popover and bottom sheet)
- `src/stores/overlapCheck.js` (new: UI state, operands, request id; results kept non-reactive)
- `src/render/overlapOverlay.js` (created by `ui-177`; reused here for the result meshes)
- `src/composables/useCameraFrame.js` or the existing frame-to-bounds helper (tap a row to frame it)

## Proposed fix

1. The store calls `core-113`'s worker request with the selected ids and `includeHidden`. It watches
   the document version while open, and cancels and re-requests on change.
2. `ui-177`'s `overlapOverlay.js` builds a mesh per overlap from the returned typed arrays with its
   shared materials, disposed on clear, with no per-frame work.
3. Results that arrive for a selection that has since changed are dropped by request id.
4. The section cut (`ui-175`) and See-through (`ui-174`) apply to the bodies as usual. The overlap
   overlay ignores the section plane, so an overlap behind the cut still shows. The docs say so.

## Effort

M

## Testing

- **E2E** — `e2e/overlap.e2e.js`, navigating to `/`: with 0 and 1 selected, the button is disabled
  with its hint; with 2 it is enabled. Place two cubes overlapping by 5 mm, select both, tap
  **Overlap**: the list shows one row of 500 mm³ (to 1 mm³), and the overlay mesh exists and its pixel
  at the overlap centre is the danger colour through the front cube. Move one cube with the numeric
  field until they are apart: the list shows "No overlaps" and the gap. Undo: the overlap comes back.
  Pi 5 and a box over its jack: a row names `ethernet`, and with **Include clearance zones** a row
  names `clearance-ethernet`. Changing the selection clears the overlay. Tapping a row moves the
  camera (target changes).
- **Viewports** — phone, tablet and laptop, with a snapshot at each (overflow placement and bottom
  sheet at phone).
- **Engines** — Chromium, Firefox and WebKit (WebGL overlay with depth test off, worker results).
- **Acceptance** — re-drive 4 (Boolean gating: the toolbar's enablement rules still hold with one
  more tool), 6 (Group vs. sub-part selection) and 3 (Snap-placement of a kit assembly).
- **Closed findings re-run** — `ui-041` (select an unpickable body: the overlay must not take
  clicks) and `ui-168` (box select nudges the camera: selecting two bodies to check must not move the
  view).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Show collisions in red while a body is moved or turned
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-113, ui-177]
status: done
---

> **What shipped.** As proposed, with these differences.
>
> - **Placement is included.** Dragging a shape out of the Library tints what it is over, and the drop draws the exact
>   overlap: the check runs in the worker, and placement frames measured the same with it on or off.
> - **The quick check is its own worker job** (`collision`), not `core-113`'s `overlaps` job: the worker keeps each body's
>   geometry, so a drag sends only a pose. It uses `core-113`'s part and noise rules (`hitsBetween`) and measures no gaps.
> - **One check is out at a time.** The next is asked when it answers, for the latest pose.
> - **The chip names the real parts** (`usb1`, not `usb`), and lists two before counting the rest.
> - **With another check open:** nothing is drawn here during a Tilt test; while Overlap is open, the solids it already
>   draws are not drawn twice.
> - **Also fixed:** a finger's drag on a gizmo arm was cancelled by the browser after a few moves and committed
>   part-way (`Gizmo.vue` had no `touch-action`). `TROUBLESHOOTING.md`, 2026-12-13.

## Goal

Whenever a body is dragged or turned with the gizmo, or given a new position in the Inspector,
whatever it runs into turns red. A person tests a fit the way they would move parts anyway, and Undo
puts the part back. This was the second of the simpler ideas the owner was offered in place of a path
tool (2026-12-05). It suits parts that drop or slide into place. The Tilt test (`ui-177`) covers
parts that rock in about an edge, which the gizmo cannot do because it turns a body about its centre.

Done when, with **Show collisions** on, a gizmo drag tints each body or part the moving body touches.
Release, or a typed position, shows the exact overlap in red until the next selection change. Turning
the setting off removes all of it.

## Interaction model

- **Precondition** — one or more bodies being moved or turned (gizmo drag, nudge, or numeric field).
- **Trigger** — automatic while **Show collisions** is on. The setting is a switch
  (`data-testid="show-collisions"`) in the navigation pad's ⚙ menu, on by default, and remembered like
  the pad's other settings.
- **Feedback** — during a drag, each touched body or part is tinted red whole (a quick check:
  bounding boxes first, then a throttled worker request for the latest pose only, superseded requests
  cancelled; never on the render path). On release, the exact overlap is drawn in red with the
  `ui-177` overlay, and a small chip near the gizmo reads "Hits Pi › ethernet". It clears on the next
  selection change or when the setting is turned off.
- **Placement** — n/a. Also applies during primitive placement (the preview following the pointer)
  only if it stays inside the frame budget there; otherwise placement is left out and the docs say so.
- **Selection response** — unchanged.
- **Selection count** — whatever is being moved. The moving set is checked against every other
  visible body, with `core-113`'s 8-body cap applied by nearness.
- **Small-screen behavior** — same as desktop. The chip sits above the gizmo and never covers the
  navigation pad, and the ⚙ menu row is 44 px.

## Documentation

- **Page** — `docs/checking-fit.md`, section "See collisions while you move a part", and a line in
  `docs/viewport-navigation.md` about the ⚙ switch.
- **Example** — place a Raspberry Pi 5 and a cube beside it. Drag the cube over the Pi with the
  gizmo's Z-down arrow: as it reaches the USB jacks they turn red, and on release the chip reads "Hits
  Raspberry Pi › usb". Press Undo and the cube jumps back, with the red gone. To turn this off, open
  the ⚙ menu on the navigation pad and switch off **Show collisions**.
- **Media** — `docs/screenshots/checking-fit-collisions.png`, from `e2e/docs/checking-fit.docs.js`.

## Affected files

- `src/stores/collisionWatch.js` (new: setting, request ids)
- the gizmo drag and numeric transform paths (send the pose to the watcher; no geometry rebuild
  mid-drag)
- `src/render/overlapOverlay.js` (from `ui-177`: whole-part tint and exact meshes)
- the navigation pad's ⚙ menu component

## Proposed fix

1. During a drag, the pose is already a matrix on the main thread. The watcher sends it to the worker
   with `core-113`'s `poses` at most every 100 ms, latest only.
2. The quick check during a drag returns names only. The exact check after release returns geometry.
3. Measure the drag frame time with the watcher on, using a 9-body project, before and after. If the
   16 ms frame is missed, lower the request rate rather than drop the feature, and record the numbers.

## Effort

M

## Testing

- **E2E** — `e2e/show-collisions.e2e.js`, navigating to `/`: drag a cube into a Pi 5 with the gizmo
  (pointer and touch): during the drag the Pi's tint is red (test hook); on release the chip names the
  part and the overlay pixel is the overlap colour; Undo clears it; a typed position into the Pi shows
  the same; switch **Show collisions** off and repeat: nothing red; reload: the setting is remembered.
- **Viewports** — phone, tablet and laptop, with a snapshot at each (chip placement).
- **Engines** — Chromium, Firefox and WebKit (gizmo drag math, WebGL overlay, touch).
- **Perf** — `.claude/prompts/perf-benchmark.md`: gizmo drag frame time with the watcher on and off,
  in a 9-body project. Target within the 16 ms frame, with no per-frame allocation.
- **Acceptance** — re-drive 1 (Two independent primitives), 3 (Snap-placement of a kit assembly) and
  7 (Touch-only viewport navigation).
- **Closed findings re-run** — `ui-168` (box select nudges the camera) and `ui-041`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

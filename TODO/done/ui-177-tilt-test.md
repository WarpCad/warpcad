---
title: Tilt test: tap the edge a part rocks on, drag one slider, see what it hits
category: ui
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-114]
status: done
---

> **What shipped (2026-12-13).** The Tilt test as described, with these differences. (1) The marks under
> the slider are one bar per stretch of angles where anything is hit, not one per part: with ±45° the side
> that pushes a case down into a board hits a dozen parts. (2) The edge is run so a positive angle lifts the
> part. (3) Where the toolbar shows icons only (phone, a narrow pane), Tilt test and Hinge between share one
> slot (Tilt test with one body selected), because a sixteenth button made a fourth phone row that ran under
> the navigation chrome. (4) The Inspector sheet folds as the test starts, as for Hinge between. (5) Of a thin
> wall's two parallel edges, a tap takes the outside one. (6) The edges are drawn 3 px wide. (7) The movie
> is `docs/media/checking-fit-tilt-test.gif`, like every other docs movie, not a `.webm`. (8) `sweepTilt`
> sends the worker about 60 ms of samples at a time, so a check is never queued behind a long batch. The
> "14°" in Documentation and Testing was written before the fixture: its `ethernet` hit ends at 13.18°
> (`core-114`'s own figure, unchanged by `core-111`), so the specs and the docs use 10°.

## Goal

A simple way to see the owner's problem: "when the pi case is installed over the pi, you have to
rotate it in (the case extends below the board) and the mount for the screw on the case hits the
Ethernet jack." The owner turned down a steps-and-paths tool as too complex ("I'd like something
easier to use") and chose this one.

The person selects the case, taps **Tilt test**, taps the edge the case rocks on, and drags one
slider. A see-through copy of the case swings on that edge, and whatever it hits turns red, with
the part's name. It is the same move they make with the real case on the bench. Nothing in the
project changes.

Done when the Tilt test is in the operations toolbar, gated on exactly one selected body. It has
edge picking, a Tilt slider with live red feedback and an exact check on release, tick marks for
the hit ranges, a list naming the parts hit, and a clean exit that leaves the document and Undo
untouched.

## Interaction model

- **Precondition** — exactly one body selected (the part that tilts), and at least one other visible
  body. Everything else visible is what it is checked against: no second selection needed.
- **Trigger** — a **Tilt test** button (`data-testid="op-tilt-test"`) in the operations toolbar
  (`OperationsToolbar.vue`), with the other exactly-1 tools. Disabled with 0 or 2+ selected (hint:
  "select the one part that tilts"), or when nothing else is visible.
- **Step 1, pick the edge** — the toolbar shows a banner, "Tap the edge it rocks on". The selected
  body's straight edges (`src/core/hinge/edges.js`, the same edges **Hinge between** offers) are drawn
  as tappable lines with a 44 px hit band. **Cancel** or **Esc** leaves.
- **Step 2, tilt** — once an edge is tapped, a small panel (`data-testid="tilt-panel"`) opens:
  - **Tilt** slider (`tilt-slider`) from −45° to +45°, starting at 0°, with an editable degree readout
    (`tilt-degrees`). Dragging either way tilts either way, so there is no direction setting.
  - **Tick marks** on the slider where something is hit, shaded red between start and end. They
    appear a moment after the edge is picked (`core-114`'s sweep, run in the background).
  - **Include plug clearance** checkbox (`tilt-include-clearance`): also checks hidden clearance
    parts such as the Pi's `clearance-ethernet`.
  - **Change edge** (`tilt-change-edge`) goes back to step 1. **Done** (`tilt-done`) or **Esc** ends it.
- **Feedback**
  - The real body is hidden and a see-through copy (the `ui-174` translucent material) stands in its
    place, swinging about the edge as the slider moves. The edge is drawn as a solid line with a
    curved arrow showing the positive direction.
  - **While dragging**, each part the copy touches is tinted red whole (`core-114`'s quick check,
    throttled to the latest request, superseded requests cancelled). **On release**, or after typing
    an angle, the exact overlap is drawn in red through the model and the list updates.
  - The list (`tilt-hits`) reads "At 14°: Pi › ethernet (42 mm³)". With nothing hit it reads "Clear
    at 14°", and with no tick marks at all, "Clear from −45° to 45°". Tapping a tick-mark range jumps
    the slider to the middle of that hit.
  - Leaving restores the real body exactly as it was. No record is written, so Undo and Redo are
    unaffected.
- **Placement** — n/a (no geometry is created; the copy is not a body).
- **Selection response** — the selection is locked to the tilting body while the test is open. The
  Inspector shows it as usual. Taps in the viewport pick edges in step 1 and do nothing in step 2.
- **Selection count** — exactly 1.
- **Small-screen behavior** — at 390 px the panel is a short bottom sheet holding the slider, readout
  and list (folded to one line). The slider thumb is 44 px. The banner sits under the header without
  covering the view cube. Tablet and laptop show the panel under the toolbar.

## Documentation

- **Page** — `docs/checking-fit.md`, new section "Check a part that tilts into place", the section
  this page now centres on.
- **Example** — rebuilt from the Library so anyone can follow it. Place a Raspberry Pi 5, then a case
  over it whose walls reach below the board, with a screw post near the ethernet jack. Select the
  case and tap **Tilt test**. Tap the case's bottom edge at the end away from the jacks. Drag **Tilt**
  slowly towards 25°: around 14° the ethernet jack turns red, and on release the list reads "At 14°:
  Raspberry Pi › ethernet". The red marks on the slider show the whole range where it hits. Tap
  **Done**, move the screw post 2 mm, and run the Tilt test again until the slider has no red marks.
- **Media** — `docs/screenshots/checking-fit-tilt-test.png` (the copy tilted, the jack in red, the list
  and tick marks) and `docs/media/checking-fit-tilt-test.webm` (picking the edge and dragging the
  slider), from `e2e/docs/checking-fit.docs.js`, with a scoped `moviesDir`, not `docs:gifs`.

## Affected files

- `src/components/viewport/OperationsToolbar.vue` (button and gating)
- `src/components/viewport/TiltTestPanel.vue` (new: banner, slider, ticks, list)
- `src/stores/tiltTest.js` (new: UI state, preparation and request ids; results non-reactive)
- `src/render/tiltGhost.js` (new: the copy, posed from one reused matrix per slider event, with no
  allocation)
- `src/render/overlapOverlay.js` (new here: draws overlap meshes and whole-part red tints with shared
  materials, disposed on exit; `ui-176` reuses it), and an `overlap` colour in `sceneThemeOf`, taken
  from the `--danger` token so every style keeps it legible
- the edge-picking overlay **Hinge between** uses (reuse it, or extract it so both share one)

## Proposed fix

1. Picking an edge calls `core-114`'s `prepareTilt` (the clip), then starts `sweepTilt` in the
   background for the ticks. Slider moves call `tiltPose` on the main thread for the copy, and a quick
   `checkTiltAngle` in the worker for the tint. Release calls the exact check.
2. A late result is dropped by request id. Leaving the test cancels everything in flight and
   releases the preparation in the worker.
3. A document change while the test is open (an agent edit, say) ends the test with a toast, "The
   model changed; start the Tilt test again", rather than checking stale geometry.

## Effort

M

## Testing

- **E2E** — `e2e/tilt-test.e2e.js`, navigating to `/`, with the `core-114` fixture (a Pi 5 and a case
  with a screw post near the ethernet jack, loaded as a project fixture):
  - 0 or 2 selected: the button is disabled with its hint; 1 selected: enabled;
  - tap the case's far bottom edge (its screen position from the test hook); the panel opens at 0°
    with "Clear at 0°", which is the seated case and the owner's point that a seated check misses it;
  - tick marks appear, and their range matches `core-114`'s unit-test angles within 0.1°;
  - type 14°: the list names `ethernet`, and the pixel at the overlap shows the overlap colour through
    the copy; drag the slider back to 0°: the red clears;
  - **Include plug clearance**: a `clearance-ethernet` row appears;
  - **Done**: the real case is back with an identical transform, no record was added (document
    version unchanged), and Undo undoes whatever came before the test;
  - **Esc** in step 1 and step 2 both leave cleanly; an edit while the test is open ends it with the toast.
- **Touch** — the edge tap and slider drag use touch events only.
- **Viewports** — phone, tablet and laptop, with a snapshot at each (bottom sheet at phone).
- **Engines** — Chromium, Firefox and WebKit (WebGL copy and overlay, worker results, touch).
- **Perf** — dragging the slider on the fixture stays inside the 16 ms frame with no allocation per
  slider event (`.claude/prompts/perf-benchmark.md`). Red appears within 100 ms of the thumb stopping.
- **Acceptance** — re-drive 4 (Boolean gating: toolbar enablement with one more exactly-1 tool), 6
  (Group vs. sub-part selection), 7 (Touch-only viewport navigation) and 3 (Snap-placement of a kit
  assembly).
- **Closed findings re-run** — `core-098` (edge picking on T-junction meshes) and `ui-041` (select an
  unpickable body: the copy and overlay must not take clicks).
- **The owner's own project** — with the `run` skill, open `~/src/jscad/picam-touch/picam-touch.warpcad`
  locally (never copied into the repository), run the Tilt test on the Pi case about the edge the owner
  rocks it on, and confirm the screw mount's hit on `ethernet` shows. Then hand it to the owner for a
  five-minute free-form try (OWNER.md).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

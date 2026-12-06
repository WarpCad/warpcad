---
title: Add a Section control to the viewport chrome, with a draggable plane
category: ui
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [render-010]
status: open
---

## Goal

A person turns on a section cut from the viewport, chooses the axis, and drags the plane through the
model to see whether a case clears the board inside it. The case in question is the `picam-touch` Pi
case meeting the Pi 5's ethernet jack. `render-010` does the clipping; this task is the control.

Done when a **Section** button in the viewport's navigation chrome turns the cut on and off. Its
panel picks X, Y or Z, flips the side kept, moves the plane by slider, number field or a handle
dragged in the 3D view, and can limit the cut to the selected bodies. The state lasts the session,
not the document.

## Interaction model

- **Precondition** — at least one body in the scene. With no bodies the button is disabled, and its
  tooltip says why.
- **Trigger** — a **Section** button (`data-testid="section-toggle"`) beside **Home** and **Views**
  under the view cube. This is navigation chrome, not the operations toolbar, because it changes the
  view and not geometry. Turning it on opens a small panel (`data-testid="section-panel"`) under the
  cube:
  - axis segmented control **X / Y / Z** (`section-axis-x|y|z`), default **Z**, so the cut looks down
    into a case from above. Each segment carries the axis colour the view cube uses (`ui-162`).
  - **Flip** (`section-flip`) keeps the other side.
  - **Offset** slider and unit-aware number field (`section-offset`, `section-offset-mm`), ranged to
    the scene's bounding box along the axis, plus or minus 1 mm, starting at its centre.
  - **Only selected** checkbox (`section-selected-only`): cut only the selected bodies, so the case
    is sliced and the board stays whole.
  - **Off** closes the panel and removes the cut. **Esc** does the same with a keyboard.
- **Feedback** — the model is cut in the viewport and the cut faces are filled in the section colour.
  A translucent plane outline with a round handle is drawn where the plane meets the scene's bounding
  box. This reuses `src/render/cutPlane.js`'s annotation and the handle from
  `CutPlaneOverlay.vue` (the Split sheet's plane), so the drag math (`cutPlaneDragDeltaMm`) is shared.
  The **Section** button shows a pressed state while a cut is on, and a chip at the top of the
  viewport reads "Section Z = 12.5 mm" so a cut view is never mistaken for missing geometry.
- **Placement** — n/a (no geometry).
- **Selection response** — selection and the Inspector work as usual. A click on a cut-away region
  goes through to what is behind it (`render-010`). With **Only selected** on, changing the selection
  changes what is cut.
- **Selection count** — none required, except that **Only selected** with nothing selected cuts
  nothing, and the chip says "Section: nothing selected".
- **Small-screen behavior** — at 390 px the panel opens as a bottom sheet above the navigation pad
  rather than under the cube. Its controls are 44 px tall and the handle is a 44 px target. The sheet
  can be folded to just the slider so the model stays visible. At tablet and laptop widths it sits
  under the view cube.

## Documentation

- **Page** — `docs/checking-fit.md`, new section "Cut the model open" (the page `ui-174` creates), and
  a short pointer from `docs/viewport-navigation.md`.
- **Example** — with a Pi 5 and a case placed over it: tap **Section** under the view cube, choose
  **Z**, and drag the round handle down until the plane passes through the ethernet jack (about 10 mm
  above the board's underside). Tick **Only selected** with the case selected, so the board stays
  whole. Orbit to look at the cut: where the case wall crosses the jack's orange body, the two
  overlap. Tap **Off** to put the model back.
- **Media** — `docs/screenshots/checking-fit-section.png` (a Z cut through a case over a Pi 5) and a
  short movie `docs/media/checking-fit-section.webm` of the handle being dragged, both from
  `e2e/docs/checking-fit.docs.js`. Encode the movie through a scoped `moviesDir`, not `docs:gifs`.

## Affected files

- `src/components/viewport/SectionControl.vue` (new: button and panel)
- `src/components/viewport/SectionOverlay.vue` (new, or a mode of `CutPlaneOverlay.vue` if the
  overlay generalises cleanly; do not fork the drag math)
- `src/stores/sectionView.js` (new Pinia store: UI-only view state, never document state)
- `src/components/viewport/Viewport.vue` (mount, re-project the annotation each frame as for Split)
- `src/render/cutPlane.js` (only if the annotation needs a scene-bounds variant)

## Proposed fix

1. A `sectionView` store holds `{ on, axis, offsetMm, flipped, selectedOnly }` and calls the scene's
   `setSection` from `render-010` on change.
2. The panel and overlay share the plane annotation with the Split sheet's code path. Split and
   Section cannot both be on: opening Split turns Section off, and the chip says so.
3. The offset range comes from the evaluated scene bounds, recomputed when the document version
   changes. A cut that the document moves out of range is clamped and the chip shows the clamp.
4. Shortcut: **Shift+S** toggles the section on laptop. Check it against existing shortcuts first,
   and list it in the shortcut help.

## Effort

M

## Testing

- **E2E** — `e2e/section-view.e2e.js` (extending `render-010`'s spec), navigating to `/`: place a Pi 5
  and a cube over it; tap **Section**, choose **Z**, type an offset, and assert by pixel that the top
  is cut and filled. Drag the handle and assert the offset field follows (and the reverse). Tick
  **Only selected** with the cube selected and assert the board's pixels are whole. Assert **Flip**,
  **Off** and **Esc** behave as described. Assert a click in the cut-away region selects the board, not
  the cube. Assert opening Split turns Section off.
- **Touch** — drag the handle with touch events only, no keyboard: CLAUDE.md requires navigation
  chrome to work by touch.
- **Viewports** — phone, tablet and laptop, with a snapshot at each (bottom sheet at phone).
- **Engines** — Chromium, Firefox and WebKit (WebGL clipping, canvas overlay, touch).
- **Acceptance** — re-drive 7 (Touch-only viewport navigation), 3 (Snap-placement of a kit assembly:
  cut through a Pi and its parts) and 6 (Group vs. sub-part selection).
- **Closed findings re-run** — `ui-067` and `ui-137` (the Split sheet's handle and face map), because
  this task shares their overlay; `testing-008` (the Split sheet flaking under load) is re-run once.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

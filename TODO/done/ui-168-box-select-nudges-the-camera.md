---
title: A box-select drag turns the camera a little before the box appears
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by docs-043
depends: []
status: done
---

> **What shipped.** As proposed. The camera stays still until the drag is decided, then the deciding move applies the
> travel from the press point. Shift+left now pans for the whole drag; its first pixels used to orbit. The sketch camera
> was already held by `applyDrag`'s own guard, so that case did not reproduce. Also re-recorded: `select-marquee.gif`
> (light and dark), which showed the view turning from -45/35 to -46/36.

## Problem

In `src/render/pointerGestures.js`, `onPointerMove` keeps `gestureKind` empty until the press has travelled
`CLICK_SLOP_PX`, and an empty kind falls through to `applyDrag`. In Select mode (and with Ctrl or Cmd held on a mouse)
the first few pixels of a box-select therefore orbit the camera. Measured by `docs-043` at the tablet viewport: azimuth
−45.00° to −46.32° and elevation 35.26° to 35.07° across one finger box-select. The same fall-through is reachable by
any sub-slop wobble, including a click and a press in sketch mode, where the camera should stay locked.

## Affected files

`src/render/pointerGestures.js`, `src/render/pointerGestures.spec.js`, `e2e/docs/mobile.docs.js` (restore the finger
wobble), `docs/screenshots/operations-toolbar-*.png`.

## Proposed fix

Apply no camera motion while the gesture is undecided. When it resolves to orbit or pan, apply the travel from the press
point so the drag does not feel as if it starts late.

## Effort

S.

## Interaction model

- **Precondition**: Select mode on, or Ctrl/Cmd held with a mouse; the press starts on empty canvas.
- **Trigger**: drag on the 3D view.
- **Feedback**: the selection box follows the finger and the view does not move.

## Documentation

`docs/selection-and-inspector.md`, box selection: tap **Select**, drag a box around two shapes; both highlight and the
view stays where it was.

## Testing

Unit: moves under the slop leave the orbit unchanged in every mode; an orbit drag ends where it did before. E2E on `/`:
after a box-select, `data-camera-azimuth` and `data-camera-elevation` are unchanged, on all three engines and viewports.
**Acceptance**: re-drive the scenarios that navigate by touch. **Regression surface**: `ui-024` (marquee), `sketch-005`
(locked sketch camera).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A tall Analyse panel covers the navigation pad at laptop width
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found driving ui-215)
depends: []
status: done
---

**What shipped 2026-12-25.** From tablet width up the panel's `max-height` leaves the navigation controls free,
measured by `src/composables/useNavigationReach.js` (the pad, its one-icon form, the gear's list and the Section panel).
It keeps 240 px in a window too short for both, where it still covers some buttons (OWNER.md Q316). Three docs
pictures of the panel were regenerated, scrolled to the panel's foot.

## Problem

At 1440 x 900 the Analyse panel hangs under the Operations toolbar and may reach the window's foot. With a tall form
(**Lighten**, or **Wing loads** before Show on part) it covers the inline navigation pad in the lower-left corner: a
click on **Pan** or **Zoom out** lands on the form. Measured with a box selected on `chromium` and `webkit`; the pad's
buttons were hit-tested and answered with `analysis-panel-lighten-*`. The mouse still orbits, pans and zooms on the
view, and the view cube is clear. `ui-215` changed the phone only.

## Affected files

- `src/components/viewport/AnalysisPanel.vue` (the tablet and laptop `max-height`)

## Proposed fix

Stop the panel above the navigation chrome at this width (a `max-height` that leaves the pad's height free; the form
already scrolls inside it). Check 820 x 1180 too, where the folded icon was clear.

## Interaction model

- **Precondition:** the Analyse panel open at laptop width. **Trigger:** the navigation pad, unchanged.
- **Feedback:** every pad button is clickable and the panel's own buttons are reachable by scrolling inside it.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** tablet unchanged unless it shows the same cover; phone is `ui-215`.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`, laptop projects: with the Lighten form open, each
  navigation button is the topmost element at its centre.
- **Viewports and engines:** laptop, tablet as the no-change case; all three engines.
- **Acceptance scenarios this could break:** 1, 7, 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

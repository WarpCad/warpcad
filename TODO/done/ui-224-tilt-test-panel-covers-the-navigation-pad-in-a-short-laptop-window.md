---
title: The Tilt test panel covers the navigation pad in a short laptop window
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found while doing ui-221)
depends: []
status: done
---

**What shipped 2026-12-26.** From tablet width up the Tilt test panel and the Overlap list stop above the navigation
controls, measured by `useNavigationReach` as `ui-221` does. In the Tilt test **Change edge** and **Done** are held at
the panel's foot while the rest scrolls. Both keep four tap targets' height (176 px) in a window too short for both
(OWNER.md Q320). A plain box no longer reproduced at 1280 x 720 (panel foot 483 px, pad top 508 px); it did at
1280 x 660 and 600, and at 720 with the gear's list open. The long Overlap list covered 13 buttons at 720.

## Problem

At 1280 x 720 the Tilt test's panel reaches down over the inline navigation pad: its foot is at 567 px and the pad's
top at 508 px, and 5 of the pad's buttons are under the panel. Measured on `chromium` and `webkit` after **Will it
tip? → Tilt it** with a box. At 1440 x 900 it is clear. The Overlap list hangs in the same place with a `max-height`
of 420 px; it was clear with a short list at both sizes, and a long list was not tried.

## Affected files

- `src/components/viewport/TiltTestPanel.vue` (the tablet and laptop `max-height`)
- `src/components/viewport/OverlapResults.vue`, if a long list covers the pad too

## Proposed fix

As `ui-221` did for the Analyse panel: `useNavigationReach` (`src/composables/useNavigationReach.js`) gives how far up
the controls reach, and the `max-height` leaves that free, with a floor.

## Interaction model

- **Precondition:** the Tilt test open at laptop width. **Trigger:** the navigation pad, unchanged.
- **Feedback:** every pad button is clickable and the panel's own controls are reachable by scrolling inside it.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone unchanged.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/tilt-test.e2e.js`, navigating to `/`, laptop projects at 1280 x 720: each navigation button is the
  topmost element at its centre.
- **Viewports and engines:** laptop, tablet as the no-change case; all three engines.
- **Acceptance scenarios this could break:** 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

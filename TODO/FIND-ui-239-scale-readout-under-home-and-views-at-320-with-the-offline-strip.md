---
title: On a 320 x 568 phone the scale readout sits under Home and Views when the Assistant and the offline strip are up
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-233). Parked 2026-12-27 (filing bar): a 320 x 568 window with the Assistant and the offline strip both up
depends: []
status: deferred
---

## Problem

At 320 x 568 with the Assistant at **Half** and the *WarpCad is ready to work offline* strip showing, the grid's scale
readout is partly under **Home** and **Views**, so the grid spacing cannot all be read. Seen on Chromium, `vite preview`.
It did so before `ui-233` (the sheet's contents were then drawn over the strip too); the 20 px taller Half raised it
about 20 px further. Without the strip nothing overlaps. Related: while a Save proposal waits, Half is 56 px taller than
the viewport's inset follows, and the sheet covers **Orbit** until the proposal is answered.

## Affected files

- `src/views/AppView.vue`
- `src/components/viewport/` (the scale readout's place)

## Proposed fix

In a window this small, move the scale readout aside (or to a second row) when the viewport's free height is under what
the view cube, **Home**, **Views** and the readout need. Keep the grid dimension on screen.

## Interaction model

- **Precondition:** a phone about 320 x 568 with the offline strip showing. **Trigger:** the header's **Assistant**
  button. **Feedback:** the scale readout, **Home**, **Views** and **Orbit** are all clear of each other.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is the smallest phone.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/offline-strip.e2e.js`, navigating to `/` at 320 x 568: the readout's box meets neither button's.
- **Viewports and engines:** 320 x 568, all three engines.
- **Acceptance scenarios this could break:** 25.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: In a short phone window the navigation controls and the Analyse panel reach over the Operations toolbar
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-229)
depends: []
status: open
---

## Problem

With an Analyse panel open, the view's controls are lifted over it. At 320 x 568 the toolbar's foot is at 163 px and the
lifted **Orbit** toggle runs from 136 to 180 px, over the toolbar's lower button, with or without the offline strip. The
panel itself reaches the toolbar in shorter windows: by 19 px at 320 x 480, and at 568 x 320 (a small phone held
sideways) it starts at 11 px with the strip up, over a toolbar that ends at 121 px; the lifted toggle is then off the top
of the window. Measured on `chromium`, `vite preview`. `ui-229` stopped the strip making this worse.

## Affected files

- `src/views/AppView.vue` (the lift over the Analyse panel)
- `src/components/viewport/AnalysisPanel.vue` (the phone `max-height`)

## Proposed fix

Cap the panel's height by the room left under the toolbar as well as by half the window, and dock the toggle beside the
panel, or leave it below the toolbar, when there is no room to lift it.

## Interaction model

- **Precondition:** an Analyse panel open on a short phone window. **Trigger:** the toolbar's buttons.
- **Feedback:** every toolbar button and the navigation toggle can be tapped.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone only.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/` at 320 x 568 and 568 x 320.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** 7, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

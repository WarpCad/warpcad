---
title: In a short phone window the navigation controls and the Analyse panel reach over the Operations toolbar
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-229)
depends: []
status: done
---

**What shipped 2026-12-28.** On a phone the Analyse panel is no taller than the room between the Operations toolbar and
the tabs (floor 7rem), and the navigation toggle docks beside the toolbar, at its top, when lifting it over the panel
would reach the toolbar. A phone window 480 to 640 px wide and under 450 px tall needed more than the proposal: at
568 x 320 there is only 42 px (strip up) or 95 px of room under the toolbar, after an 8 px margin, down to the tabs (the
raw gaps are 50 and 103 px). There the panel stands beside the toolbar,
from its top down to the tabs, the toggle docks between them, its buttons scroll with the rest instead of being held
(held, two rows of them left 10 px of the panel at 480 px wide), folded it is 230 px wide with its buttons two to a
row, and only the tabs count as covering the foot of the view. Scrolling area at 568 x 320 and 480 x 320, all six
panels, `chromium`, `firefox`, `webkit`: 109 px with the strip up and 162 px without; with held buttons it was 58 and
111 px, and 10 and 63 px under Will it tip?'s three buttons at 480 px. Every field and button scrolls wholly into view.
What gives way: with the strip up one 44 px control and part of the next show at a time, and **Done** is scrolled to
(Escape also closes); the panel covers the orientation cube, as the full-width one did. A shown marker's label can be
a little covered: 2 px under the toggle at 568 x 320 with the strip up, about 30 px under the folded panel at
480 x 320. Tablet and laptop layouts, and a phone with room, did not move. Tests: `e2e/analysis-panel.e2e.js`, phone
projects; `composables/useNavigationBesideToolbar.spec.js`. No task filed; noted in `NOTICED.md`: the toggle under the
panel at 844 x 390, which is not the phone layout and is unchanged.

Assumed, and reversible: sideways, the panel's buttons (**Done** among them) scroll with its content instead of being
held at its foot. The other choice is to hold **Done** in the title row, a change to the shared sheet header.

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

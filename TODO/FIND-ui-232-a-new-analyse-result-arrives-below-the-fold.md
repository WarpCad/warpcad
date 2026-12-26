---
title: A new result in the Analyse panel arrives below the fold
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-225)
depends: []
status: open
---

## Problem

After **Check** or **Run**, the Analyse panel does not move to the new result, which starts under the form. At
1440 x 900 after **Strength check** only **Load** and **Peak stress** are in view; where the part is stressed and the
margins need a scroll. At 390 x 844 none of the result is in view. It did this before `ui-225` too. A Lighten preview
can also open already scrolled part way (at 1280 x 720, past its first line, which says what **Apply** lands).

## Affected files

- `src/components/viewport/AnalysisPanel.vue`

## Proposed fix

When a result or preview arrives, scroll the panel so its first line is at the top, clear of the held buttons. Do not
move it for a result that only goes stale, or while a field in the form has the focus and is being typed in.

## Interaction model

- **Precondition:** an Analyse panel open. **Trigger:** **Check**, **Run** or **Lighten** finishing.
- **Feedback:** the result's first line and figures are in view.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** the same on the phone's sheet.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: after a Strength check the first figure and the line
  saying where are in view with no scroll.
- **Viewports and engines:** phone, tablet and laptop; all three engines.
- **Acceptance scenarios this could break:** 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A list bullet shows beside the buttons held at the Analyse panel's foot
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-229)
depends: []
status: open
---

## Problem

The buttons held at the Analyse panel's foot (`ui-225`) do not cover the panel's side padding, so a list bullet from the
figures scrolling behind shows to the left of them. Seen at 320 x 568 on a **Lighten** preview, beside **See the shape**,
on `chromium`; `ui-232` saw it after a Strength check at 1440 x 900.

## Affected files

- `src/components/viewport/AnalysisPanel.vue` (`.analysis-panel__actions`)

## Proposed fix

Stretch the held row over the sheet's side padding (a negative side margin with matching padding), or keep the margin
list's bullets inside its box.

## Interaction model

- **Precondition:** an Analyse panel with a result longer than the panel. **Trigger:** none.
- **Feedback:** nothing shows beside the held buttons.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone only.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: a snapshot of the panel's foot after a Strength check.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

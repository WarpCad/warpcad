---
title: On a phone the Analyse panel covers the navigation toggle
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found driving ui-213)
depends: [ui-213]
status: done
---

**What shipped.** On a phone the chrome is lifted over the panel's measured height (`ResizeObserver` in
`AnalysisPanel.vue`, so no state is listed), counted as at least 120 px, or over an Overlap list or the History sheet
when that is taller. The navigation popup, which would have covered the marker when it opened upward, docks at the
window's foot while the panel is up. The chat sheet keeps its own lift.

## Problem

At 390 × 844, with the Analyse panel open, the viewport's **Navigation controls** toggle is under the panel, so orbit,
pan and zoom buttons cannot be opened. It is covered folded and unfolded (hit-tested on `chromium` and `firefox`
with **Wing loads**), and the panel's place on a phone has not changed since `ui-206`. Dragging and pinching the view
still work, and so does the view cube. `src/views/AppView.vue` lifts the chrome above the Tilt test's and the Overlap
list's phone sheets (`--layout-viewport-bottom-inset`) and has no rule for this panel.

## Affected files

- `src/views/AppView.vue`, and `src/components/viewport/AnalysisPanel.vue` or `src/stores/analysisPanel.js` if the lift
  needs to know whether the panel is folded

## Proposed fix

Lift the navigation chrome above the panel on a phone, by the folded height when it is folded. Check that the lifted
toggle and its popup do not cover the marker.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, phone projects: with the panel open, folded and unfolded, a tap on the
  navigation toggle opens the popup, and after **Show on part** the toggle does not overlap the marker.
- **Acceptance scenarios this could break:** 7, 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

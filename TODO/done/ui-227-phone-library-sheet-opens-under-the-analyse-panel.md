---
title: On a phone the Library sheet opens under the Analyse panel
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found driving ui-223)
depends: []
status: done
---

Shipped as proposed: the store has `setLibraryOpen`, `AppView.vue` tells it, and `covered` counts the sheet on a phone
only, so a sheet left open through a widening does not hide the panel. A shape dragged from the sheet still ends the
panel, because the new shape is selected. Found on the way and filed as `ui-235`.

## Problem

With an Analyse panel open on a phone, tapping the **Library** tab opens its sheet underneath the panel. At 390 x 844
with **Will it tip?** up and no strip at the foot, the panel (y 417 to 748) covers most of the Library's rows (from y
469); at 320 x 568 it covers the Library's own tab, so the sheet cannot be closed again without closing the panel.
Measured on `chromium`. History had the same fault until `ui-222`.

## Affected files

- `src/stores/analysisPanel.js` (`covered`)
- `src/views/AppView.vue`

## Proposed fix

While the Library's sheet is open on a phone, count it in `covered`, so the panel steps aside and keeps its session, as
it does for History.

Since `ui-226`, `covered` reads `phoneSheetOpen` (History or the Assistant). The Library's open state is `AppView.vue`'s
own (`libraryOpen`), so it has to be told to the store, as the Inspector's is with `setCovered`.

## Interaction model

- **Precondition:** an Analyse panel open on a phone. **Trigger:** the **Library** tab.
- **Feedback:** the Library's rows are seen; closing it brings the panel back.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone only; from tablet width the Library is a column.

## Documentation

- **Page:** `docs/strength-checks.md`, beside the sentence about History.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`, phone projects: open the Library with the panel up, a
  Library row and the tab are topmost; close it and the panel is back.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

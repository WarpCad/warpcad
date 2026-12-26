---
title: On a phone the History sheet opens under the Analyse panel
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found driving ui-215)
depends: []
status: done
---

**What shipped 2026-12-26.** While History's sheet is open on a phone the panel steps aside (`covered` in
`src/stores/analysisPanel.js`), keeping its session and any run. That alone did not bring the panel back: closing
History let the Inspector open its own sheet over it, so the Inspector now stays folded when History or the Library
gives the slot back with an analysis open (OWNER.md Q317). `ui-215`'s lift for History is gone. The Assistant's
sheet opens on top of the panel, not under it; a tall panel's head shows above its Half sheet, filed as `ui-226`.
Documented in `docs/strength-checks.md`.

## Problem

At 390 x 844, with an Analyse panel open, tapping **History** in the header opens History's bottom sheet underneath the
panel: the button reads pressed and nothing new is seen. Seen on `chromium` and `webkit` with **Will it tip?**. The
Assistant's sheet over an open Analyse panel was not checked (it needs a key); look at it in the same task.

## Affected files

- `src/stores/analysisPanel.js` or `src/components/viewport/AnalysisPanel.vue` (stepping aside, as for the Inspector's
  sheet with `covered`)
- `src/views/AppView.vue`

## Proposed fix

While History's sheet is open on a phone, the panel steps aside and keeps its session, as it does for the Inspector's
open sheet. `ui-215`'s lift for History (`data-timeline-sheet='open'` with the panel up) can then go.

## Interaction model

- **Precondition:** an Analyse panel open on a phone. **Trigger:** the header's **History** button.
- **Feedback:** the History sheet is seen; closing it brings the panel back.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone only; from tablet width History is a dock.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`, phone projects: open History with the panel up, a
  History row is topmost; close it and the panel is back.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** 12.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

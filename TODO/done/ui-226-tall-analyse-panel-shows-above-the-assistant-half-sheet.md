---
title: On a phone a tall Analyse panel pokes out above the Assistant's sheet
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while doing ui-222)
depends: []
status: done
---

Shipped as proposed: the panel steps aside on a phone at every height of the Assistant's sheet, Fold included
(`TODO/OWNER.md` Q322), and the three `[data-chat-sheet='none']` qualifiers are gone from `AppView.vue`. `covered`
now reads one `phoneSheetOpen` value, so `ui-227` can add the Library to it.

## Problem

At 390 x 844, with **Lighten** open in the Analyse panel and the Assistant's sheet at **Half**, about 96 px of the panel
(its title, **Held face** and three cut-off buttons) shows above the sheet, between it and the view. The sheet itself is
on top and works. The shorter **Will it tip?** panel is hidden but for a 5 px edge. At **Fold** the whole panel shows
above the folded sheet. Seen on `chromium` and `webkit`. `AppView.vue` hides the Library, Inspector and History while
the chat sheet is up so that none pokes out above it; the panel is teleported to `<body>`, so that rule misses it.

## Affected files

- `src/stores/analysisPanel.js` (`covered`)

## Proposed fix

On a phone, count the Assistant's open sheet in `covered`, as History's is, so the panel steps aside and comes back when
the Assistant closes. The `[data-chat-sheet='none']` qualifiers on the panel's rules in `AppView.vue` can then go.

## Interaction model

- **Precondition:** an Analyse panel open on a phone. **Trigger:** the header's **Assistant** button.
- **Feedback:** only the Assistant's sheet is along the foot; closing it brings the panel back.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone only.

## Documentation

- **Page:** `docs/strength-checks.md`, beside the sentence about History.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`, phone projects: open the Assistant with **Lighten** up;
  no point above the sheet belongs to the panel; close it and the panel is back.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

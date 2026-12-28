---
title: A list bullet shows beside the buttons held at the Analyse panel's foot
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-229)
depends: []
status: done
---

Shipped as the first of the two proposed: the held row now reaches both sides of the panel, at every width, not only on a
phone. It was reproduced at 320 x 568, 390 x 844, 820 x 1180 and 1440 x 900. The panel's side padding is one variable,
`--layout-analysis-pad-x`, which the row's negative margin reads, so the folded states match too. The buttons keep their
boxes. The spec checks the row's box on both sides and what is on top at the left only: in Playwright WebKit a hit within
about 16 px of the right edge returns the panel itself, before and after. A screenshot of the foot is written to
`test-results/`, as the file's other specs do; no stored baseline, since none of them has one and the faint corner
antialiasing differs by engine.

**Release note.** List bullets no longer show beside the buttons at the foot of the Analyse panel while you scroll.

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

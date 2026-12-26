---
title: A new result in the Analyse panel arrives below the fold
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-225)
depends: []
status: done
---

Shipped as proposed, with more than one file: the store counts the answers somebody asked for
(`stores/analysisPanel.js`), because an edit works a result out again through the same code, and
`composables/useAnswerInView.js` does the scrolling. A refusal and **Stopped** come into view too. The panel also comes
back as it was left after folding or stepping aside, and Discard brings the form back at its head. A long run's answer
to inputs changed while it ran leaves the panel where it is. Found on the way and filed as `ui-234`.

## Problem

After **Check** or **Run**, the Analyse panel does not move to the new result, which starts under the form. `ui-225`
made this worse: the buttons it holds at the panel's foot now cover rows that used to be in view. In `ui-225`'s own
screenshots:

- At 1280 x 720, after a **Stress analysis** Run, **Load**, **Peak stress** and the "Most stressed…" line were in view
  before it. Nothing of the result is now.
- At 1440 x 900, after **Strength check**, the "Most stressed" line and the first material's margin were in view before
  it. Both are now hidden behind the held row (a stray bullet shows).

At 390 x 844 none of the result is in view, as before `ui-225`. A Lighten preview can also open already scrolled part
way (at 1280 x 720, past its first line, which says what **Apply** lands).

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

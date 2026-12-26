---
title: The Analyse panel's buttons scroll out of sight at laptop width
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found while doing ui-221)
depends: []
status: done
---

**What shipped 2026-12-26.** The Analyse panel's buttons are held at its foot while the form and figures scroll, **at
every width**, phone included: the file said "phone unchanged unless it shows the same", and at 390 x 844 it did
(OWNER.md Q321). `ui-216`'s progress row, which was already held at the foot while **Use the mesh now** is offered,
moved up one tap target so it stands on the buttons (`RunProgress.vue`, outside the files listed). A control reached by
Tab or scrolled into view stops above the held buttons.

## Problem

Since `ui-221` the Analyse panel stops above the navigation pad, so at 1440 x 900 it is about 210 px shorter. With a
form and its result in it (**Strength check**, **Stress analysis**, **Where does it float?**), **Show on part** and
**Done** are below the fold and take a scroll inside the panel to reach. Nothing on screen says there is more but the
cut-off text.

## Affected files

- `src/components/viewport/AnalysisPanel.vue`

## Proposed fix

From tablet width up, keep the actions row at the panel's foot (`position: sticky`) while the form and figures scroll
above it. Check the folded panel and the 240 px minimum height.

## Interaction model

- **Precondition:** an Analyse panel open with a result, at tablet or laptop width. **Trigger:** none.
- **Feedback:** the panel's buttons stay in sight while the rest scrolls.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone unchanged unless it shows the same.

## Documentation

- **Page:** none expected; regenerate the panel pictures.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`, laptop projects: after a Strength check, **Done** is in
  the viewport without scrolling.
- **Viewports and engines:** laptop and tablet, all three engines.
- **Acceptance scenarios this could break:** 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

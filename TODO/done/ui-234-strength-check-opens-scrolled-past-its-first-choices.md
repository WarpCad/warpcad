---
title: In a short window Strength check opens already scrolled past its first choices
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-232)
depends: []
status: done
---

**What shipped 2026-12-27.** Strength check and Stress analysis focus their load field without scrolling to it, and
`NumberField`'s `focus` passes the options on. The fault showed when a form was opened with another analysis already in
the panel (170 and 266 px at 1280 x 720, `chromium` and `firefox`; not `webkit`): a first open was already put back to
the head by `ui-232`. Wing loads and Where does it float? did not show it and are unchanged. A field that opens under
the fold keeps the focus, and typing brings the whole of it above the held buttons
(`composables/useAnswerInView.js`), which no browser tried did for itself in every size.

## Problem

At 1280 x 720, **Inspector → Analyse → Strength check** opens with the panel scrolled about 170 px down: its title, its
**Help** button, **Held** and most of **Held at** are out of view, and **Check** is half under the held buttons. The
form focuses **Load** as it appears (`StrengthInputs.vue`), and the browser scrolls the panel to the field. The same
before `ui-232`. Seen in emulated Chromium on a production build; the other forms also focus a field as they appear and
were not measured for this.

## Affected files

- `src/components/viewport/StrengthInputs.vue`, and the other `*Inputs.vue` forms if they show the same

## Proposed fix

Focus the field without scrolling to it (`focus({ preventScroll: true })`, which `NumberField`'s `focus` would have to
pass on), so a form opens at its head. Keep the focus where the field is already in view.

## Interaction model

- **Precondition:** one body selected. **Trigger:** an **Analyse** button.
- **Feedback:** the panel opens with its title and first choices in view.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** the same on the phone's sheet.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/` at 1280 x 720: each form opens with its title in view.
- **Viewports and engines:** phone, tablet and laptop; all three engines.
- **Acceptance scenarios this could break:** 38, 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

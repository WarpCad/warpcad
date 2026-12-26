---
title: The Tilt test's degrees field cuts the angle off after Tilt it
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-224)
depends: []
status: open
---

## Problem

**Will it tip? → Tilt it** opens the Tilt test at the tip angle unrounded, and the degrees field is 64 px wide, so a
60 x 60 x 200 box reads "16.69" with the next digit cut in half. Seen at 1280 x 720 on `chromium`, before and after
`ui-224`.

## Affected files

- `src/components/viewport/TiltTestPanel.vue`

## Proposed fix

Show the angle in the field to one decimal, the slider's step, and leave the angle itself unrounded.

## Interaction model

- **Precondition:** the Tilt test open. **Trigger:** none. **Feedback:** the field reads the whole figure.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** the same field.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: after **Tilt it** the field reads `16.7`.
- **Viewports and engines:** phone, tablet and laptop; all three engines.
- **Acceptance scenarios this could break:** 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

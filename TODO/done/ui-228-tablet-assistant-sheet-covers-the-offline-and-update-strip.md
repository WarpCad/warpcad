---
title: At tablet width the Assistant's sheet covers the offline and update strip
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found doing ui-223)
depends: []
status: done
---

**What shipped 2026-12-27.** As proposed: `ui-223`'s rule in `ChatPanel.vue` now applies to 1099 px, so the sheet
stands on the offline or update strip from a phone up to the laptop column. Tests: `e2e/offline-strip.e2e.js`, tablet
projects. The other sheets at tablet width (Analyse, Tilt test, Overlap, Hinge between, Repeat) were measured and do
not reach the strip. On a window under about 690 px tall the Half sheet is shorter than its contents, with or without
a strip, filed as `ui-236`.

## Problem

From 641 to 1099 px the Assistant is a bottom sheet placed from the window's foot, so it is drawn over the strip at the
app's foot. At 820 x 1180 with the sheet open, a tap on the strip's **OK** lands on the Assistant's **Send**. The update
strip's **Reload** and **Later** are in the same row. `ui-223` fixed this at phone width only.

## Affected files

- `src/components/ai/ChatPanel.vue`

## Proposed fix

Widen `ui-223`'s rule (`bottom` and `max-height` from `max(--layout-kb-inset, --layout-app-strip-height)`) from
`max-width: 640px` to `max-width: 1099px`, the widths where the chat is a sheet.

## Interaction model

- **Precondition:** the strip showing at tablet width. **Trigger:** the header's **Assistant** button.
- **Feedback:** the sheet stands on the strip; the strip's buttons can be pressed.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** tablet; laptop is a column and does not change.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/offline-strip.e2e.js`, navigating to `/`, tablet projects: the Assistant case.
- **Viewports and engines:** tablet, all three engines.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

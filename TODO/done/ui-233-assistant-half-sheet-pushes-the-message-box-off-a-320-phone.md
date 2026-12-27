---
title: On a 320 x 568 phone the Assistant's Half sheet pushes the message box off the screen
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-226)
depends: []
status: done
---

**Shipped 2026-12-27.** In a window up to 480 x 720 px the composer is held at the sheet's foot and what is above it
scrolls; Half has a floor of 19rem (304 px) and leaves the Model line, the token count and, once a body is selected,
the step limit to Tall; Tall takes the whole window under the header when it is 600 px high or less. `AppView.vue`
follows the Half floor, so it is one file more than listed below. The fault was wider than filed: on a production
build with a key, Tall was also broken at 320 x 568 (Send 538 to 582 of 568), and Half at 375 x 667 (Send ended at
678) and 360 x 640 (665).

## Problem

At 320 x 568, with the Assistant connected and its sheet at **Half** (the height it opens at), the message box and
**Send** are below the foot of the screen: **Send** starts at y 602 of 568, and the sheet (284 px tall) holds 362 px of
content without scrolling. A person cannot type until they tap **Tall**, where the box is in view. Seen in emulated
WebKit on a production build, with a body selected; the same before `ui-226`, which does not change the sheet.
`ui-182` fixed this at 375 x 667 and 360 x 640.

## Affected files

- `src/components/ai/ChatPanel.vue`

## Proposed fix

In a window this small, let the header's controls and the connection rows take less height, or scroll above a composer
held at the sheet's foot, so the box and **Send** stay in view at Half.

## Interaction model

- **Precondition:** an Assistant connected, on a phone about 320 px wide. **Trigger:** the header's **Assistant** button.
- **Feedback:** the message box and **Send** are in view at Half.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is the smallest phone.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/ai-half-sheet.e2e.js`, navigating to `/` at 320 x 568: after a turn, with a body selected, **Send**
  is wholly inside the window at Half and Tall.
- **Viewports and engines:** 320 x 568, all three engines.
- **Acceptance scenarios this could break:** 25.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

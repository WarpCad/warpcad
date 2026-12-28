---
title: On a tablet in landscape the Assistant's Half sheet still cuts off Send while Connect an agent shows
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-236)
depends: []
status: done
---

**Shipped 2026-12-28.** Not one raised cut-off: the height where it stopped fitting depended on the state (879 px after
a turn, 912 with no key, 965 with a Save waiting, 1012 to 1018 with access on or the step-limit notice, 1187 at 481 px
wide with access on), and the card was also a 22 px sliver from 700 px past 900. So, only while the card is offered, from
481 to 1099 px wide: at 700 px tall or more the composer is held at the sheet's foot with the rest scrolling above it and
the card keeps at least 44 px; up to 919 px Half is also at least 20rem (320 px), leaves the Model line to Tall, and the
card folds to **Show steps** after a turn (`ConnectAgentCard.vue`, a third file). The **Hide steps** button no longer
shows before there is a conversation, where it did nothing. The viewport's inset follows Half. Measured again after, on
Chromium, Firefox and WebKit at 481 to 1099 px wide: every state fits from 700 px. At 820 x 1180 the card, conversation,
bar and **Send** are where they were.

## Problem

From 481 to 1099 px wide and 700 px tall or more, Half is 36 % of the height and holds more than it can show while the
**Connect an agent** card is offered (`npm start`, `npm run dev`, the native app; not the hosted app). Measured on
`chromium`, dev host: at 820 x 700 **Send** ends 65 px past the sheet's foot before the first turn and 43 px after one
with a body selected; at 820 x 690, before `ui-236`, the same states gave 68 and 46. 820 x 1180 fits. Where it stops
fitting between 700 and 1180 is not measured: from the sheet's share it is near 890 px, so an iPad in landscape
(1024 x 768, 1180 x 820 is a column) is likely in range.

## Affected files

- `src/components/ai/ChatPanel.vue`
- `src/views/AppView.vue`

## Proposed fix

Raise `ui-236`'s `max-height: 699px` in both files, only where the card is shown if nothing else should change.

## Interaction model

- **Precondition:** a tablet-width window 700 to about 890 px tall, with the card offered. **Trigger:** the header's
  **Assistant** button. **Feedback:** the message box and **Send** are inside the sheet.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is a tablet in landscape.

## Documentation

- **Page:** `docs/ai-partner.md`, the short-window paragraph, if its height changes.

## Effort

S

## Testing

- **E2E spec:** `e2e/ai-half-sheet.e2e.js`, dev host, navigating to `/` at 1024 x 768 and 820 x 700: **Send** ends
  inside the sheet in Half and Tall.
- **Viewports and engines:** those two sizes, all three engines.
- **Acceptance scenarios this could break:** 25.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

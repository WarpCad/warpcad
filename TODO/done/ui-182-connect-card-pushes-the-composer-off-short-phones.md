---
title: On a short phone the Half sheet's composer runs off the screen while the connect-agent card shows
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found by testing-062
depends: []
status: done
---

> **What shipped (2026-12-18).** The card folds, and the sheet grows. At `max-height: 720px` and phone width,
> once the transcript has an item, **Connect an agent** shows only its 44 px title row with **Show steps**
> (`ai-card-fold`); the card was already squeezed to nothing, so Half also gets 63dvh there (the folded row
> costs its whole tap target, which the old 22 px sliver did not). **Show steps** opens the card and the sheet
> to 68dvh, the steps scroll inside what is left, and **Hide steps** folds it again. Chosen over hiding the card
> because the phone has no other entry while access is off. Docs went to `docs/mcp.md` (there is no
> `docs/assistant.md`). Spec: `e2e/ai-half-sheet.e2e.js`, dev host, 375x667 and 360x640.

## Problem

With the **Connect an agent** card showing (`ai-058`: `npm start`, `npm run dev`, the native app) and a turn in the
transcript, the Assistant's **Half** sheet does not fit a short phone. Measured on 2026-12-14 in Chromium with the
scripted provider: at 375x667 the composer's Send button ends at y 679 (viewport 667), and at 360x640 at y 665 (640).
The card is already at its smallest (22 px of padding and border) and the header, model line, transcript (64 px floor),
bar and composer add up to more than the 50dvh sheet. At 390x844 and 820x1180 everything fits. `testing-062` did not
change these two sizes (same numbers before and after).

## Goal

At 360x640 and 375x667 the composer is fully on screen in Half and Tall, the newest activity row stays readable
(`ui-142`), and the card is still reachable.

## Interaction model

- **Precondition** — phone width, the live bridge found a host, the Assistant open in Half.
- **Trigger** — none new.
- **Feedback** — the composer is inside the viewport; the card scrolls, or folds to one row that opens it.

## Affected files

- `src/components/ai/ChatPanel.vue`
- `src/components/ai/ConnectAgentCard.vue`

## Proposed fix

At a short height, fold the card to its title row (with a control that opens it), or hide it once there is a
conversation. Do not shrink tap targets.

## Effort

S

## Documentation

`docs/assistant.md`: how to open the card again on a short phone, if it folds.

## Testing

- A dev-host `*.e2e.js` spec at 375x667 and 360x640 (extend `e2e/ai-half-sheet.e2e.js`), Chromium and WebKit: Send is
  inside the viewport and the activity row is inside the transcript.
- **Acceptance** — 25. **Regression surface**: `ui-142` (row visible in Half and Tall), `ai-058` (the card).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

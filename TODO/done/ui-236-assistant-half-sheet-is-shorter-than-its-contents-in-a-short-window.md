---
title: In a short window the Assistant's Half sheet is shorter than what is in it
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found doing ui-228)
depends: []
status: done
---

**Shipped 2026-12-27.** From 481 to 1099 px wide in a window under 700 px tall, the composer is held at the sheet's
foot and what is above it scrolls, as `ui-233` did for a short phone. Half is at least 16rem (256 px) and Tall at least
20rem (320 px); from 500 px tall, a folded **Connect an agent** row or a waiting Save makes Half 19.5rem (312 px). Half
leaves the Model line, with **Key and model…**, to Tall. The viewport's inset follows Half, not Tall. It was wider than
filed: the fault started at 481 px, not 641, and with the **Connect an agent** card offered **Tall** was also broken at
844 x 390 (**Send** 83 px past the foot). `docs/ai-partner.md` and `e2e/offline-strip.e2e.js` changed too. The same
card breaks Half from 700 px up, filed as `ui-240`.

## Problem

From 641 to 1099 px wide the Half sheet is 36 % of the window's height and its contents do not shrink to fit. At
820 x 600 it is 216 px and **Send** ends 21 px below its foot: with no strip it is cut off by the window, and with the
offline strip it is drawn over the top 16 px of **OK** (the rest of **OK** still takes a tap). At 844 x 390 (a phone
held sideways) the sheet is 140 px and **Send** is off the screen in Half, with or without the strip. Tall fits at
820 x 600 and, to within 3 px, at 844 x 390. Measured on `chromium`, `vite preview`. 700 px tall and up fits.

## Affected files

- `src/components/ai/ChatPanel.vue`
- `src/views/AppView.vue` (`--layout-viewport-bottom-inset` for the Half sheet)

## Proposed fix

Give Half a floor that holds its header, model line, bar and composer, or fold the model line away in a short window,
as `ui-182` does for a short phone. Look at `ui-233` (the same fault at 320 x 568) at the same time.

2026-12-27 (`ui-233`): measured 820 x 600 and 844 x 390 before and after (WebKit, production build), identical. `ui-233`
wrapped the sheet's middle in `.chat__body`, which scrolls above a composer held at the foot inside
`@media (max-width: 480px) and (max-height: 720px)`; the same rules may serve these windows.

## Interaction model

- **Precondition:** a window 641 to 1099 px wide and under about 690 px tall. **Trigger:** the header's **Assistant**
  button. **Feedback:** the message box and **Send** are inside the sheet.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is a landscape phone and a short split window.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/offline-strip.e2e.js` or an Assistant layout spec, navigating to `/` at 820 x 600 and 844 x 390:
  **Send** ends inside the sheet in Half and Tall.
- **Viewports and engines:** those two sizes, all three engines.
- **Acceptance scenarios this could break:** 25.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: The strength panel's 3 × 2 side grid check sometimes reads three rows on chromium-phone
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (seen landing ui-231)
depends: []
status: done
---

**What shipped 2026-12-28.** The grid never wrapped. Focusing **Load** as the form appeared scrolled the phone's
panel 18 px, and `useAnswerInView` put it back two animation frames later; the spec's six `boundingBox()` reads could
straddle that. `ui-234` had already removed the jump (all three sightings predate it), so no app code changed. The spec
now reads all six buttons in one `evaluateAll`. Measured on `chromium-phone` with 24 workers: with the old `focus()`
put back, the old check failed 13 of 200 and the new one passed 200 of 200; on today's code both passed 200 of 200.

## Problem

`e2e/analysis-panel.e2e.js`, "the 60 × 12 × 6 bar clamped at −X with 2 kg" (`ui-208`), sometimes fails on
`chromium-phone`: the six side buttons of the strength chooser read three distinct rounded tops where the test expects
two. It passed alone on the one-worker re-run each time. Seen twice while building and landing `ui-231`, and recorded
in `TODO/BUDGET.md`'s Runner Log for `core-176`'s landing. The check reads the six boxes one at a time, so a panel
still moving may be the cause; this has not been checked.

Seen again in `core-185`'s landing run (2026-12-27, `chromium-phone`): four distinct rounded tops that time, not three; it
passed alone.

## Affected files

- `e2e/analysis-panel.e2e.js`
- the strength chooser's styles, if the grid itself turns out to wrap

## Proposed fix

Find out whether the panel is still moving when the boxes are read. If it is, read all six in one `evaluate` once they
are still. If the grid does wrap, fix the panel.

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js` on `chromium-phone`, repeated under load.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

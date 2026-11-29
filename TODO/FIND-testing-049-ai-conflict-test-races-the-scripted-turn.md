---
title: The Assistant conflict test races the scripted turn and fails under load
category: testing
kind: finding
priority: medium
model: sonnet
depends: []
status: open
---

## Problem

`e2e/ai-scripted.e2e.js`, *the user moves the cube first, the Assistant fillets it* (`ai-017`), needs the user's drag to land
while the scripted turn is still running. The turn lasts about 0.3 s, so on a busy machine it can finish first: no conflict,
no banner, and the test fails. Seen 2026-11-28 on `chromium-tablet` during `ai-054`; 16 of 16 passed alone, and forcing the
order reproduced it on the first try (`TROUBLESHOOTING.md`, same date).

Seen again 2026-11-29 during `ai-055` (a two-project dev run, one failure; 8 of 8 passed alone). Setting the transcript's
`delayMs` values to 0 on a clean checkout fails it 8 of 8 with the same error.

## Affected files

- `e2e/ai-scripted.e2e.js`, `e2e/fixtures/ai/edit-while-working-conflict.json`
- `src/ai/providers/scripted.js` if a transcript turn is to wait on a signal rather than a delay

## Proposed fix

Let the test hold the turn until its drag is in: a scripted turn that waits for a release the test gives, in the e2e build
only. A longer `delayMs` is the smaller change but only narrows the race. Check the other `ai-017` tests, which edit during a
turn the same way.

## Effort

S

## Testing

- `E2E_DEV=1`, `--repeat-each=20` with default workers on `chromium-tablet` and `webkit-laptop`: no failure.
- A turn forced to wait still reaches the banner. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

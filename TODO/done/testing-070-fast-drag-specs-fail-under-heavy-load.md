---
title: The fast-drag specs (rotate dial, translate ruler) fail on assertions under heavy load
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found in the 2026-12-18 overnight run-todos run
depends: []
status: done
---

> **What shipped (2026-12-20).** `e2e/dragClock.js` (new): for the length of a drag the spec holds the app's
> `performance.now()` still and advances it itself, one interval per move and one rest at the end, so the speed the
> app measures no longer depends on how late a busy machine delivers the moves. `Viewport.vue` needed no change.
> Each move now waits two frames, so every one is painted and polled. Under real load 36 the old specs did **not**
> fail (24 of 24 passed); a 250 ms stall injected before each move failed all four fast-drag tests (`steps seen:
> 1, 0.1`, no coarse step). After the change: 400 of 400 (both specs, 20 repeats), 20 of 20 with the stall, 60 of 60
> at load 36 with one worker, on firefox-tablet + chromium-laptop.

## Problem

`testing-068` made the pair runner scale its workers to the machine. At a synthetic load of 36 on 14 CPUs, one worker
no longer produced 30 s timeouts, but it still produced assertion failures (about 2.9 s each, not timeouts) in two
families of specs, mouse and touch each:

- `e2e/rotate-dial.e2e.js`: "on `<pointerType>`, a fast drag steps coarsely and slowing down falls to 0.1° steps,
  without orbiting the camera"
- `e2e/translate-ruler.e2e.js`: "with a `<pointerType>`, a fast drag steps coarsely and slowing down falls to 0.1 mm,
  without orbiting the camera"

Both depend on the pointer's speed: the app picks a coarse or a fine step from how fast the pointer moves between
events. Under load the synthetic drag's events arrive late and bunched, so the measured speed is not what the spec
meant to send. That is a timing pattern the specs themselves create, like `testing-063` (dense-cut timing) and
`testing-064`. The source of the data is `TODO/done/testing-068-e2e-pair-times-out-under-heavy-machine-load.md`
and its closing commit's note. The exact assertion text of each failure was not stored with the note, so the first step
of the fix is to reproduce one.

## Proposed fix

Reproduce under load (run the two specs with a load generator running, outside of the overnight runner). Then make the
speed explicit instead of leaving it to wall-clock pacing: drive the drag through pointer events whose `timeStamp`
(or the app's injectable clock) the spec controls, or send the coarse leg as a single large `mouse.move` and the fine
leg as small moves each followed by a wait for the readout to settle, not a timer. Keep both assertions (coarse steps
first, 0.1 steps after slowing down, camera not orbited).

## Affected files

- `e2e/rotate-dial.e2e.js`
- `e2e/translate-ruler.e2e.js`
- `src/components/viewport/Viewport.vue`: hands the gizmo drag its clock (`now: () => performance.now()`); change it
  only if the specs cannot control that clock. The drag and speed modules under it already take an injected clock.

## Effort

S

## Testing

- Both specs pass 20 times in a row on the pair that runs them, mouse and touch.
- Both pass at a synthetic load of 36 on 14 CPUs, one worker.
- **Acceptance** — none (tests only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

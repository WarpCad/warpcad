---
title: The dense-cut timing test still fails under load on webkit-laptop
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by perf-009
depends: []
status: done
---

> **What shipped.** The test now cuts up to four times on a timer-gap engine (`MAX_CUT_ATTEMPTS` in `e2e/import-3mf.e2e.js`), undoing between cuts, and judges the first cut inside its bounds, else the closest. Chromium reports long tasks and gets one cut. Both limits (50 ms click, 90 ms landing or twice the idle noise) are unchanged. A 300 ms spin in the click and in the landing read 305 to 338 ms on all four attempts and failed the test; the spin was reverted. `e2e/support/mainThreadReadings.js` needed no change. Serial mode would not have helped: `--repeat-each` makes each repeat its own group, so they still run in parallel.

## Problem

`e2e/import-3mf.e2e.js`, "a dense 3MF as the whole-model cutter: the main thread stays free at the click and when the cut
lands" (`core-085`), still fails on `webkit-laptop` when the machine is busy, after `testing-048` (click) and
`testing-050` (landing). Seen 2026-12-14 in the rotating pair webkit-laptop + chromium-phone: landing 98 ms against a
limit of 90 ms (idle noise 34 ms). Then, the same code:

| Run | Result | Click, ms | Landing, ms |
|---|---|---|---|
| `--repeat-each=5 --workers=1` | 5 of 5 passed | 9–10 | 35–39 |
| `--repeat-each=14 --workers=7` | 12 of 14 passed | 9–12 passing, 123 and 167 failing (limit 50) | 37–85 |

So both bounds fail only under load. WebKit reports the gap between timers, not long tasks, so time the page was not
scheduled counts against the app. The change under test then (`perf-009`, the tilt's exact check) is not on this test's
path.

## Proposed fix

Keep both bounds able to catch the synchronous clone they guard against (270 to 337 ms) while ignoring scheduling noise:
for example judge the timer-gap engines on the best of a few repeats, or run this one test with no parallel neighbours.
Do not simply raise a limit; `testing-050` shows why.

## Affected files

- `e2e/import-3mf.e2e.js`, `e2e/support/mainThreadReadings.js`

## Effort

S

## Testing

- `npm run test:e2e:headless -- e2e/import-3mf.e2e.js -g "dense 3MF" --project=webkit-laptop --repeat-each=21 --workers=7`
  is green, and the test still fails with the pre-`core-085` synchronous clone put back.
- **Acceptance** — none (test only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

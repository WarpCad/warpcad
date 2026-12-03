---
title: The dense-cut landing reading fails on chromium-laptop under a pair run and passes alone
category: testing
kind: finding
priority: medium
model: sonnet
depends: [testing-048]
status: open
---

## Problem

`e2e/import-3mf.e2e.js`, the dense 3MF whole-model cut (`core-085`), fails its **landing** bound (90 ms) on
`chromium-laptop` in the rotating pair firefox-tablet + chromium-laptop. `testing-048` fixed the click reading and left the
landing as it was.

Measured 2026-12-03 on the `testing-048` tree:

| Condition | Landing, ms |
|---|---|
| Five pair runs, firefox-tablet + chromium-laptop | 102, 81, 88, 127, 107 (3 of 5 fail) |
| 21 copies, 7 at a time, chromium-laptop | 61 to 144 (11 of 21 fail) |
| 21 copies, 7 at a time, webkit-laptop | 40 to 247 (4 of 21 fail) |
| Ten pair runs, chromium-tablet + webkit-laptop | 29 to 45 on webkit-laptop (none fail) |

Earlier readings: 57 to 61 ms alone (`core-085`, `core-089`), 95 to 100 ms in pair runs on 2026-11-27 and 2026-11-28.

On Chromium the idle floor (`wait`) is always 0, since no Long Task happens while the worker computes, so
`max(90, 2 × wait)` never rises. The reading is the app's landing task plus a software rasteriser's first frame, and both
stretch with load. Raising the limit would not help: before `core-085` the landing read 98 to 160 ms, which overlaps the
loaded readings above.

## Affected files

- `e2e/import-3mf.e2e.js`, `e2e/support/mainThreadReadings.js`
- `scripts/e2e-rotate.mjs` and `playwright.config.js`, if the test moves to a pass with no parallel neighbours

## Proposed fix

First find which part of the landing task grows under load: the app's unpack, fold and mesh build, or the frame that draws
the result. If it is the frame, read the app's share without it. If it is both, run this one test with no parallel
neighbours, keeping the stored full-run record meaningful. `testing-048` reproduced both without a pair run:
`npm run test:e2e:headless -- e2e/import-3mf.e2e.js -g "dense 3MF" --project=chromium-laptop --repeat-each=21 --workers=7`.

## Effort

S

## Testing

Five consecutive pair runs on firefox-tablet + chromium-laptop with no failure of this test, and a check that the landing
assertion still fails on a deliberately slow landing (a synchronous clone of the operands in the landing task). Engines:
all three, laptop project. No acceptance scenario is affected (test only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

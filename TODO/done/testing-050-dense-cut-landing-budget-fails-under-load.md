---
title: The dense-cut landing reading fails on chromium-laptop under a pair run and passes alone
category: testing
kind: finding
priority: medium
model: sonnet
depends: [testing-048]
status: done
---

> **What shipped (2026-12-04).** The frame was what grew, so the landing is now read without it; the test was not moved
> to a pass of its own, and the 90 ms bound is unchanged. A Chromium trace split the landing: the app's own task (the
> worker's message: unpack, fold, mesh, DOM) took 30 ms alone and up to 60 ms with seven copies at once; the frame after
> it took 55 ms alone and 60 to 150 ms loaded, nearly all of it `Commit` > `ReadPixels` waiting for the software GPU
> process with about 0 ms of main-thread CPU. In the dense cut test, WebGL `clear` and draw calls now do nothing from the
> task that adds the result's row until the watch stops, and the test asserts that draws were skipped.
>
> | 21 copies, 7 at a time | Before | After |
> |---|---|---|
> | chromium-laptop | landing 90 ms or more in 10 of 21 (58 to 197 ms) | 21 of 21 pass; 20 read no Long Task, one 59 ms (a second 21: all pass) |
> | webkit-laptop | 4 of 21 fail (2026-12-03); 16 of 21 pass with draws skipped but `clear` left in | 20 of 21 pass; one 123 ms |
> | firefox-laptop | not measured | 21 of 21 pass, 35 to 49 ms |
>
> Five pair runs on firefox-tablet + chromium-laptop (with their Storybook projects and `guards`): the dense cut passed
> all five, no Long Task at the landing in any; four runs were green and one had an unrelated `render-007` pixel failure
> (`testing-053`). With a synchronous `structuredClone` of the operands put into the landing task, the assertion failed
> 6 of 6 runs: 270 and 277 ms (Chromium), 295 and 299 ms (Firefox), 337 and 337 ms (WebKit).
>
> Left as seen: under the 21-copy stress, webkit-laptop still has an occasional long gap after the app's task with
> nothing drawn (the one 123 ms above; the same kind of unexplained WebKit stall `testing-048` recorded). It has not
> failed a pair run. And in the first 21-copy run on the unchanged tree, three of the first seven copies also failed the
> **click** bound (135, 194 and 213 ms, one Long Task starting at the click); none of the 42 later loaded Chromium copies
> or the five pair runs did.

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

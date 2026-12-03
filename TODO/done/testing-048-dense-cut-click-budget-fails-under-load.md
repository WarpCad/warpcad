---
title: The dense-cut click timing test fails on webkit-laptop under a full run and passes alone
category: testing
kind: finding
priority: medium
model: sonnet
depends: []
status: done
---

> **What shipped (2026-12-03).** Neither proposed route was needed for the click. The long gap was not the click's own
> work: under load WebKit's main thread stalls 70 to 170 ms about a second after the cut's job is posted, with no script
> and no WebGL call in it. With the same load, 0 of 21 runs stalled when the click was left out, and 0 of 21 when the click
> ran but the job was withheld from the worker; leaving out the test's own polling did not remove it. The click window was
> a fixed 1500 ms, so it counted that stall. It now closes 250 ms after the job is posted
> (`e2e/support/mainThreadReadings.js`, specced in `scripts/main-thread-readings.spec.js`), and the click bound is a flat
> 50 ms instead of `max(50, idle + 20)`. Readings: alone 9 to 11 ms; before the fix 12 of 21 loaded runs read 70 to 171 ms;
> after it, 42 stressed readings (WebKit and Chromium) 0 to 10 ms and ten consecutive pair runs on `webkit-laptop` 9 to
> 10 ms, all green, with the stall (52 to 84 ms) now in the wait. With the pre-`core-085` synchronous clone put back, the
> click reads 242 (Chromium), 280 (Firefox) and 312 ms (WebKit) and fails. The `chromium-laptop` landing failures this
> file also records are not fixed: `testing-050`.

## Problem

`e2e/import-3mf.e2e.js`, "a dense 3MF as the whole-model cutter: the main thread stays free at the click and when the
cut lands" (`core-085`), fails in the rotating pair on `webkit-laptop` and passes when run alone. Seen again on
2026-11-26 during `ui-057`: longest timer gap at the click 55 ms against a limit of 50 ms with 10 ms idle noise; the
same test alone, same tree, passed (1 of 1, 25 s). The Completion Log names it as the known red test of earlier runs, but
no finding tracks it, so every push needs a `Known-failures:` trailer.

Measured 2026-11-26 on the `ui-057` tree, `webkit-laptop`: 55, 73 and 99 ms in three pair runs; 48 ms alone with the
default workers; 10, 10, 10, 10 and 11 ms in five repeats with `--workers=1`. The click itself is fast; the reading
moves with what else the machine is doing.

Seen on `chromium-laptop` too, on the **landing** reading (limit 90 ms): 100 ms and 95 ms in two consecutive runs of the
pair firefox-tablet + chromium-laptop on 2026-11-27 (`core-089`, an export-only change), then 59, 60, 59, 59 and 59 ms
in five solo repeats with `--workers=1` on the same tree. Again 95 ms on that pair on 2026-11-28 (`core-062`, which touches
gear code only). The **click** reading again on `webkit-laptop`, pair chromium-tablet + webkit-laptop, 2026-11-29
(`ai-052`, which changes only the Assistant's request and its input check): 50 ms against "less than 50", then 75 ms on
the next run of the same pair and tree, 10 ms idle noise both times. Same pair and reading later on 2026-11-29
(`ai-053`, which changes only tool description text): 72 ms, then 73 ms on
the next run of the same pair, 10 ms idle noise both times.

The **click** reading on `webkit-laptop`, pair chromium-tablet + webkit-laptop, again on 2026-11-29 (`core-090`, which
changes only the export repair): the same test failed in the run on the tree before the change, then read 61 ms against
"less than 50" with it (10 ms idle noise), and 71 ms on the next run of the same pair and tree.

Again on 2026-12-02 (`ui-166`, which changes only the Shared view and the export jobs): the **click** reading on
`webkit-laptop`, pair chromium-tablet + webkit-laptop, 65 ms against "less than 50" (10 ms idle noise); also the one red
test in the stored run taken before the change. Alone with `--workers=1`, three repeats: 10, 10 and 10 ms.

Again on 2026-12-02 (`core-096`, which changes only the export repair): **click** reading on `webkit-laptop`, pair
chromium-tablet + webkit-laptop, 78 ms against "less than 50" (10 ms idle noise), load average about 22 shortly after.
Alone with `--workers=1`, three repeats: 10, 9 and 12 ms.

Again on 2026-12-02 (`core-097`, which changes only a hinge recipe): **click** reading on `webkit-laptop`, pair
chromium-tablet + webkit-laptop, 58 ms against "less than 50" (10 ms idle noise), load average about 15 shortly after.
Alone with `--workers=1`, three repeats: all passed.

Again on 2026-12-03 (`core-099`, which changes only the export repair): **click** reading on `webkit-laptop`, pair
chromium-tablet + webkit-laptop, 67 ms against "less than 50" (10 ms idle noise). Alone with `--workers=1`, three
repeats: 10, 10 and 10 ms.

Again on 2026-12-03 (`core-101`, which changes only a hinge recipe): **click** reading on `webkit-laptop`, pair
chromium-tablet + webkit-laptop, 65 ms against "less than 50" (10 ms idle noise); also the one red test in the stored run
taken before the change. Alone with `--workers=1`, three repeats: 10, 10 and 10 ms (landing 24, 27 and 26 ms).

## Affected files

- `e2e/import-3mf.e2e.js:375-440`
- `playwright.config.js` (if the test moves to its own worker-limited project)

## Proposed fix

Measure the click gap alone and under a full pair run, ten times each. Then either run this timing test without parallel
neighbours (serial project, or one worker), or take its idle-noise reading while the same load is present. Do not raise
the 50 ms limit without those numbers; `TODO/OWNER.md` Q108 holds the open question about its bounds.

## Effort

S

## Testing

The test itself, ten consecutive pair runs on `webkit-laptop` with no failure, and a check that it still fails with the
pre-`core-085` click path. No acceptance scenario is affected (test only). Engines: all three, laptop project.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

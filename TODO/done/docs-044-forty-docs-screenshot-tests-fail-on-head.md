---
title: Forty documentation screenshot tests fail on an unchanged tree
category: docs
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 by testing-053
depends: []
status: done
---

> **Shipped 2026-12-05.** Two causes, both outside `src/`. (1) `@playwright/test` 1.63.0 to 1.64.1 moved headless
> Chromium from 153 to 156, which draws `<select>` differently: on a bare page an auto-width select is 4 CSS px
> narrower and the arrow sits 4 device px further right at scale 2. On Chromium 153 with the same code, 325 stills
> passed and 5 failed. (2) `native-help-offline` (2 of the 5) pictured an unpinned app version, 1.27.0 recorded
> against 1.30.0 now; `pinVolatile` now pins it. The other 3 of the 5 (`cube-selected` and `select-body` dark,
> `app-overview-with-model` light) were over 50 px there (55 to 60 px) from testing-053's moved gizmo shadow: with
> `Gizmo.vue` as before that task, those names passed 6 of 6 on 153. On 156 their select arrows alone are 69 px, so
> 38 of the 40 are over the limit from the browser and those 3 have both causes. All 40 pictures were looked at, no regression
> seen, and re-recorded. The 50 px limit is unchanged.

## Problem

`npm run docs:screenshots` fails on code that has not changed the pictures. Run 2026-12-05 on `4c125d02`'s `src/`
(testing-053's own app change set aside): 290 passed, 40 failed, 690 skipped. The 40 are 20 stills in two themes each:

- laptop, light and dark: `align-popover-moved`, `app-overview-with-model`, `cube-selected`, `hardware-screw-family`,
  `inspector-default-hidden`, `inspector-rounded-cube`, `library-hardware-section`, `library-kit-section`,
  `library-my-parts`, `library-rpi-section`, `phone-library-row`, `placement-snap-guides-still`, `select-body`,
  `sketch-trace-set-scale`, `split-sheet`, `split-sheet-manual-joints`, `text-label-placed`, `threads-inspector`,
  `user-library-project-only`
- phone, light and dark: `native-help-offline`

What the difference pictures showed: most laptop stills differ on the arrows of the Library panel's `<select>` controls,
some with further small text-sized patches; `sketch-trace-set-scale` and `native-help-offline` differ by several hundred
pixels. A still may change by 50 px since `2cb79c97` (2026-12-03), which recorded them. `@playwright/test` was 1.63.0
at that commit and is 1.64.1 now (pinned by `2934287a`). Not checked: whether that, or a different browser build, is
the cause.

testing-053 moved the move gizmo's shadow and re-recorded only the 21 stills that change pushed over the limit. Some of
the 40 above show the gizmo too, so re-recording them will also take in that shadow.

## Affected files

- `docs/screenshots/`
- `e2e/docs/support.js` if a rendering difference has to be pinned or masked

## Proposed fix

Run `npm run docs:screenshots`, compare expected and actual for each failure, and find what moved. If it is the browser
build, re-record with `npm run docs:screenshots:update` after looking at the new pictures. If a picture shows a
regression, fix or file it instead. Do not raise the 50-pixel limit without the pictures.

## Effort

S

## Testing

`npm run docs:screenshots` passes twice in a row. `e2e/docs-media.spec.js` (guards) stays green. No acceptance scenario
is affected unless `src/` changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Stale docs stills pass under the 1% pixel tolerance
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by docs-042
depends: []
status: done
---

**What shipped (2026-12-03).** More than the file proposed, because a pixel count alone was not enough:

- The tolerance is `STILL_TOLERANCE` in `e2e/docs/support.js`: `maxDiffPixels: 50` **and** `threshold: 0.05`.
  Playwright's default per-pixel `threshold` (0.2) does not see a disabled button on a dark toolbar: a reordered
  toolbar with a new **Hinge between** button counted 8 pixels. Every per-shot ratio override is gone.
- The noise had causes, now removed: wall-clock times and the header save chip's changing width (`pinVolatile`), four
  specs that called `toHaveScreenshot` directly and skipped the version pin, a random finger wobble before a box-select,
  and a `check()` race on a refused switch in `native-mcp.docs.js`. One override remains: `export-popover`, 250 px
  (152 px measured at the 0.2 threshold).
- About 260 of 376 stills were re-recorded. The changes were intended UI work that had piled up under the 1% ratio,
  checked by comparing old and new crops, with one exception, filed as `ui-167` (the open intent toggle lost its
  highlight). The camera turning during a box-select is filed as `ui-168`.
- The dev-server stills (`npm run docs:screenshots:dev`) are part of the check and were re-recorded too.

## Problem

`e2e/docs/support.js` allows `MAX_DIFF_PIXEL_RATIO = 0.01`, which is 12,960 pixels of a 1440x900 still. A whole new
control fits under that. Found by `docs-042`: `user-library-project-only.dark.png`, last recorded 2026-11-14, passed
through the view cube replacing the axis triad (`ui-158`) and the navigation pad gaining a button (`ui-163`) until
`core-098` pushed it over. Its light twin passed on 2026-12-03 with no **Hinge between** button and no Hinges section.
Other stills are likely stale in the same way.

## Affected files

`e2e/docs/support.js`, `docs/screenshots/`.

## Proposed fix

Re-record every still with `--update-snapshots=all` into the working tree, compare each with its committed version, and
keep the ones that differ visibly (revert the rest, which is antialiasing noise). Then measure that noise and, if it
allows, lower the ratio or set an absolute `maxDiffPixels` so one added button fails.

## Effort

M.

## Testing

`npm run docs:screenshots` passes twice in a row at the chosen tolerance. **Acceptance**: none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

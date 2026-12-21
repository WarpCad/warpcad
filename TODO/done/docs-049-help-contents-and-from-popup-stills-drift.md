---
title: The two Help stills no longer match the app's Contents titles and order
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-19 from the ui-192 run
depends: []
status: done
---

> **What shipped (2026-12-21).** No picture or code changed here: `ui-195` (`a7729ee7`, 2026-12-20) had already
> re-recorded all four stills. The cause was 13 new documentation pages (website tasks `docs-050` to `docs-064`), each
> listed in `docs/README.md`, which orders Help's Contents; the change was intended. `npm run docs:screenshots` passes
> both Help specs, and the stills `docs-042` named. The same run found two other stale stills, filed as `docs-050`.

> Filed 2026-12-19. The `ui-192` run saw four `npm run docs:screenshots` failures it did not cause.

## Problem

`help-contents-phone` and `help-from-popup` (`e2e/docs/help.docs.js:55` and `:72`; `docs-phone` and `docs-laptop`, light
and dark) differ from the committed stills: the Help Contents page titles and order in the app are not the ones in the
pictures. The cause is not verified. The 2026-12-18 `/run-todos` final run saw the same two specs fail alone, and
`docs-phone`/`docs-laptop` stills are only compared by `docs:screenshots` and `test:e2e:full`, so a normal pair run does
not show it.

## Affected files

- `e2e/docs/help.docs.js:55`, `:72`; `docs/screenshots/help-contents-phone*.png`, `help-from-popup*.png`
- `scripts/help-build.mjs` (orders the Contents list)

## Proposed fix

Find which commit changed the titles or order. If the change was intended, refresh the four pictures with
`npm run docs:screenshots:update` and look at them. If not, restore the order.

## Effort

S

## Testing

- `npm run docs:screenshots` passes for both specs.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `docs-042`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

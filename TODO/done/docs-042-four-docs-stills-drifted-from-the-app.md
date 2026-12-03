---
title: Four docs stills no longer match the app
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by core-098
depends: []
status: done
---

**What shipped (2026-12-03).** All four drifts were intended changes, so the baselines were re-recorded: the
Library's new **Hinges** section, the Help contents' new **Hinges** topic, and, in the dark
`user-library-project-only`, a baseline from 2026-11-14 that predated the view cube (`ui-158`), the new Split icon
(`ui-159`), the navigation pad's fold button (`ui-163`) and **Hinge between** (`core-098`). The light twin of that
still passed but lacked **Hinge between** and the Hinges section too, so it was re-recorded with it: eight files.
`npm run docs:screenshots` passes (330 passed, 690 skipped by viewport). Why stale stills passed is filed as
`docs-043`.

## Problem

`npm run docs:screenshots` fails seven tests on an untouched checkout of `43d00973`: `help-contents-phone` (light and
dark), `library-rpi-section` (light and dark), `library-my-parts` (light and dark) and `user-library-project-only`
(dark). Seen while running `core-098`; compared against a clean worktree of that commit.

## Affected files

`docs/screenshots/`, and the `e2e/docs/` specs that take these four stills.

## Proposed fix

Look at each diff. If the app's change was intended (the Library gained rows and the help gained topics), update the
baseline and look at the new picture. Otherwise file the regression.

## Effort

S.

## Testing

`npm run docs:screenshots` passes. **Acceptance**: none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

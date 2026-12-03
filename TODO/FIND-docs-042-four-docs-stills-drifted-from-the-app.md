---
title: Four docs stills no longer match the app
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by core-098
depends: []
status: open
---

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

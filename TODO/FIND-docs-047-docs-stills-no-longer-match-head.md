---
title: About 150 of the docs stills no longer match what HEAD renders
category: docs
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by ui-170
depends: []
status: open
---

## Problem

On 2026-12-13 `npm run docs:screenshots` failed on 156 files (78 stills, light and dark) with pixel differences only.
`ui-170` accounts for three of those stills (`hardware-bolt-fit`, `phone-plateau-selected`, `rpi-keepout`, re-recorded
with it): with baselines rendered from a clean HEAD (`1b7ed29a`) in a scratch worktree, adding `ui-170`'s change made
only those six files differ. The other 150 therefore drift without it. The cause has not been looked into. No test run
other than `npm run docs:screenshots` and `npm run test:e2e:full` compares the stills, so ordinary pair runs stay green.

## Affected files

- `docs/screenshots/`, `e2e/docs/*.docs.js`

## Proposed fix

1. Find what changed: compare a few drifted stills (`empty-scene`, `cube-selected`) old against new, and bisect if it is
   an app change rather than the rendering machine.
2. If the new render is right, run `npm run docs:screenshots:update`, look at the pictures and commit them. If it is a
   regression, fix that instead. Do not loosen the comparison threshold.

## Effort

M

## Testing

`npm run docs:screenshots` passes with no update flag. **Acceptance**: none. **Regression surface**: `docs-045`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

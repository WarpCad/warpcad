---
title: Two dev-only specs fail when the dev set runs in parallel, and it has no one-worker re-run
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-20 while landing io-057
depends: []
status: done
---

**What shipped** (2026-12-21). Both specs were fixed at their cause, so `scripts/e2e-dev.mjs` is unchanged (no
one-worker re-run). The volume `NaN`: a bolt is a composite, measured in the evaluation worker, and
`data-body-volume` is absent until the answer lands; the spec now waits for both volumes (reproduced on both
projects by delaying the worker's answer 3 s, green with the same delay after the fix). The missing switch was an
app bug: `startWebMcp` marked WebMCP present only after the lazily loaded tool registry arrived, so an early click on
**Assistant** opened the API key sheet (failed 3 of 5 dev runs before the fix). It now marks it present before the
import; a unit case and a `webmcp.e2e.js` case that holds the registry back cover it. After the fix: three dev runs
in a row on `chromium-phone` + `webkit-laptop` at 7 workers, 72 passed, 16 skipped, 0 failed each.

## Problem

`npm run test:e2e:dev` on `chromium-phone` + `webkit-laptop` with 7 workers fails on clean `main` (`81980078`),
idle machine:

- `library-remember-params.e2e.js:174`, both projects: both body volumes are `NaN` (`Expected: NaN, Received: NaN`).
  The spec reads `data-body-volume` once, without waiting for the kernel to have evaluated the bodies.
- `webmcp.e2e.js:181`, `chromium-phone`: `ai-webmcp-switch` is not found within 5 s.

Both pass when the two specs run alone (4/4 on clean `main`), and the whole dev set passes with
`WARPCAD_E2E_WORKERS=1` (70 passed, 16 skipped). `lane.mjs land check` judges the dev set and, unlike the pair,
it has no one-worker re-run to excuse a load failure, and the known-failure list was empty, so every landing on this
pair is refused.

## Affected files

- `e2e/library-remember-params.e2e.js`, `e2e/webmcp.e2e.js`
- `scripts/e2e-dev.mjs`

## Proposed fix

Make the two specs wait for what they read (poll the volumes until finite; find why the switch is late). If the
second cannot be fixed in the spec, give `e2e-dev.mjs` the same one-worker re-run of failed tests the rotation has.

## Effort

S

## Testing

`npm run test:e2e:dev` three times in a row on `chromium-phone` + `webkit-laptop`, all green with the default
workers. **Acceptance scenarios:** none. No control, no docs.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

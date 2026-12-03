---
title: The changed scope's related-tests command runs no tests and exits 0
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-03 by core-103
depends: []
status: open
---

## Problem

`.claude/commands/test.md`, "Scope", tells the `changed` scope to run `npm run test:unit -- related <changed src files>`.
`test:unit` is `vitest run`, so under Vitest 5.1.0 `related` is read as a file-name filter. Checked 2026-12-03:
`npm run test:unit -- related src/core/kernel/thread.js` prints `No test files found, exiting with code 0`. A `changed`
run that follows the file reports green with no related unit test run.

## Proposed fix

Spell it `npx vitest related --run --reporter=verbose --reporter=./scripts/test-progress/vitest.mjs <changed src files>`
(run for `thread.js` and `watertight.js`: 286 files, 7,176 tests), or add an npm script for it. Check that no other
command file or script uses the old spelling.

## Affected files

- `.claude/commands/test.md`, perhaps `package.json`

## Effort

S

## Testing

The documented command runs more than 0 test files for a changed source file, and the progress reporters record the
run as partial. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

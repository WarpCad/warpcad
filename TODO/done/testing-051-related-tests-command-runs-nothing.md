---
title: The changed scope's related-tests command runs no tests and exits 0
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-03 by core-103
depends: []
status: done
---

**What shipped.** `.claude/commands/test.md` now says `npx vitest related --run <changed src files>`, without the two
`--reporter` flags proposed below: `vitest.config.js` already loads the progress reporter, and its failures-only console
view is far shorter than `verbose` over hundreds of files. It also says that a run with no test files is never reported
`green`. No npm script was added, and no other command file or script used the old spelling.
`scripts/related-tests-command.spec.js` guards the spelling. Checked 2026-12-05: for `thread.js` and `watertight.js` the
documented command ran 283 test files (7,179 tests, all passed), stored as `partial`. The old spelling by then ran
only the new guard spec, whose file name contains `related`, which is the same file-name filter at work.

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

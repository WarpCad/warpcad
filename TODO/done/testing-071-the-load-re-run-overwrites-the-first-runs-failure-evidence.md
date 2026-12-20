---
title: The e2e load re-run overwrites the first run's failure report and traces
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-20).** A red pair run copies its report to `test-report-first-run/` and its results to
> `test-results-first-run/` before the one-worker re-run. The report copy is **not** inside
> `test-report-for-coding-agents/`: the agent reporter removes that whole folder when a run starts. The whole result
> folder is copied, not only the failed tests' folders. No trace is recorded by default (`playwright.config.js` sets
> none), so `_e2e-rerun.json` (`firstRun`, `evidence`) and the console name each passed-alone test's folder, with its
> `trace.zip` only when the run passed `--trace` (Q268 in `TODO/OWNER.md`). `test:e2e:full` is
> `e2e-rotate.mjs --full`: load scaling and the wait, no pair, rotation or re-run. Driven with a throwaway spec that
> failed once on each engine of the pair.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`testing-068` follows a red pair run with one re-run of the failed tests (`scripts/e2e-rotate.mjs:139-155`,
`--last-failed --workers=1`). The re-run is a second `playwright test` with the same configuration, so:

- Playwright clears `test-results/` when a run starts. The first run's traces, screenshots and snapshot diffs are gone,
  for every failed test.
- The agent reporter writes one file (`singleReportFile: true`, `playwright.config.js:181-199`), so
  `test-report-for-coding-agents/` now describes the re-run. A test that failed and then "passed alone" has no failure
  text anywhere.

The stored result is deliberately the first run's (`WARPCAD_E2E_RERUN` stops the progress reporter), so the run stays
red and `stamp attest` names those tests for a `Known-failures:` trailer, but the reason each one failed has been
deleted. The tests this is meant to help with are the ones that need the trace: `testing-069` and `testing-070` are
both open because a load-sensitive failure could not be explained from what was left.

Confirmed by reading the script and the config; the wipe is Playwright's documented start-of-run behaviour and was not
re-observed here (no e2e run was allowed during the audit).

Related, for the same task to decide: `npm run test:e2e:full` is plain `playwright test` (`package.json:31`), so the
nine-project run that gates a push gets neither the load scaling nor the wait, and it is the run most likely to share
the machine with a `/run-todos` batch.

## Affected files

- `scripts/e2e-rotate.mjs:139-155` (`rerunFailed`), `scripts/e2e-load.mjs`, `scripts/e2e-dev.mjs`
- `playwright.config.js:175-199`, `package.json:31`
- `.claude/commands/test.md` (where to read a failure)

## Proposed fix

- Before the re-run, move the first run's evidence aside: copy `test-report-for-coding-agents/` to
  `test-report-for-coding-agents/first-run/` and the failed tests' folders under `test-results/` to
  `test-results-first-run/` (gitignored), and print both paths. A different `--output` for the re-run is not an option:
  `--last-failed` reads `.last-run.json` from the output folder.
- Name each "passed alone" test with the path of its first-run trace in `_e2e-rerun.json` and on the console.
- Route `test:e2e:full` through the same `planWorkers` (a small `scripts/e2e-full.mjs`, or a `--full` flag on
  `e2e-rotate.mjs` that skips the pair and the rotation), keeping `--workers` as the override.

## Effort

S

## Testing

- Unit: `scripts/e2e-rotate.spec.js`: with a fake spawn and a temp folder, the first run's report and result folders
  exist under their first-run names after a re-run, and `_e2e-rerun.json` points at them; `--full` plans workers and
  never writes the rotation index.
- No app code and no UI: Interaction model and Documentation do not apply (`.claude/commands/test.md` gains two lines).
- **Acceptance scenarios:** none. **Closed findings to re-run:** `testing-068`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

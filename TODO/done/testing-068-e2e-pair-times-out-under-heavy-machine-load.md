---
title: The e2e pair times out in dozens of specs while the machine is under heavy load
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found in the run-todos run of ai-066
depends: []
status: done
---


> **What shipped (2026-12-18).** `scripts/e2e-load.mjs` (new) scales the pair run to the machine: workers = min(half the CPUs, max(1, floor(CPUs - 1-minute load))); at a load of the CPU count or more it first waits up to 120 s (`E2E_LOAD_WAIT_S`, 0 = no wait), then runs one worker. The first output line says so. The count travels in `WARPCAD_E2E_WORKERS`, which `playwright.config.js` reads (still the one place that sets `workers`); `--workers`/`-j` wins. The 30 s timeout is unchanged. A red run is followed by one re-run of its failed tests (`--last-failed --workers=1`, at most 100): they are reported as "passed alone", and the run stays red because the progress reporter does not store the re-run (`WARPCAD_E2E_RERUN`). `scripts/e2e-dev.mjs` uses the same plan. The pre-push gate is untouched. At a synthetic load of 36 on 14 CPUs one worker still produced assertion failures in fast-drag specs (not 30 s timeouts), filed as a note in the commit.

## Problem

On 2026-12-17, while other work kept the machine's load average at 28 to 35, `npm run test:e2e:headless` on the pair
chromium-tablet + webkit-laptop failed twice with 30 s timeouts in specs that have nothing to do with each other:

| Run | Failed | Specs |
|---|---|---|
| 1 | 23 | `hinges`, `print-prep`, `sketch-primitive`, `webgl-depth-translucency`, `history-apply-hover`, `webmcp`, two storybook light-theme tests |
| 2 | 6 | `snap-align-operation`, `sketch-reference-image`, `sketch-primitive` |

No test failed in both runs. Run alone on the same pair with one worker, the first set passed 122 of 122 and the second
100 of 100. Run again at a load of about 3, the whole pair passed (1,629 passed, 0 failed, 401 s, against 1,033 s in
run 1).

`testing-063` and `testing-064` are single tests that fail under load. This is the whole suite: the pair's worker count
is not scaled to the machine, so a busy machine turns the 30 s test timeout into the failure.

## Proposed fix

Make the pair runner (`scripts/e2e-rotate.mjs`) read the load average before it starts and lower `--workers` (or wait)
when the load is high, and say so in its first line. Do not raise the test timeout: a hung test would then take longer
to report. If a run still has failures that pass alone, have the runner re-run only those files once with one worker and
report them as "passed alone" without storing the run as green.

## Affected files

- `scripts/e2e-rotate.mjs`
- `playwright.config.js` (the worker count)

## Effort

S

## Testing

- A unit spec for the worker-count choice from a load average (idle, busy, very busy; fewer cores than workers).
- A run at a load of 20 or more finishes with the failures it has, none of them 30 s timeouts.
- **Acceptance** — none (test infrastructure only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

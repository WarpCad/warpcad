---
title: The mcp-merge "file broken on disk is refused by name on Reload" spec fails under load
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found in the 2026-12-18 overnight run-todos run
depends: []
status: done
---

> **What shipped (2026-12-19).** The refusal-text assertion in that one test has an explicit 30 s limit
> (`SLOW_MACHINE_TIMEOUT_MS` in the spec). There is no separate wait for the `Opening …` label: it needs the same
> longer limit, and the refusal text is already the state that ends the load. `SaveStatus.vue` is unchanged.
> Natural and synthetic load did not reproduce the failure (20 of 20 passed before the change). A temporary stall
> of the page's paint wait (7 s) did: `Received: "Opening bracket.warpcad…"` after 5000 ms, and the same stall
> passed with the change. The single sighting of `File changed on disk — Reload` was not reproduced.

## Problem

`e2e/mcp-merge.e2e.js`, test "a file broken on disk is refused by name on Reload, and the project is left alone",
failed in four task runs on 2026-12-18 and passed every time it was run alone:

| Run | Load | Failing assertion |
|---|---|---|
| core-124 | pair run while other work loaded the machine | the `save-status` `aria-label` match after clicking `disk-change-reload` (line 372 then) |
| ui-187 | pair run while other work loaded the machine | same |
| core-126 | pair run while other work loaded the machine | same |
| testing-068 | synthetic load of 36 on 14 CPUs | the same `aria-label` match (line 359 in that run's numbering) |

What the assertion saw was not the named-file refusal (`Couldn't open bracket.warpcad: line 2 is not valid JSON…`).
The chip's text was still `Opening bracket.warpcad…`, or, in one sighting, `File changed on disk — Reload`.
The assertion expects `^Couldn't open bracket\.warpcad: line 2 is not valid JSON`. A re-run of the failed test alone
(the runner's one-worker re-run) passed each time.

## Likely cause

Read from the code, not reproduced. Clicking `disk-change-reload` goes through `persistence.js` (`Opening <name>…`
is announced by `announced()` at about line 590, the refusal text is set at about line 867 or 986). The
`save-status` chip shows the load label first and the error only once the read, parse and `loadText` have finished.
Playwright's `toHaveAttribute` retries only up to the expect timeout (5 s by default), and a busy machine can hold
the worker's read-and-parse of the half-written file, plus the chip's re-render, past that. The `File changed on disk`
text means the dialog's own re-check (the focus handler, with its debounce) can also still be in flight when the click
lands. So the assertion races the file-watch debounce and the opening state, with only the default expect timeout
between them.

## Proposed fix

Wait for the state the assertion needs, not a timer. After `focusBack`, the spec already waits for `disk-change-reason`
before clicking Reload. Before the chip assertion, also wait until the `Opening …` label is gone (the chip's
`data-loading` or label state, whichever `SaveStatus.vue` exposes), then assert the refusal text, with an explicit
`{ timeout }` taken from a shared constant for slow machines if the wait cannot be expressed as a state. Keep the
assertion on the exact refusal text: it is the behaviour under test. Do not add `waitForTimeout`.

## Affected files

- `e2e/mcp-merge.e2e.js` (only the one test)
- `src/components/display/SaveStatus.vue` only if it exposes no attribute that says a load is in progress

## Effort

S

## Testing

- The spec passes 20 times in a row on the pair that failed (`--repeat-each=20`, one project at a time).
- It passes under load too: run it with other work keeping the 1-minute load near the CPU count, the way
  `testing-068` did (`E2E_LOAD`-style synthetic load, never a bare `--reporter`).
- **Acceptance** — none (test only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

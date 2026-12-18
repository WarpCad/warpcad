---
title: The multi-part cutter's pending-line spec fails under load
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found in the run-todos re-run of core-115
depends: []
status: done
---

## Problem

`src/components/viewport/OperationsToolbar.spec.js`, "Subtract with a multi-part cutter shows a pending line, holds the
buttons, then lands and selects the result", failed once in a full unit run on 2026-12-14 at line 1677: the
`operation-pending` element still existed after `answerLast()` and one `setTimeout(0)`.

It then passed 5 of 5 alone and in a second full run (12,523 passed, 0 failed). The load average was about 10.

**Hypothesis, not confirmed.** `documentStore` packs each operand with `packGeometryInSlices`, which yields to the event
loop when a slice runs over its time budget. Under load it may yield, so the boolean job is not yet posted when the test
answers the last message the fake worker holds. `answerLast()` would throw with no message at all, so this needs an earlier
message to be in the queue; check that first.

## Proposed fix

Confirm the cause (for example by making every slice yield). Then have the test wait for the state it needs (the boolean
job posted, then the pending line gone) instead of counting one timer turn. Keep every assertion. `testing-061` is the same
pattern in the share-link specs.

## Affected files

- `src/components/viewport/OperationsToolbar.spec.js`

## Effort

S

## Testing

- The test passes with every slice forced to yield, and fails there before the change.
- It passes 20 runs in a row, and in a full unit run.
- **Acceptance** — none (test only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

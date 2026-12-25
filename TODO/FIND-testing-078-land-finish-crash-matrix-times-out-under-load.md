---
title: Give the land-finish crash matrix enough time to pass on a loaded machine
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `core-159`)
depends: []
status: open
---

## Problem

`scripts/agents/landing.spec.js`, "a crash at every step of land finish" (ten cases, each building a lane workspace and
running the CLI twice as child processes), has Vitest's default 5 s limit. With several lanes running, a case exceeds it.
It turned the `io-066` landing run red once, and it failed `core-158` in lane a3 on both of its runs (load 14 to 92),
though that task's own change was green. A red stage costs the lane its one attempt while it holds the landing turn.

## Affected files

- `scripts/agents/landing.spec.js` (the crash-matrix `describe` blocks)

## Proposed fix

Give the matrix `describe` blocks (this one and the website one beside it) a longer timeout, say 30 s. Change no
assertion. Check whether other specs in `scripts/agents/` that start child processes need the same.

## Testing

- **Unit:** the matrix passes while the machine is busy (run it beside another full unit run), and a case that hangs
  still fails.
- **Acceptance scenarios that could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

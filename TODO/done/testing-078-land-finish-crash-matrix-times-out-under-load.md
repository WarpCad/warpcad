---
title: Give the land-finish crash matrix enough time to pass on a loaded machine
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `core-159`)
depends: []
status: done
---

**What shipped (2026-12-25).** `claims`, `landing`, `landing-site` and `lanes` specs in `scripts/agents/` have a
file-level limit of 30 s for tests and hooks (the whole file, not only the two matrix blocks), are listed in
`scripts/heavySpecTimeouts.spec.js`, and kill a CLI child that runs for 30 s, since a synchronous child blocks the
worker where Vitest's limit cannot stop it. The thin-walled tube in `solveModal.spec.js` is half the size
(15 × 10 × 8 cells); its limit and assertions are unchanged.

| Slowest case, ms | quiet (load 7-9) before | quiet after | loaded before (load 10-34) | loaded after (load 20-23) |
|---|---|---|---|---|
| `claims` | 1737 | 1766 | 3607 | 3522 |
| `landing` | 1857 | 2161 | 6074, four cases over the 5 s limit | 6306 |
| `landing-site` | 2231 | 2258 | 6497 | 6295 |
| `lanes` | 1092 | 1031 | 3403 | 3918 |
| thin-walled tube | 69489 | 5930 | 104134 | 7234 |

Slowest hook after: 1.5 s quiet, 4.4 s loaded. Temporary hanging tests all failed at 30 s (a never-settling promise in
each spec, a hook, and `land begin --wait` against a held turn), then were removed. All of `vitest run scripts`
(791 tests) also passed at load 42.

Acceptance scenarios: none applies (test-only change).

## Scope added while building (2026-12-25)

- Cases outside the crash matrix timed out too (`lands a task as one commit`, `resumes a landing whose session died
  after the squash`), so the limit covers every case in each spec that starts child processes.
- `src/core/analysis/fem/solveModal.spec.js`, the thin-walled tube (`perf-012`), hit its 120 s limit three times. It is
  part of this task.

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

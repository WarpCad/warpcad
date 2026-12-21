---
title: roadmap:check rejects the lane placeholder ids that land check runs it on
category: build
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-21 from the docs-049 run
depends: []
status: done
---

> Filed 2026-12-21 while landing `docs-049`, which filed a new finding from a lane.

## Problem

`.claude/commands/fix-todo.md` ("In a lane") has a new task written as `<category>-NEW-1` until `lane.mjs numbers`
replaces it, after `land check` passes. `land check` runs `npm run roadmap:check`, and `staleCounts` in
`scripts/roadmap-waits.mjs` matches ids with `[a-z]+-\d+[a-z]?`, so a placeholder row is not counted: with one new ready
finding it reports "summary says 6 queued, Next up has 5 ready rows". The lane that hits it has to take its numbers
before `land check`.

## Affected files

- `scripts/roadmap-waits.mjs` and its spec

## Proposed fix

Let both id patterns also match `[a-z]+-NEW-\d+`.

## Effort

S

## Testing

- A unit case in the script's spec: a roadmap with a placeholder row (category, then `-NEW-1`) in Next up and Findings has no stale counts.
- **Acceptance scenarios:** none. **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

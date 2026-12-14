---
title: Let a switched-off cut pass through when its cutting body is switched off too
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found while fixing ai-060
depends: []
status: done
---

Shipped as proposed: the pass-through of a row switched off by its own condition ignores the consumed
bodies a condition also left out (`ingest`'s `isLeftOut`). Also corrected: the `set_condition` tool text
(and its generated reference), which warned against this, and one sentence in `docs/variables.md`.

## Problem

Putting the same condition on a cutting body **and** on its Subtract step breaks every later step in the chain once the
condition stops holding: `needs <the cut>, which only exists when …`. The cut cannot pass its base through, because
folding it as identity still resolves every `consumes` id and the switched-off cutter was never built
(`src/core/document.js`, `ingest` with `passThrough`). Conditioning the Subtract step alone works.

## Repro

A case, two cutters, `cut-4 = case − A`, `cut-3 = cut-4 − B`. Condition `A` and `cut-4` on `piModel in [4]`, then set
`piModel` to 3: `set_variable` is refused because `cut-3` would break.

## Affected files

- `src/core/document.js` (`ingest`, `foldActiveRows`)
- `src/core/condition.spec.js`

## Proposed fix

When a row is left out by its own condition, ignore consumed ids that a condition also left out; pass the base through.
Rows that are broken (not inactive) keep today's behaviour.

## Effort

S

## Testing

Unit: the repro keeps one body and no broken row at both values; a switched-off base still leaves the cut out.
No UI surface changes. **Acceptance**: scenarios 15 and 33.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

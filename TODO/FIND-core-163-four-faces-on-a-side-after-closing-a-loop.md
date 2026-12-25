---
title: Close the four-face side left by inserting a corner in seed 31337's group 362
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table (filed 2026-12-25 by `core-161`)
depends: []
status: open
---

## Problem

One STL union of overlapping parts, out of 7,500 random groups, still writes 2 unmatched sides, before and after
`core-161`. `openEdgesOf` reads 1, so `check_printability` reports it. `closeLeftoverLoops` inserts a corner that
leaves four faces on one side 1.04 weld tolerances long. Running `releasePinchedEdges` again does not help. That one of
the folded faces is a triangle is a suspicion about why, not traced.

## Reproduction

Use the script in [`core-161`](done/core-161-leftover-open-sides-in-two-overlap-groups.md) with `seed=31337`, the
filter `[362]` and the loop bound 363. Measured 2026-12-25.

## Affected files

- `src/core/kernel/watertight.js` and its specs

## Proposed fix

Compare the polygons before and after `closeLeftoverLoops`, find the four faces on the side, and take the inserted
corner back off the ones it only sits near. Move no corner further than the existing limits allow.

## Testing

- **Unit:** group 362 writes 0 unmatched sides and `openEdgesOf` reads 0, volume unchanged within 0.1 %.
- **Regression:** `src/core/kernel/watertightOverlaps.spec.js`, and the `io-004`, `core-088`, `core-089`, `core-149` and
  `core-151` shapes stay closed.
- **Acceptance scenarios that could break:** 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

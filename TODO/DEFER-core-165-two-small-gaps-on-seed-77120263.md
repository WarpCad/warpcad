---
title: Close the two small gaps left on seed 77120263 (a reversed sliver pair and a four-triangle side)
category: core
kind: finding
priority: low
model: opus
milestone: deferred 2026-12-25 (parked until a real model hits one, OWNER.md Q311), was none — Findings table
depends: []
status: deferred
---

## Problem

Two groups of overlapping parts, both from seed 77120263, write a small gap, before and after `core-163`. Each file has
2 unmatched sides and `openEdgesOf` reads 1, so the printability check reports them. Over five seeds of 2,500 random
groups each, these are the 2 of 12,500 that still do.

1. **Case 1044, STL union.** Two exactly reversed triangles, `[548,417,415]` and `[548,415,417]`, stay on a side 1,279
   weld tolerances long. They are 1.084 welds wide and `foldedSliverPair` accepts up to 1. They first appear after
   `releasePinchedEdges` shortens two reversed quads. Allowing the strip's 2-weld width there is untested.
2. **Case 477, one colour shell.** The shell is closed until `cleanFlatFaces` runs, which leaves four triangles on side
   37-40 (36 welds long). Not traced inside that pass.

## Reproduction

Use the script in [`core-161`](done/core-161-leftover-open-sides-in-two-overlap-groups.md) with `seed=77120263`, the
filter `[477,1044]` and the loop bound 1045 (478 for case 477 alone). Measured 2026-12-25.

## Affected files

- `src/core/kernel/watertight.js` and its specs

## Proposed fix

For case 1044, try the 2-weld width of the folded strip in `foldedSliverPair`, and run the sweep again. For case 477,
compare the polygons before and after `cleanFlatFaces` and find the step that leaves the four triangles. Move no corner
further than the existing limits allow.

## Testing

- **Unit:** both cases write 0 unmatched sides and `openEdgesOf` reads 0, volume unchanged within 0.1 %.
- **Regression:** `src/core/kernel/watertightOverlaps.spec.js`, and the `io-004`, `core-088`, `core-089`, `core-149` and
  `core-151` shapes stay closed.
- **Acceptance scenarios that could break:** 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

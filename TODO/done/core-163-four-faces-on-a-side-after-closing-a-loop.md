---
title: Close the four-face side left by inserting a corner in seed 31337's group 362
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table (filed 2026-12-25 by `core-161`)
depends: []
status: done
---

**What shipped (2026-12-25).** Group 362 writes a closed STL union. `closeLeftoverLoops` is right to insert the corner
(about 1.04 welds from another), which leaves four faces on the short side. One is a triangle lying as a strip along two
sides of a neighbour, which `foldedStrip` (`core-159`) should join. It did not, for two reasons: it wanted the strip's
middle corner more than 1 weld clear of both ends (0.76 in this group), a clearance that matters only where a new side is
made, and after closing, `releasePinchedEdges` ran again only if the second `cleanFlatFaces` changed something. Now
`foldedStrip` uses `alongSide`, and `cleanAndClose` always runs the release after a gap was closed. No new pass, no wider
tolerance, no corner moves. Case 1815 of seed 4242025 (a colour shell) has the same cause, needs both changes, and is
closed too. Two groups of seed 77120263 are still open, filed as
[`core-165`](../DEFER-core-165-two-small-gaps-on-seed-77120263.md) (parked).

## Problem

One STL union of overlapping parts, out of 7,500 random groups, still writes 2 unmatched sides, before and after
`core-161`. `openEdgesOf` reads 1, so `check_printability` reports it. `closeLeftoverLoops` inserts a corner that
leaves four faces on one side 1.04 weld tolerances long. Running `releasePinchedEdges` again did not help, because of the
endpoint clearance alone (traced while fixing it): one of the folded faces is a triangle whose middle corner is 0.76
weld tolerances from an end.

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

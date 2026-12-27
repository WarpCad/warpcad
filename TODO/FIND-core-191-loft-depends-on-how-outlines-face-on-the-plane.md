---
title: A Loft's shape still depends on which way both outlines face on the plane
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-178)
depends: [core-178]
status: open
---

## Problem

Turning both outlines of a Loft together, or mirroring both in a slanting line, can give a different solid. Of 600 random
pairs with different corner counts, 546 changed when both outlines were turned 90 degrees and 420 under a slanting mirror line
(measured while building `core-178`). Mirroring left to right or top to bottom is now exact.

The same cause shows in 2 of 500 tapered Ls drawn turned about 127 degrees, where `jointBetween` takes a drawn turn for
a slip to another corner.

## Affected files

- `src/sketch/resample.js` (`startCandidates`, `jointBetween`), `resample.spec.js`

## Proposed fix

Choose the bottom start from the outline's own shape instead of the plane's X axis, keeping the airfoil trailing-edge
rule. Saved Lofts would change again, so measure how many before building it.

## Testing

- **Unit:** pairs turned by 90 degrees and by an odd angle give the same solid, turned.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-168`, `core-178`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

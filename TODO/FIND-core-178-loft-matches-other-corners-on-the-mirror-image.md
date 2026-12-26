---
title: A mirrored Loft can be matched at different corners from the original
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: []
status: open
---

## Problem

In 40 of 300 random pairs of outlines, `loftRings` matched different corners on the mirror image than on the original, so the two solids are not mirror images. Near `core-173` (the starting corner slipping under Twist); do them together if it helps.

**After `core-172` (2026-12-26):** not fixed. Plain outlines are unchanged (34 of 600 random pairs differ in volume when
mirrored). Pairs with extra points on straight sides improved from 516 to 84 of 600.

**After `core-173` (2026-12-26):** still open, partly better. Of 600 random equal-count pairs with a random Twist, 62 are
not mirror images, down from 122.

## Affected files

- `src/sketch/resample.js` (`loftRings`, `rotateToMatch`) and `resample.spec.js`

## Proposed fix

Make the choice of starting corner independent of handedness.

## Testing

- **Unit:** the random mirrored pairs give mirrored rings.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

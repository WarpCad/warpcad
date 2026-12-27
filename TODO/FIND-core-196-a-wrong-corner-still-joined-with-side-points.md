---
title: A few Lofts with side points still join a wrong corner
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-180). Parked 2026-12-27 (filing bar): about 10 of 2,800 random Lofts
depends: [core-180]
status: deferred
---

## Problem

With the same number of points and of real corners on two slices, a few random Lofts with side points still join a
wrong corner: about 10 of 2,800 plain, 14 with the upper outline drawn turned and 34 with a typed Twist. Among them are
18 twisted Lofts (and 1 with three slices) that `core-180` left farther from the right volume than before: the
corner-matched walls appear to cross, so the pair falls back to joining by distance. In a separate run of 8,000 twisted
pairs, crossing walls went from 39 to 10, 8 of them new.

## Affected files

- `src/sketch/resample.js` (`jointBetween`, `cornersMeet`, `chooseLoftPlan`), `src/sketch/loftWalls.js`

## Proposed fix

First sort the remaining cases by cause (the crossing test refusing the pair, or the start and turn chosen wrongly).
For a pair that falls back, try the next best corner turn before joining by distance.

## Effort

M

## Testing

- **Unit:** one fixed case of each cause found, with its volume to 1e-6 mm3 and a closed solid.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-173`, `core-180`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

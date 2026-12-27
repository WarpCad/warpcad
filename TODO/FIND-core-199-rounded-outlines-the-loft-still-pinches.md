---
title: Some rounded outlines with a side point still pinch a Loft
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-181). Parked 2026-12-27 (filing bar): a share of random rounded outlines, median 1.9 % of volume
depends: [core-181]
status: deferred
---

## Problem

`core-181` mends a rounded outline only against a neighbour whose sides and arcs run the same way. What remains, measured
on 400 random Lofts per case (a miss is a volume that differs from the same Loft without the side points):

- Sides that are not parallel: rounded trapezoids miss 132 of 400 (median 1.9 %, largest 10.8 %), rounded random
  polygons 98 of 400 (largest 15.6 %). Mending them by a looser rule also changed D sections.
- Different chord counts per corner: 53 of 400 (median 0.9 %).
- Coordinates typed to 0.1 mm: only 85 of 500 are right with 8 chords per corner and 361 of 500 with 2. Coordinates to
  0.01 mm or finer were right in 500 of 500.

## Affected files

- `src/sketch/resample.js` (`sidesRunAlike`, `withRoundedSides`, `ALIKE_WARP`) and `resample.spec.js`

## Proposed fix

Find the arcs themselves (runs of steps turning evenly between two tangent sides) and compare sides only, without
changing D sections, aerofoils or flat-bottomed sections.

## Effort

M

## Testing

- **Unit:** one fixed case of each kind above against the same Loft without the point; D sections and aerofoils unchanged.
- **E2E spec:** none unless what is drawn changes.
- **Viewports and engines:** unit only.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-180`, `core-181`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

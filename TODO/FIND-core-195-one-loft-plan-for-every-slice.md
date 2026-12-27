---
title: One Loft plan serves every slice, so a slice with another number of corners can cancel a mend
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-180)
depends: [core-180]
status: open
---

## Problem

A Loft has one matching plan for all its slices. With three slices where one has another number of real corners, the
corners-only matching can be refused for the whole Loft, and the pair that does have equal corners stays matched by
every point: a corner joined to a side point, as before `core-180`. Measured on random shapes: 227 of 2,000 such Lofts,
a median of 2 % off the volume without the side points, at most 22 %.

## Affected files

- `src/sketch/resample.js` (`chooseLoftPlan`, `cornersMeet`, `planLoft`) and `resample.spec.js`

## Proposed fix

Judge the side points per neighbouring pair, so the pair with equal corners is matched on corners whatever the third
slice is. Ring length and station order are shared by all slices, so this needs design. Compare old and new rings as
`core-180` did, and report how many saved Lofts would change.

## Effort

M

## Testing

- **Unit:** three slices, two with a side point on different sides and one with another number of corners: the equal
  pair has the volume it has without the points (tolerance 1e-6 mm3); closed solid; no drawn point lost.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-172`, `core-180`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

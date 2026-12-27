---
title: A wing cut at 555 mm writes one STL side shared by four faces
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-177)
depends: [core-177]
status: open
---

## Problem

Bisect the 64-slice, 630 mm wing of `src/core/kernel/splitWing.spec.js` across Z at 555 mm. The written STL of the
lower piece has one side shared by four faces: a zero-width needle face and its exact reverse. The kernel counts no
open edge and Export accepts it, but a slicer that counts strictly may report it. It was there before `core-177`.

## Affected files

- `src/core/kernel/watertight.js` (`joinFlattenedFaces`)

## Proposed fix

`joinFlattenedFaces` skips a needle whose neighbour already has one of the needle's corners. Remove the needle and its
reverse as a pair.

## Effort

S

## Testing

- **Unit:** the 555 mm cut's STL has every side walked exactly once each way (`splitWing.spec.js` has the case; it
  checks closure and volume only, so add the strict count). `bench/watertight-equivalence.mjs` is unchanged on shapes without a needle.
- **Acceptance scenarios this could break:** 11, 17.
- **Viewports and engines:** unit only.
- **Documentation:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

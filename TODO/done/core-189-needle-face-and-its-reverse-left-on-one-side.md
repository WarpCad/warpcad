---
title: A wing cut at 555 mm writes one STL side shared by four faces
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-177)
depends: [core-177]
status: done
---

**Shipped 2026-12-27. The cause below was wrong.** At the 555 mm cut there is one needle, not a needle and its
reverse. The "reverse" is the end of the five-cornered face beside it, a strip about 0.9 of the snap width wide that the
needle is folded back on. `joinFlattenedFaces` skipped the needle because that neighbour already had its middle corner;
the serializer then dropped the needle and its own T-junction pass put the corner into the neighbour a second time,
giving four triangles on one side. The polygons balance, so the kernel counted 0. It now joins anyway and cuts the
result at the repeated corner, so a side walked out and straight back cancels. A neighbour without that corner is still
taken first, a join that would move the bounding box is refused, and an exact reverse pair goes together. The 71 mm cut
had the same fault. At 555 mm the raw cut, before any repair, leaves the two cap areas 1.2e-5 mm² apart, so that one
check uses 4 digits. Found on the way and filed: [`core-207`](../FIND-core-207-written-stl-open-where-the-kernel-counts-none.md),
[`core-208`](../FIND-core-208-wing-split-open-at-some-heights.md) and
[`core-209`](../FIND-core-209-tilted-unions-and-subtractions-write-bad-sides.md). No slicer was run.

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

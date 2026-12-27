---
title: A mirrored Loft can be matched at different corners from the original
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: []
status: done
---

**What shipped (2026-12-27).** A Loft of mirrored outlines (Twist negated) is now the mirror image of the original,
left to right or top to bottom. The bottom outline's start is chosen from the ends of its farthest +X and -X sides, the
one whose walls carry the outline sideways least. "Mirrored" here means outlines drawn mirrored: the app's Mirror
reflects the finished body and was always exact. Saved Lofts between irregular outlines change shape
(`TODO/OWNER.md` Q326). Not closed by this: a Loft still depends on which way both outlines face (`core-191`),
symmetric pairs can lean (`core-192`), and three slices differ by at most 0.0094 % of volume. Details:
`docs/decisions/geometry-kernel.md`, "Where the bottom outline starts".

The landing also gave `splitWing.spec.js` (`core-177`) a 30 s limit. Its cases take up to 2 s alone and went past the default
5 s in two full runs beside other lanes, a different case each time; the Loft matching itself takes the same time as before.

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

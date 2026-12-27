---
title: A Loft's shape still depends on which way both outlines face on the plane
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-178)
depends: [core-178]
status: done
---

**What shipped (2026-12-27).** A Loft between irregular outlines, or with a sharp-ended wing section at the bottom, is
now the same solid whichever way both outlines face on the plane. The bottom polygon is tried from every corner of its
convex hull, a wing section starts at its own trailing edge, a start whose walls cross is passed over when another's do
not, and "no turn fits" keeps the start. Circles, ellipses, rounded rectangles, regular polygons of five or more corners
and outlines of more than 14 hull corners keep the old rule (`core-212`), as do some three-slice Lofts with small
Twists. Details: `docs/decisions/geometry-kernel.md`, "Facing on the plane".

Two things measured by script and worth knowing. Of 1,500 tapered Ls drawn turned, 530 changed, 302 of which had not
depended on facing at the 120 angles tried; 301 of those 302 already ran through themselves, and one was sound (about
24.6 x 28.1 x 7.4 mm with a 0.7 copy turned -118 degrees, 1455 to 1329 mm3, sound both ways). And three-slice Lofts with
small Twists can still depend on facing, by at most 7.6 % (142 % before); other multi-slice cases by at most 0.034 %.

**For the release notes** (`CHANGELOG.md` is generated from commit subjects): "A Loft between irregular outlines is now
the same solid whichever way you draw both outlines facing. Some saved Lofts change shape when opened." The owner is
asked in `TODO/OWNER.md` Q337.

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

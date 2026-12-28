---
title: A hole cut through a twisted sketch leaves more nearly coincident points than before
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-179). Parked 2026-12-27 (filing bar): a rate from random holes; no slicer was tried
depends: [core-179]
status: deferred
---

## Problem

Since `core-179` a long wall of a twisted sketch has a point at its middle. Over 300 random holes cut through twisted
sketches at Normal, a reader that merges points within 10 um sees open edges in 64 files, up from 31; within 1 um,
in 10, up from 2 (measured 2026-12-26). With exact points 2 of 550 are open, against 1 of 600 before. No slicer was
tried. CuraEngine welds within 30 um (`docs/decisions/geometry-kernel.md`), so it may be affected.

Since [`core-190`](done/core-190-other-booleans-still-use-the-faulty-merge.md) (2026-12-28): no change on two sets of 300 holes (593 of 600 cuts bit-identical); the 64 in 300 above could not be reproduced, as its generator was not kept.

## Affected files

- `src/core/kernel/watertight.js` and the booleans that feed it
- `src/core/kernel/twist.js`

## Proposed fix

Measure first whether a slicer reports these. If it does, merge near-coincident points in the export repair, or route
these booleans through `retessellate.js` (`core-190`) and count again.

**A lead from `core-193` (untested here).** Helical gears and twisted sketches still turn a round bore on the axis,
whose walls can then lie within a degree of dozens of others, and a boolean splits such walls badly. Worms stopped
turning theirs (`buildTwist`'s `thread` option) and far fewer cuts through them came out open. Not turning the bore here
might help; count it on the same holes.

## Effort

M

## Testing

- **Unit:** a fixed set of holes through twisted sketches stays closed when points within 10 um are merged, more often
  than today.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Acceptance scenarios this could break:** 9, 11.
- **Documentation:** `docs/decisions/geometry-kernel.md`, "Twisted extrude walls".

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

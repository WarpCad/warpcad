---
title: A Fillet or Chamfer silently removes or fills a small upright step inside its radius
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-187)
depends: [core-187]
status: open
---

## Problem

`assertPrismaticBand` (`src/core/kernel/fillet.js`) lets the section at the face differ from the section at the cut
plane by 1 % of its area. An upright step smaller than that, inside the radius, has no sloped polygon, so
`assertWallsFollowSweep` (`core-187`) does not look at it. The sweep replaces the band with the lower section.

Measured 2026-12-27, the same before and after `core-187`: a 100 × 100 × 10 mm block whose top 1.5 mm sticks out 0.5 mm
on +X (a lip), or is set in 0.5 mm (a notch). A 3 mm Fillet or Chamfer on Top gives exactly the volume and bounds of
the same operation on the plain block, with no message: the lip is cut off, the notch filled in.

## Affected files

- `src/core/kernel/fillet.js`

## Proposed fix

Compare where the upright walls and flat shoulders in the band are with the section, within the same tolerance
`core-187` uses, and refuse with a plain sentence (`core-188` covers the wording for steps already refused). Measure
first which shapes that newly refuses: each one leaves that step out when a saved project opens (`core-204`).

## Testing

- **Unit:** the lip and the notch are refused or kept; a step below the radius is unchanged.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A Fillet or Chamfer silently removes or fills a small upright step inside its radius
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-187)
depends: [core-187]
status: done
---

**Shipped 2026-12-28.** As proposed: the rim is refused, not kept. `assertStepsFollowSweep` (`src/core/kernel/fillet.js`)
tests every flat step inside the radius, tolerance 0.05 mm (a tenth of the radius on small rims) plus 0.001 mm, and the
message is `core-188`'s sentence. Figures and limits: `docs/decisions/geometry-kernel.md`; for people:
`docs/fillet-chamfer.md`, "A step inside the radius".

**Correction to the Problem below.** A 3 mm Chamfer over the 0.5 mm notch was already right: it cuts deeper than the
notch at every height, and still builds the same solid bit for bit. Only the Fillet filled it (0.73 mm³). At 1.7 mm the
Chamfer did fill it (4.5 mm³) and is now refused.

**Release note.** Fillet and Chamfer no longer silently cut off or fill in a small step inside their radius: a narrow
lip, a shallow notch, a pocket, counterbore, groove or slit under the face. They are now refused, and the message says
how far in the step is, so you can use a smaller radius. A saved project that holds such a step now opens without it,
with a banner naming it; nothing is removed from the project.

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

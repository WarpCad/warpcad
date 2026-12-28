---
title: A Fillet or Chamfer on obliquely leaning walls builds a wrong solid with no error
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-176)
depends: [core-176]
status: done
---

**Shipped 2026-12-27.** Outlines are compared, not areas: `assertWallsFollowSweep` (`src/core/kernel/fillet.js`)
refuses with the `core-176` sentence when a sloped wall in the radius is not between the straight-up outline and the
rim's profile (0.05 mm, at most a tenth of the radius, never under 0.002 mm). The leaning Loft below is refused, not
rebuilt. It also refuses twisted and bulging walls, outward tapers of 0.1 mm a side, leaning holes, a cross hole or
round void inside the radius, a cone pocket for Fillet, and a Fillet beside a Chamfer (it added material). Saved
projects holding such a step no longer open (`core-204`, `OWNER.md` Q336; since `core-204` they open with the step left out).

## Problem

`assertPrismaticBand` (`src/core/kernel/fillet.js`) compares only the cross-section **area** at the cut plane and at
the face. Walls that lean without changing the area pass, and the sweep then lofts the cut section straight up.

Measured 2026-12-26: a 20 x 10 mm Loft, 6 mm tall, whose top is shifted 3 mm in X. The top face spans X −7 to 13.
After a 3 mm Chamfer on Top it spans −5.5 to 8.5 (it should be −4 to 10), and the whole body is 21.5 mm wide where it
was 23 mm. Nothing is reported. A 3 mm Fillet is accepted the same way.

## Affected files

- `src/core/kernel/fillet.js`

## Proposed fix

Refuse when a sloped surface reaches into the band and the two sections do not coincide (compare outlines, not
areas), with the `core-176` sentence. This refuses shapes that are accepted today, so measure first which ones: a
gently tapered block passes the 1 % area test on purpose and would need its own tolerance on position.

## Testing

- **Unit:** the leaning block is refused (or built with the top at −4 to 10); an upright block is unchanged.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

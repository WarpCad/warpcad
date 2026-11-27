---
title: A gear set merged with another body, or cut with a hole, still exports with open edges
category: core
kind: finding
priority: low
model: opus
depends: [core-088]
status: done
---

**Shipped 2026-11-27.** Both options, because measuring showed the cause was not the union of separate gears.
`@jscad/modeling`'s re-tessellation splits a turned gear's cap inside the weld of a side corner, and the repair never
moved a corner on the bounding box; such a corner now fuses onto one on the same box faces. A merge, a hole, or a
Subtract or Intersect on one gear also keeps the set's parts as `clearSets`, so the export writes them as separate
shells where nothing overlaps them (rule in `docs/decisions/persistence-export.md`). A Union onto one gear, a boolean on
the whole set and a set kept whole as one part are still unioned. Exported files from the built app read 0 open edges
and sliced in CuraEngine 5.13.0 with no mesh warning. The `pins` case in the Problem did not reproduce (10 fixed
offsets, 200 random offsets and 3 document drops at Print resolution, old code and new). Strips under 10 µm after a cut
through a cap are filed as `core-090`. Assumption for the owner: Q147.

## Problem

`core-088` writes a gear pair or planetary set as one closed shell per part. A merge or a hole drops that mark, and the
export unions the parts again, which is where the open edges came from (a gear pair 196 open edges after repair, a
planetary set 384, measured 2026-11-27). So **Group → Merge** of a gear set with a base plate, or two sets together,
writes a file a slicer may reject. The app still shows and measures such a body correctly.

A second, smaller case seen in the same sweep: at Print resolution, a planetary set with sun 18, planets 36, 2 planets,
module 0.5, placed off the origin, has 20 edges on its `pins` part whose single-precision corners differ by under 1 µm
(none when welded at 0.001 mm).

## Affected files

- `src/core/export.js`, `src/core/kernel/group.js` (`combine`, `exportSolidsOf`), `src/core/kernel/watertight.js`

## Proposed fix

Measure which unions of separate gear shells fail the T-junction repair and why, then either repair them or keep
unmerged members' shells separate through a merge when their bounds cannot overlap the other body.

## Effort

M

## Testing

- Numerics: a gear pair merged with a cube that does not touch it, and one that does, each export with no unmatched edge.
- Acceptance scenario 11. Core only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

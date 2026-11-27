---
title: A gear set merged with another body, or cut with a hole, still exports with open edges
category: core
kind: finding
priority: low
model: opus
depends: [core-088]
status: open
---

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

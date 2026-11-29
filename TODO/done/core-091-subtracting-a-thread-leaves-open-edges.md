---
title: A block minus a thread can export with open edges
category: core
kind: finding
priority: medium
model: opus
depends: [core-074]
status: done
---

**Shipped 2026-11-29.** The cause is `@jscad/modeling`'s boolean misplacing fragments of the block's caps; every thread
solid is itself closed and planar. No earlier repair step saw them. A new last step, `closeLeftoverLoops` in
`watertight.js`, runs only on a surface still open: it inserts, joins corners within 4 times the weld, removes, fills
and carves flat polygons, and keeps the result only if the surface is then closed with the box unchanged. All 80
settings (`bench/thread-cut-sweep.mjs`) and the three app cuts read 0 open edges; the unit spec holds one or two per
defect shape plus the app cuts. Review capped the step at 512 open sides (an imported open mesh with a 20,000-side
boundary took 29 s). In CuraEngine, exports with `disconnected faces` went to none; 16 of 83 still log
`Overlapping faces`, as before, and one setting keeps one STL edge shared by four triangles: both filed as `core-096`.
The watertight bench is byte-identical. The workaround section is gone from `docs/threads.md`. Assumption for the
owner: Q159.

## Problem

Every thread `core-074` builds is closed on its own. A Subtract of one from a block is not always: the kernel's boolean
re-splits the twisted faces, and `makeWatertight` does not close the result. Measured 2026-11-28, 21 of 80 settings stay
open (3-94 edges). The app exports them with no warning: a 16 × 16 × 10 mm block minus
`thread.hole { size: 'm6', lengthMm: 12 }` writes an STL with 9 open edges out of 59,919 triangles (production build,
Chromium and WebKit, laptop and tablet viewports).

The sweep: `thread.hole` and `thread.rod`, sizes m4, m6, m10, m16 and m20, length `2 × d`, profiles `iso`, `acme`,
`square` and `buttress`, both hands, each subtracted from a centred cuboid of `[2d + 4, 2d + 4, length − 2]`, then
counted with `openEdgesOf(makeWatertight(result))`. The open ones:

| Cutter | Open settings (open edges) |
|---|---|
| `thread.hole` | m4 iso right 7, m4 iso left 4, m4 acme left 9, m4 buttress right 4, m4 buttress left 3, m6 iso right 9, m20 acme left 3, m20 buttress left 5 |
| `thread.rod` | m4 iso right 3, m4 iso left 3, m4 square left 94, m4 buttress left 3, m6 iso right 11, m6 iso left 7, m6 buttress right 8, m6 buttress left 10, m10 iso right 6, m10 iso left 11, m10 buttress left 3, m16 buttress right 5, m20 buttress right 3 |

Since `ui-080` (2026-11-28) a person can reach this from the Library, and `docs/threads.md` describes the workaround;
remove that section when this closes. Cases met through the app's own parts, a `thread.hole` through a centred block:
M8 at 0.15 mm clearance, 14 mm long, in 20 × 20 × 10 mm (3 open); M10 at 0.2 mm moved to Z 7 (3 open); M12 at 0.2 mm,
16 mm long, in 24 × 24 × 12 mm at Z 6 (5 open). M8 at 0.2 mm in the same block reads 0.

`core-090` (closed 2026-11-29) does not fix this: the M6 hole case above still reads 9 open edges after it.

## Affected files

- `src/core/kernel/watertight.js`, `src/core/kernel/flatFaces.js` (the repair)
- `src/core/kernel/recipes/thread.hole.spec.js` (the spec's note on this limit)

## Proposed fix

First find which repair step leaves the edges (record the open edges' lengths and which faces meet there). Then close
them in the repair, without moving the bounding box, as `core-089` did. Building the tapped body from faces
(`shaft.js`'s `assembleShaft`) only covers shapes the app knows in advance, not a user's own body. Check whether
`core-090` shares the cause. Confirm `bench/watertight-equivalence.mjs` and the `io-031` to `io-033` dense cases.

## Effort

M to L

## Testing

- Numerics: all 80 settings read 0 open edges after export, with an unchanged volume and bounding box. Add the sweep as a
  spec or a `bench/` script.
- The dense scan and gear export specs stay green. Core only, so one engine is enough.
- Acceptance scenarios 10 and 11, with a thread cut from a block.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

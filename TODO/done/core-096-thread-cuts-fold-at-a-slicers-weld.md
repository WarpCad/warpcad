---
title: A slicer reports overlapping faces on some small thread cuts
category: core
kind: finding
priority: medium
model: opus
depends: [core-091]
status: done
---

**What shipped (2026-12-02):** one of the 16 warning files had a cause the repair could reach. The flat-face cleanup now
runs again after `closeLeftoverLoops` closes a surface, so the M4 square left rod goes from 238 CuraEngine lines to 12,
and its four-triangle side and 6 zero-area triangles are gone. No quad rotation was needed, and the equivalence bench is
byte-identical. The other 15 files are unchanged, each with a cause pinned in `watertightThreadCut.spec.js`: 13 sweep
settings and the app's M8 fold on the cutter's own rows (48 rings a turn puts them under Cura's 30 µm weld), the M6
buttress left hole mostly on one cap strip the boolean leaves, and the M4 square rod's last 12 lines on another. The M4
buttress rod's 4.9 µm box difference is a zero-width spike and stays. Follow-up: `core-100`.

## Problem

`core-091` closed the open edges a thread cut left in the export. Some small thread cuts still export a mesh that folds
when a reader welds coarser than the file's corners. CuraEngine 5.13.0 (welds within 30 µm) logs `Overlapping faces` on
16 of 83 exports. All 83 sliced, and none logs `Disconnected faces`. Measured 2026-11-29 on the working tree of
`core-091`; the same 16 files logged it before that change, with the same line counts except one (252, now 238).

The cases are `bench/thread-cut-sweep.mjs`'s 80 settings (cutter `thread.hole` or `thread.rod`, length `2 × d`, through
a centred `[2d + 4, 2d + 4, 2d − 2]` block) and three cuts made with the app's own parts. Warning lines per file:

| Cutter | Settings that warn (lines) |
|---|---|
| `thread.hole` | m4 iso right 6, m4 iso left 2, m4 acme right 360, m4 acme left 7, m4 square left 6, m4 buttress right 216, m4 buttress left 137, m6 acme left 1, m6 square left 4, m6 buttress left 13 |
| `thread.rod` | m4 acme right 226, m4 square right 784, m4 square left 238, m4 buttress left 7, m6 square right 585 |
| App parts | M8 at 0.15 mm clearance, 14 mm long, through 20 × 20 × 10 mm at Z 5: 4 |

Two related leftovers, both older than `core-091` and recorded in `watertightThreadCut.spec.js`:

- The M4 square left rod's file has one side shared by four triangles, and 6 triangles with no area. The T-junction pass
  inserts a cap corner into a wall triangle's side, making a bent quad, and the serializer splits a quad along its first
  diagonal, which lays a sliver flat on the cap.
- The M4 buttress left rod's repaired box is 4.9 µm lower in Z than the kernel's cut: `splitAtRepeatedCorners` drops a
  spike that alone held the bound. The written file's box is unchanged.

Whether Cura's window shows the warning to a person, or whether any print is affected, has not been checked.

## Affected files

- `src/core/kernel/watertight.js`, `src/core/kernel/flatFaces.js` (the repair)
- `src/core/kernel/watertightThreadCut.spec.js`, `bench/thread-cut-sweep.mjs`

## Proposed fix

First find which faces CuraEngine names, starting with the cases that warn on one or two lines (m6 acme left hole, m4
iso left hole). `src/core/kernel/__fixtures__/curaMesh.js` reproduces its mesh check. Check whether they are sweep strips
(`core-090`'s class) or the cutter's own thin facets, which no flat-face cleanup can reach. For the M4 square rod,
rotate the quad in the T-junction pass so the split starts at the inserted corner, as `closeLeftoverLoops` does; that
changes bytes on the equivalence bench's shapes, so compare them first.

## Effort

M to L

## Testing

- Numerics: the 83 exports log no `Overlapping faces` in CuraEngine, or each remaining one has a stated cause. The
  `bench/thread-cut-sweep.mjs` columns read 0 / 0 / 0 for the settings fixed, with box and volume unchanged.
- The dense scan, gear export and thread-cut specs stay green. Core only, so one engine is enough.
- Acceptance scenario 11, with a thread cut from a block.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

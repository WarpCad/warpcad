---
title: M4 to M8 threads draw a slicer warning because their rows are under 30 µm apart
category: core
kind: finding
priority: low
model: opus
depends: [core-096]
status: done
---

> **Shipped 2026-12-03.** A thread with no `segmentsPerTurn` of its own now gets `defaultSegmentsPerTurn`
> (`src/core/thread/profile.js`): as many rings as keep rows 31 µm apart (the lead, so multi-start counts), no fewer
> than keep the chord sag within 25 µm, no more than 48. M4 gets 22, M5 25, M6 32, M8 40, M10 coarse and up 48. All 83
> cuts in CuraEngine 5.13.0: 16 warned before, 1 after; no open edge in the 80-setting sweep. Both old cap strips are
> gone and one appeared (`thread.rod` M6 ISO left, 8 lines, a 23 µm side on the block's bottom face), pinned in the
> spec. M1 and the M3 to M5 fine pitches still fold on their own corners, where the sag bound wins. **Cost:** a
> right-hand M2 to M8 crest is further off round (M4 17 → 80 µm), because the wall's diagonal is the long one on a
> right hand. Splitting it the other way fixes that but opens one edge in the M16 buttress right rod cut; filed as
> `core-103` (OWNER.md Q168). A saved thread without its own count reopens with the new one.

## Problem

A thread has 48 rings a turn (`segmentsPerTurn`), so its rows are pitch / 48 apart along Z: 14.6 µm for M4, 20.8 µm for
M6, 26 µm for M8, 31.3 µm for M10. CuraEngine 5.13.0 joins corners within 30 µm and logs `Overlapping faces` where that
folds a flank. After `core-096`, 16 of the 83 thread cuts (the 80 settings of `bench/thread-cut-sweep.mjs` and three app
cuts) still log it. 13 sweep settings and the app's M8 fold only on the thread's own corners (13 of the 15 warning sweep
cutters also warn when exported alone). The other two have a cap strip:

- `thread.hole` M6 buttress left: 13 lines, 12 of them on an 8 mm × 1.5 µm strip of the top cap. Two polygons from the
  boolean walk one 0.5 µm side the same way, so the cleanup leaves every polygon at that corner.
- `thread.rod` M4 square left: 12 lines on one cap strip. Two 6 mm × 50 nm polygons `closeLeftoverLoops` filled use a
  corner inside the cap.

No M10 or larger cut warns. Whether Cura's window shows the warning to a person (OWNER.md M29), or whether any print is
affected, has not been checked.

## Affected files

- `src/core/thread/profile.js`, `src/core/kernel/thread.js`, `src/core/kernel/recipes/thread.common.js` (row spacing)
- `src/core/kernel/flatFaces.js` (the two cap strips)
- `src/core/kernel/watertightThreadCut.spec.js`, `bench/thread-cut-sweep.mjs`

## Proposed fix

Read OWNER.md M29 first: if Cura's window shows nothing, weigh whether this is worth any thread-shape change. Otherwise
try keeping rows at least 30 µm apart: a default `segmentsPerTurn` of no more than pitch / 0.03 mm (about 23 for M4,
33 for M6, 41 for M8), measured against how round the thread stays and how rod and hole still mate. Cura's weld is
uneven by hash cell, so confirm with the real engine, not the spacing alone. The cap strips are separate and may be
left.

## Effort

M

## Testing

- Numerics: the sweep's `cura` column for the settings changed; open edges stay 0, box and volume stay within the
  current tolerances; thread geometry specs stay green. Confirm with CuraEngine 5.13.0. Core only, one engine.
- Rod and hole pairs keep their clearance.
- Acceptance scenario 11, with a thread cut from a block.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

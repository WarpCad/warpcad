---
title: A cut or stacked union through a gear's cap leaves strips under 10 µm in the export
category: core
kind: finding
priority: low
model: opus
depends: [core-089]
status: done
---

**Shipped 2026-11-29.** The proposed rule, in `flatFaces.js`: a corner on the box is removed or collapsed only where
every box face it lies on stays held, with a final check that leaves the faces alone if the box moves. The four cases
below, and a spur gear set flush on the drive, read 0 / 0 / 0, with the box bit-identical (it had moved by 1.8e-15 mm,
from a second defect: a cap corner written from a copy just inside the box, also fixed). The watertight bench is
byte-identical; one split golden hash was re-recorded (same box and volume, 816 → 748 triangles). Exports from the
built app of a cut and a merged gear pair read 0 open edges and sliced in CuraEngine 5.13.0 with no mesh warning. Open
edges on some other turned gear cuts are filed as `core-094`.

## Problem

`flatFaces.js` (the `io-032` sliver cleanup) treats every corner on the bounding box as fixed. A gear's caps always lie
on the box, so the cleanup never runs where a boolean's sweep cuts them. The exported file is closed at its exact corners,
but a reader that welds coarsely folds the strips. Measured 2026-11-27 (`core-089`), open edges in the STL bytes read
strictly at exact corners / 1 µm / 10 µm:

| Case | exact / 1 µm / 10 µm |
|---|---|
| Gear pair, a 2 mm hole subtracted from the drive | 0 / 0 / 48 |
| A hole cut in a lone drive gear | 0 / 0 / 48 |
| Subtract through a whole gear pair | 0 / 20 / 184 |
| Two identical gear pairs stacked flush | 0 / 20 / 236 |

The table is measured on kernel geometry built through the document. Counts depend on where the cut falls: the app
drive's 2 mm hole in the drive gear, placed elsewhere, read 0 at all three welds.

Every edge is still walked an even number of times at 10 µm. CuraEngine 5.13.0 (welds within 30 µm) sliced a whole-pair
Subtract exported by the app (32 / 144 open at 1 / 10 µm) with no mesh warning, so no failure in a slicer is known.

## Affected files

- `src/core/kernel/flatFaces.js` (`removable`, `collapsible`, the interior-corner check in `outlineOf`),
  `src/core/kernel/watertight.js` (`boxFacesOf`)

## Proposed fix

Apply the rule `core-089` gave the corner fuse: a corner on the box may be removed or collapsed only onto a corner that
lies on every box face it lies on, so the box does not change. Confirm `bench/watertight-equivalence.mjs` and the
`io-031` to `io-033` dense cases first, since this changes which faces are re-triangulated.

## Effort

M

## Testing

- Numerics: the four cases above read 0 at all three welds; the bounding box is bit-identical; the dense scan specs stay
  green. All engines are not needed (core only).
- Acceptance scenario 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

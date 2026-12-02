---
title: A turned or tilted cut through a bevel, planetary or worm gear exports open edges
category: core
kind: finding
priority: medium
model: opus
depends: [core-090]
status: done
---

**Shipped 2026-12-02, short of the Testing bar.** Both planetary rows had three defects at necks where a planet's tooth
comes within the sliver radius of the ring's, all fixed in `flatFaces.js`: a hole cut crossed a pinched hole
(`spliceAtSharedCorner`), two walls stacked their sides (`foldsNeighbour`), and two walls lay on each other
(`cutSharedRuns`). `gear.planetary` 0, 0, 268.2 now reads 0 / 0 / 0 and the tilted row 0 / 0 / 12. The bevel row had
already been closed by `core-091`. The worm, spur, worm wheel and worm pair rows are unchanged; the spec asserts their
counts and they are filed as `core-099`. Boxes are bit-identical; volume is within 1e-5 (planetary 7.0e-6 and 9.6e-6).
The watertight bench is byte-identical, and four thread-cut sweep settings read better at coarse welds, none worse.
CuraEngine 5.13.0 sliced all seven files with no mesh warning.

## Problem

`core-090` cleaned the sweep strips on faces that lie on the bounding box. Some turned or tilted gears still export open
edges after a Subtract. Measured 2026-11-29 (`core-090`) on the STL bytes of: a library gear at its defaults, rotated by
`angles`, moved to (37.3, −12.9, 4), minus a Ø2 × 200 mm cylinder at that point plus the offset. Edges are read
strictly, corners welded by distance (first seen wins).

| Gear | Angles (°) | Offset (mm) | Open: exact / 1 µm / 10 µm |
|---|---|---|---|
| `gear.bevel` | 0, 0, 144.3 | 0.70, 1.03 | 12 / 12 / 12 |
| `gear.planetary` | 89.1, 0, 86.8 | 2.41, −2.25 | 7 / 44 / 369 |
| `gear.planetary` | 0, 0, 268.2 | 2.38, 1.98 | 0 / 0 / 402 |
| `gear.worm` | 0, 0, 212.6 | −4.36, −3.02 | 0 / 2 / 18 |
| `gear.spur` | 86.2, 0, 137.9 | −0.33, −1.77 | 0 / 4 / 4 |
| `gear.wormWheel` | 65.8, 0, 5.3 | −2.83, 2.37 | 0 / 0 / 6 |
| `gear.wormPair` | 83.8, 0, 282.5 | 4.66, −0.20 | 0 / 0 / 6 |

The first two rows are open at the file's exact corners. In a seeded sweep of 6 placements per gear, no placement read
worse after `core-090` than before it. No slicer was run on these files, and the causes are not diagnosed.

## Affected files

- `src/core/kernel/watertight.js`, `src/core/kernel/flatFaces.js` (the repair)
- `src/core/export.spec.js`

## Proposed fix

Start with the two cases open at exact corners: record the open edges' lengths and which faces meet there, then find
which repair step leaves them. Close them in the repair without moving the bounding box, as `core-089` and `core-090`
did. Check whether `core-091` (thread cuts) shares the cause. Confirm `bench/watertight-equivalence.mjs` and the
`io-031` to `io-033` dense cases.

## Effort

M to L

## Testing

- Numerics: every row above reads 0 at all three welds, with the bounding box bit-identical and the volume unchanged.
- The dense scan and gear export specs stay green. Core only, so one engine is enough.
- Acceptance scenario 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

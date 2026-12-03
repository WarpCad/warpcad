---
title: Some turned or tilted gear cuts still open when a reader welds close flank corners
category: core
kind: finding
priority: low
model: opus
depends: [core-094]
status: done
---

**What shipped (2026-12-03):** all five rows read 0 / 0 / 0, box bit for bit, volume within 1e-5. Each open spot was a
point where four faces meet, written as two corners with a short side between them, and four rules in `flatFaces.js` kept
that side from collapsing: a loop was tested against its own face's plane; a third face touching one end blocked the
move (it is now renamed, refused if the face would bulge off its plane by more than 1e-6 of the solid); a polygon left
out of a face blocked a short side of its own; and rebuilt triangles skipped the folded-pair checks. The rename idea the
finding lists as rejected had failed on a bookkeeping bug. Seven thread-cut sweep settings also read better at coarse
welds, none worse; the equivalence bench is byte-identical.

## Problem

`core-094` closed the planetary rows of its table. Five readings remain, all open only when a reader welds coarser than
the file's exact corners. Measured 2026-12-02 (open edges at exact / 1 µm / 10 µm, the placements of
[core-094](done/core-094-turned-gear-cuts-leave-open-edges.md)):

| Gear | Angles (°) | Offset (mm) | Open |
|---|---|---|---|
| `gear.planetary` | 89.1, 0, 86.8 | 2.41, −2.25 | 0 / 0 / 12 |
| `gear.worm` | 0, 0, 212.6 | −4.36, −3.02 | 0 / 2 / 18 |
| `gear.spur` | 86.2, 0, 137.9 | −0.33, −1.77 | 0 / 4 / 4 |
| `gear.wormWheel` | 65.8, 0, 5.3 | −2.83, 2.37 | 0 / 0 / 6 |
| `gear.wormPair` | 83.8, 0, 282.5 | 4.66, −0.20 | 0 / 0 / 6 |

At every open side the file has two corners 0.6 to 9.8 µm apart, where the boolean split the edge between two facets of a
tooth's flank. Welding them flattens the needle triangles between them, and a side then reads four times walked.
`flatFaces.js` refuses to collapse the pair in both directions: one way lays a facet flat on its neighbour, and the other
(`sharedSide`) moves a corner of a third face being rebuilt.

CuraEngine 5.13.0 sliced all seven of `core-094`'s files with no `Disconnected faces` or `Overlapping faces` warning, so
no print is known to be affected.

Already tried and rejected: letting `sharedSide` rename the corner in the third face (worm read 4 / 6 / 18, planetary
1 / 1 / 11), and a wider corner fuse (measured earlier in `watertight.js`; it opened a hole).

## Affected files

- `src/core/kernel/flatFaces.js`
- `src/core/export.spec.js` (the `core-094` block asserts today's counts)

## Proposed fix

Redesign the collapse rules for edges between facets that are not coplanar, and check the result against the dense-scan
cases. Some of `core-096`'s coarse-weld folds may belong to the same class, so read that task first.

## Effort

L

## Testing

- Numerics: every row above reads 0 / 0 / 0, with the bounding box bit-identical and the volume within 1e-5.
- `bench/watertight-equivalence.mjs`, `bench/thread-cut-sweep.mjs`, and the dense scan, gear and thread-cut specs.
  Core only, so one engine is enough.
- Acceptance scenario 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

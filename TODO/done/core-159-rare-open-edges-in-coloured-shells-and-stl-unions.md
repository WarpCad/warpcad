---
title: Close the rare open edges left in a 3MF's coloured shells and in the STL union of overlapping parts
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table (filed 2026-12-25 by `io-066`)
depends: []
status: done
---

**What shipped (2026-12-25).** All six listed cases are closed. Three causes: a strip thinner than the weld folded back
along several sides of its neighbour (`foldedStrip`), a quad whose written diagonal lay on an existing side
(`turnQuads`), and, in 1357, a thin tip the flat-face cleanup flattened into a flap (`cutSharedRuns`). None was parts
truly touching along one edge. No corner moves. Over a second seed of 2,500 groups three still fail, none worse than
before: filed as [`core-160`](../FIND-core-160-whole-cap-face-missing-from-exported-union.md) (a whole cap face
missing from the file) and [`core-161`](../FIND-core-161-leftover-open-sides-in-two-overlap-groups.md).
`docs/export.md` no longer promises that every file is closed.

## Problem

In 2,500 random groups of 2 to 4 overlapping primitives, a few exported meshes fail the closed-edge check after
`makeWatertight`. Measured 2026-12-25 on the tree that landed `io-066`:

| Path | Failing | Case numbers | What is wrong |
|---|---|---|---|
| 3MF, one shell per colour (`colorShellsOf`, three colours) | 2 of 6,611 shells | 1357, 1368 | open edges in the written mesh: 2 and 4 |
| STL, the union of the group (`exportSolidsOf`) | 4 of 2,500 groups | 137, 1178, 1368, 1461 | `openEdgesOf`: 1, 3, 2, 2 |

The STL union failures are older than `io-066`, which did not change that path. Volumes agree within 0.1 % in every case. In
one of the 3MF cases four faces meet along a single edge; the other also has an open edge that the repair reports.
`docs/export.md` says every exported file is closed, so these are exceptions to that.

## Reproduction

A Node script (run from the repository root). `seed = 7`; case `n` is the `n`th pass of the loop, counting from 0, so every
earlier case has to be generated too:

```js
// m = @jscad/modeling; createGroup, add, colorShellsOf, exportSolidsOf from src/core/kernel/group.js;
// makeWatertight, openEdgesOf from src/core/kernel/watertight.js
let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
const r=(a,b)=>a+(b-a)*rnd()
const shape=()=>{const k=Math.floor(rnd()*4);let s
 if(k===0)s=m.primitives.cuboid({size:[r(4,30),r(4,30),r(4,30)]})
 else if(k===1)s=m.primitives.cylinder({radius:r(2,12),height:r(5,30),segments:48})
 else if(k===2)s=m.primitives.sphere({radius:r(4,14),segments:32})
 else s=m.primitives.roundedCuboid({size:[r(8,24),r(8,24),r(8,24)],roundRadius:1.5,segments:16})
 if(rnd()<.5)s=m.transforms.rotate([r(0,3),r(0,3),r(0,3)],s)
 return m.transforms.translate([r(-9,9)+50,r(-9,9)-30,r(-9,9)],s)}
for (let n = 0; n < 2500; n++) {
  const count = 2 + Math.floor(rnd() * 3); let g = createGroup('G')
  for (let i = 0; i < count; i++) g = add(g, shape(), 'p' + i, { color: 1 + (i % 3) })
  const stl = openEdgesOf(makeWatertight(exportSolidsOf(g)[0].solid)).openEdges
  const shells = colorShellsOf(g, (name) => g.colors[name].color).map((s) => makeWatertight(s.solid))
  // For the 3MF count: write the shells with writeThreeMf, read them back with parseThreeMf, and count
  // directed edges that are not matched exactly once by their reverse.
}
```

## Affected files

- `src/core/kernel/watertight.js`, `src/core/kernel/flatFaces.js`, and their specs

## Proposed fix

Take the smallest of the failing cases, reduce it to the two parts that matter, pin it as a fixture, and find which repair
step leaves the edge. Do not move any corner further than the existing limits allow.

## Testing

- **Unit:** each listed case gives 0 open edges, with volumes unchanged within 0.1 %.
- **Regression:** `io-004`, `core-088`, `core-089`, `core-149` and `core-151` shapes stay closed.
- **Acceptance scenarios that could break:** 11.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

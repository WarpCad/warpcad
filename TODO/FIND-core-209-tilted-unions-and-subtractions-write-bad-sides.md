---
title: A few unions and subtractions of slightly tilted shapes write bad sides
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-189). Parked 2026-12-27 (filing bar): 10 of 900 generated cases; core-190 may explain them
depends: []
status: deferred
---

## Problem

Unions and subtractions of four primitives placed on a whole-millimetre grid, with tilts under about 1.2 degrees:
10 of 900 write bad sides (open, or used more than once each way), from 3 to 103 of them, and the kernel
reports all 10. An eleventh, case 455 (9 bad sides while `openEdgesOf` read 0), was fixed by
[`core-207`](done/core-207-written-stl-open-where-the-kernel-counts-none.md): the snap dropped a whole wall from the
file. The booleans here are JSCAD's own,
whose merge of flat faces is faulty ([`core-190`](FIND-core-190-other-booleans-still-use-the-faulty-merge.md)); how
many of these cases that explains is not checked. [`core-165`](DEFER-core-165-two-small-gaps-on-seed-77120263.md) holds
two smaller leftovers from another generator.

## Reproduction

Measured 2026-12-27 on the tree that landed `core-189`. Save as `repro.mjs` and run from the repository root. It prints
cases 396, 408, 477, 479, 604, 639, 664, 681, 756 and 803.

```js
const R = process.cwd() // run from the repository root
const { default: modeling } = await import(R + '/node_modules/@jscad/modeling/src/index.js')
const { makeWatertight, openEdgesOf } = await import(R + '/src/core/kernel/watertight.js')
const { cuboid, cylinder, sphere } = modeling.primitives, { union, subtract } = modeling.booleans, { rotate, translate } = modeling.transforms
let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, q = (n) => Math.floor(rnd() * n)
const make = () => { const k = q(3), r = 2 + q(5); return k === 0 ? cuboid({ size: [4 + q(9), 4 + q(9), 4 + q(9)] }) : k === 1 ? cylinder({ radius: r, height: 6 + q(10), segments: 32 + 8 * q(8) }) : sphere({ radius: r, segments: 32 + 8 * q(5) }) }
const place = (s) => translate([q(9) - 4, q(9) - 4, q(9) - 4], rotate([q(3) * 0.01 * rnd(), q(3) * 0.01 * rnd(), (q(4) * Math.PI) / 12], s))
const openSides = (s) => { const m = new Map(); for (const { vertices: v } of modeling.geometries.geom3.toPolygons(modeling.modifiers.generalize({ snap: true, triangulate: true }, s))) { const k = v.map((p) => p.map((x) => Math.fround(x) + 0).join()); if (new Set(k).size < 3) continue; k.forEach((a, i) => { const x = a + '>' + k[(i + 1) % 3]; m.set(x, (m.get(x) ?? 0) + 1) }) }
  let bad = 0; for (const [x, n] of m) { const [a, b] = x.split('>'); if (n !== 1 || m.get(b + '>' + a) !== 1) bad++ } return bad }
for (let i = 0; i < 900; i++) {
  const s = makeWatertight((i % 2 ? union : subtract)(make(), place(make()), place(make()), place(make())))
  const n = openSides(s); if (n) console.log(i, i % 2 ? 'union' : 'subtract', 'file', n, 'openEdgesOf', openEdgesOf(s).openEdges)
}
```

## Affected files

- `src/core/kernel/watertight.js`, `src/core/kernel/retessellate.js` and their specs

## Proposed fix

After `core-190`, run the script again and trace what is left to the step that opens it.

## Effort

M

## Testing

- **Unit:** the cases above write every side once each way, volume unchanged within 0.1 %.
- **Acceptance scenarios this could break:** 4, 11.
- **Viewports and engines:** unit only.
- **Documentation:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

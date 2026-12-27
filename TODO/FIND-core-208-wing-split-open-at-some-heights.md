---
title: Splitting the 64-slice wing at 14 heights leaves its lower piece open
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-189). Parked 2026-12-27 (filing bar): 14 cut heights on one wing; Export already names the open piece
depends: []
status: deferred
---

## Problem

Split the 64-slice, 630 mm wing of `src/core/kernel/splitWing.spec.js` across Z at every whole millimetre from 1 to
629. At 14 heights (114, 126, 128, 129, 132, 133, 134, 136, 137, 139, 143, 145, 147 and 148) the lower piece is open,
with 5 to 7 open sides in the STL. The kernel counts them, so Export print pieces refuses the piece by name; the user
can only move the cut. It is the same before and after `core-189`. Other wings and heights show it too (this wing at
240.5, 501.5 upper and 510.5 mm).

Traced at 114, 143 and 145 mm: one closed loop of 5 to 7 sides is open straight after the T-junction passes, and
`closeLeftoverLoops` leaves it. At 145 mm the loop lies in the cut plane and the two cap areas agree to 1.1e-8 mm², so
it is a sliver, not a missing strip. Not known: why the loop is refused, or whether the raw cut or the corner fuse
opens it.

## Reproduction

Measured 2026-12-27 on the tree that landed `core-189`. Save as `repro.mjs` and run from the repository root (a few
minutes). It prints one line for each open piece.

```js
const R = process.cwd() // run from the repository root
const { default: modeling } = await import(R + '/node_modules/@jscad/modeling/src/index.js')
const { naca4 } = await import(R + '/src/sketch/curves.js')
const { evaluateOp } = await import(R + '/src/core/kernel/index.js')
const { policyFor } = await import(R + '/src/core/kernel/tessellation.js')
const { bisect } = await import(R + '/src/core/kernel/group.js')
const { makeWatertight, openEdgesOf } = await import(R + '/src/core/kernel/watertight.js')
const slices = Array.from({ length: 64 }, (_, i) => {
  const s = i / 63, t = (-3 * s * Math.PI) / 180
  const pointsMm = naca4('2412', 150 - 63 * s, { points: 80 }).map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)])
  return { id: 's' + i, zMm: 630 * s, profiles: [{ id: 'p' + i, kind: 'polyline', role: 'solid', closed: true, pointsMm }] }
})
const wing = evaluateOp('primitive.sketch', { center: [0, 0, 0], slices, extrusion: { method: 'loft', resolution: 0 } }, { policy: policyFor('normal') })
const file = (s) => modeling.geometries.geom3.toPolygons(modeling.modifiers.generalize({ snap: true, triangulate: true }, s))
const openSides = (tris) => { const m = new Map(); for (const { vertices: v } of tris) { const k = v.map((p) => p.map((x) => Math.fround(x) + 0).join()); if (new Set(k).size < 3) continue; k.forEach((a, i) => { const s = a + '>' + k[(i + 1) % 3]; m.set(s, (m.get(s) ?? 0) + 1) }) }
  let bad = 0; for (const [s, n] of m) { const [a, b] = s.split('>'); if (n !== 1 || m.get(b + '>' + a) !== 1) bad++ } return bad }
for (let z = 1; z < 630; z++) {
  const parts = bisect(wing, 'z', z).parts
  for (const name of ['negative', 'positive']) { const s = makeWatertight(parts[name]); const n = openSides(file(s)); if (n) console.log(z, name, 'file', n, 'openEdgesOf', openEdgesOf(s).openEdges) }
}
```

## Affected files

- `src/core/kernel/watertight.js` (`closeLeftoverLoops`) or the cut in `src/core/kernel/`, and their specs

## Proposed fix

Log why `closeLeftoverLoops` refuses the loop at 145 mm, then either let it close that shape or stop the earlier step
from opening it. Move no corner further than the existing limits allow.

## Effort

M

## Testing

- **Unit:** the 14 heights have every side walked once each way (`splitWing.spec.js`).
- **Acceptance scenarios this could break:** 11, 17.
- **Viewports and engines:** unit only.
- **Documentation:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

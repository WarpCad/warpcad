---
title: A written STL can have open sides that the kernel counts as none
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-189)
depends: []
status: open
---

## Problem

Split a 40-slice lofted wing (NACA 4415, chord 120 to 80 mm, 500 mm span, 5 degrees washout, 60 points) across Z at
461 mm. The upper piece's STL has 4 sides walked only once, while `openEdgesOf` reads 0. So neither Split nor Export
says anything, and the user finds out in the slicer, if the slicer says. It was the same before `core-189`.

The four sides run round a needle face in the cut plane (z = 461.0002 in the file) whose middle corner the snap moves
0.00045 mm off the line of its long side. Not diagnosed further.

## Reproduction

Measured 2026-12-27 on the tree that landed `core-189`. Save as `repro.mjs` and run from the repository root. It prints
the four sides, then `openEdgesOf 0`.

```js
const R = process.cwd() // run from the repository root
const { naca4 } = await import(R + '/src/sketch/curves.js')
const { evaluateOp } = await import(R + '/src/core/kernel/index.js')
const { policyFor } = await import(R + '/src/core/kernel/tessellation.js')
const { exportBodies } = await import(R + '/src/core/export.js')
const { bisect } = await import(R + '/src/core/kernel/group.js')
const { makeWatertight, openEdgesOf } = await import(R + '/src/core/kernel/watertight.js')
const slices = Array.from({ length: 40 }, (_, i) => {
  const s = i / 39, t = (-5 * s * Math.PI) / 180
  const pointsMm = naca4('4415', 120 - 40 * s, { points: 60 }).map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)])
  return { id: 's' + i, zMm: 500 * s, profiles: [{ id: 'p' + i, kind: 'polyline', role: 'solid', closed: true, pointsMm }] }
})
const wing = evaluateOp('primitive.sketch', { center: [0, 0, 0], slices, extrusion: { method: 'loft', resolution: 0 } }, { policy: policyFor('normal') })
const piece = bisect(wing, 'z', 461).parts.positive
const { bytes } = exportBodies([{ id: 'p', name: 'P', geometry: piece }], 'stl')
const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), m = new Map()
for (let i = 0; i < v.getUint32(80, true); i++) {
  const k = [0, 1, 2].map((c) => [0, 1, 2].map((a) => v.getFloat32(84 + 50 * i + 12 + 12 * c + 4 * a, true) + 0).join())
  k.forEach((a, j) => { const b = k[(j + 1) % 3], e = a < b ? a + ' | ' + b : b + ' | ' + a; m.set(e, [...(m.get(e) ?? []), a < b ? 1 : -1]) })
}
for (const [e, l] of m) if (l.length !== 2 || l[0] + l[1] !== 0) console.log('side', e, l)
console.log('openEdgesOf', openEdgesOf(makeWatertight(piece)).openEdges)
```

## Affected files

- `src/core/kernel/watertight.js` (`openEdgesOf`, and the pass that moves the corner) and its specs

## Proposed fix

Find where the file's triangles and the sides `openEdgesOf` counts part company, make the count see what is written,
then close the needle. A count that reads more than 0 is better than a silent open file, even before the close.
Case 455 of [`core-209`](FIND-core-209-tilted-unions-and-subtractions-write-bad-sides.md) also reads 0 with 9 bad
sides and may share the cause; not checked.

## Effort

M

## Testing

- **Unit:** the case above writes every side once each way; a solid whose file has open sides reads more than 0 from
  `openEdgesOf`. `bench/watertight-equivalence.mjs` is unchanged on closed shapes.
- **Acceptance scenarios this could break:** 11, 17.
- **Viewports and engines:** unit only.
- **Documentation:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

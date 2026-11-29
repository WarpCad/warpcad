---
title: A body flush with a hinge leaf's top face unions with open edges
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-11-29 by core-095
depends: [core-095]
status: open
---

## Problem

Found while writing `core-095`'s keep-out proof. A box unioned with a default `hinge.butt`'s `leafA`, where the box's top
face is **coplanar with the leaf's top face** (z = −2 mm for the default tangent leaf), has **2 open edges** after the
export's repair (`openEdgesOf(makeWatertight(...))`). They sit at (±8.08, 0, −2): the middle of each B knuckle, where
the box's top edge line (y = 0) runs through leaf A's notch round leaf B's knuckle.

Measured, `hinge.butt` defaults, box `size [44, 19, 9]` on side A, union with `leafA`:

| Box top z | Open edges, union | Open edges, union less `keepOutB` |
|---|---|---|
| −2 (flush with the leaf top) | 2 | 2 |
| −2.5 | 0 | 0 |
| −4 (the mounting face) | 0 | 0 |
| −6 | 0 | 0 |

`bore: 'round'` also gives 2, and `knuckles: 3` gives 1. A `centred` leaf with a box flush with its top gives 0. Two plain
boxes with coplanar tops give 0, and so does a slab-plus-cylinder stand-in for the leaf without the notch. So the case
needs a coplanar face and the notch's curved cut meeting on the box's edge line. This is a weld or T-junction case in the
boolean, the family `core-091`, `core-094` and `core-096` work in, not a hinge layout error.

Is it likely in use? It happens when a leaf is let into a body flush (a mortised hinge), with the body's top face level
with the leaf's.

## Reproduction

```js
import modeling from '@jscad/modeling'
import { evaluateOp } from 'src/core/kernel/index.js'
import { makeWatertight, openEdgesOf } from 'src/core/kernel/watertight.js'
const leafA = evaluateOp('hinge.butt', {}).parts.leafA
const box = modeling.primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, -6.5] })
openEdgesOf(makeWatertight(modeling.booleans.union(box, leafA)), { limit: 5 }) // { openEdges: 2, where: [[-8.08, 0, -2], [8.08, 0, -2]] }
```

## Proposed fix

Find whether the open edge is in the union's output or in `makeWatertight`'s repair. If it is a sliver the weld leaves,
the repair's loop closing (`closeLeftoverLoops`) is the place. If it is the boolean, a hinge-side workaround is to stop
leaf A's notch exactly at the axis line (y = 0) so no notch edge lies on a box edge drawn to the axis. Prefer the general
fix.

## Affected files

- `src/core/kernel/watertight.js`, or `src/core/kernel/recipes/hinge.common.js` for the workaround.

## Testing

- The reproduction above returns 0 open edges, and a spec pins it (`hinge.butt.spec.js`'s keep-out proof can then use a
  box flush with the leaf top again).
- Re-run `core-091`'s and `core-094`'s sweeps (`bench/thread-cut-sweep.mjs`, the gear cut sweep), since a repair change
  touches them.
- **Acceptance scenarios to re-drive**: 11 (export and open elsewhere).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

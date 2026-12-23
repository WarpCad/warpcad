---
title: The export's watertight repair halves a deliberate thin skin
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-23 from `core-148`
depends: []
status: done
---


> **What shipped (2026-12-23).** The cause was not `fuseNearCorners` in `watertight.js`. Measured per pass on the 0.0101 case,
> the corner fuse and the T-junction pass kept 32,008.08 mm³ and `cleanFlatFaces` took it to 32,004.04: its step 3,
> `collapseShortSides`, collapses any outline side shorter than `SLIVER_RADIUS` (0.035 mm), and the skin's 0.0101 mm side
> collapsed, tilting its cut face into a wedge. The fix is in `src/core/kernel/flatFaces.js` (and `flatFaces.spec.js`), not
> `watertight.js`: `volumeMoved` measures the enclosed-volume change of a collapse, triangulated as the serializer will, and
> `collapsible()` refuses one whose change exceeds the existing `RENAME_BULGE` budget (1e-6 of the solid's volume). No new
> constant, weld radius untouched. Cases are in `watertight.spec.js` and `export.spec.js`. `docs/decisions/persistence-export.md`
> was not changed (the lane's docs were frozen at landing); the relative-budget limit is `core-151`.

## Problem

`core-111` keeps a skin thicker than 0.01 mm on purpose (a sacrificial layer, a living hinge). The kernel keeps it
exactly, but the export's repair (`makeWatertight` in `src/core/kernel/watertight.js`, weld radius from the
serializer's snap, about 0.0004 mm here) then **turns the skin into a wedge with half its volume**: one edge's
corners are fused, so the cut face runs from `y = 0.0101` at `x = 20` down to `y = 0` at `x = 40` instead of staying
parallel. The exported STL, `massPropertiesOf` and `voxelize` (all three call `makeWatertight`) read the wedge.

**Reproduced 2026-12-23** by `node bench/analysis-tet-mesh.mjs <scratch folder>`, row `near-flush-0.0101`: two 40 mm
cubes overlapping by 20 mm in X, the second missed by 0.0101 mm in Y, union. Kernel volume 32,008.08 mm³, after the
repair 32,004.04 mm³ (the 0.0101 mm skin over a 20 × 40 face is 8.08 mm³; the wedge keeps 4.04). The same cubes at
other misses, probed on the same path:

| miss, mm | kernel volume, mm³ | after repair, mm³ |
|---|---|---|
| 0.0101 | 32,008.08 | 32,004.04 |
| 0.02 | 32,016 | 32,008 |
| 0.025 | 32,020 | 32,010 |
| 0.03 | 32,024 | 32,012 |
| 0.035 and thicker | exact | exact |

So a skin up to about 0.03 mm (some 75 times the weld radius) loses half its thickness. At 0.001 mm the cut goes
through under `core-111`'s rule and nothing is left to damage.

## Affected files

- `src/core/kernel/watertight.js` (`fuseNearCorners`, the corner-fuse pass that runs before the T-junction pass)
- `src/core/kernel/watertight.spec.js` and `src/core/export.spec.js` (new cases)
- `docs/decisions/persistence-export.md` only if the fix changes the repair's stated limits

## Proposed fix

Find which pass fuses the skin's corners: the skin's two faces are 0.0101 mm apart, far outside the 0.0004 mm weld
radius, so a corner should never fuse across it. Candidates are the near-corner fuse measuring distance to the wrong
corner (a corner a fraction of a weld from the *edge* of the wedge's long side, not its end), or the fuse chaining
(A to B, B to C) until the far corner lands within reach. Make the fuse move no corner further than the weld radius
from where it started, and decide from a test whether a skin thinner than twice the weld may fuse at all (below 0.001
mm `core-111` has already removed it). Do not widen the weld radius: `io-031` measured that doing so opens holes.

## Effort

M

## Testing

- **Unit**: the table above as a case list (miss of 0.0101, 0.02, 0.025, 0.03, 0.035 and 0.05 mm): volume after
  `makeWatertight` equals the kernel's within 1e-6 relative, zero open edges, and the skin's cut face stays parallel
  (its two corners at `x = 20` and `x = 40` have the same `y`). Add the cubes missed along each axis and a rotated
  pair.
- **Regression surface:** closed finding `core-111`: re-run its reproduction (two 40 mm cubes, Subtract, offsets 0,
  0.00002, 0.001, 0.0057 and 0.0099 mm read 20 mm in X; 0.0101, 0.05 and 0.4 mm keep the skin) against the new code,
  and also `io-031` (a hole opened by a wider weld) and `io-004`'s eight shapes (0 open edges).
- **E2E:** none new; the export spec that covers a boolean result is `e2e/export-ui.e2e.js`, run in the rotating pair.
- **Acceptance scenarios this could break:** the boolean and export scenarios in `TODO/ACCEPTANCE.md`, re-driven.
- **Engines:** kernel and export numerics, Node unit tests only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

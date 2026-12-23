---
title: The thin-skin guard in the export repair is a relative budget: a skin wedges again in a body of 140 mm or more
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-23 from `core-149`
depends: []
status: open
---

## Problem

`core-149` stopped the export's repair from halving a deliberate thin skin. The fix is a volume guard in
`collapseShortSides` (`src/core/kernel/flatFaces.js`): a short outline side is collapsed only when the enclosed-volume
change stays under `RENAME_BULGE`, which is 1e-6 of the solid's volume. The budget is **relative**, so it grows with
the body. The same 20 x 40 mm skin, 0.0101 mm thick, moves 2.69 mm³ when one side collapses; that is under 1e-6 of
the solid once the solid is a cube of about 140 mm or more, and the collapse is allowed again, so the skin wedges
(half its volume) in a large body. `makeWatertight` serves the STL/OBJ/GLB export, `massPropertiesOf` and `voxelize`.

## Affected files

- `src/core/kernel/flatFaces.js` (`volumeMoved`, `collapsible`, `RENAME_BULGE`)
- `src/core/kernel/watertight.spec.js` and `src/core/export.spec.js` (a 150 mm and a 300 mm case)
- `docs/decisions/persistence-export.md` if the repair's stated limits change

## Proposed fix

Cap the budget at `min(1e-6 x solid volume, C)` with `C` an absolute volume tuned from the shapes `core-149` measured
(dense-scan cutter faces 1.3e-5 to 1.9e-5 of their solid, M6/M8 thread cutters 8e-6 to 1.5e-5, hinge-leaf rows 1.3e-5
to 2.5e-4, a merged gear pair 2.8e-5 and 7.2e-5): `C` must still let the repairs those shapes need through, so it is
tuned against `bench/watertight-equivalence.mjs`, `io-004`'s eight shapes and the thread, hinge and gear specs. Do not
widen the weld radius (`io-031`).

## Effort

M

## Testing

- **Unit**: the 0.0101 mm skin in cubes of 100, 140, 200 and 300 mm: volume after `makeWatertight` equals the kernel's
  within 1e-6 relative, 0 open edges, cut face parallel.
- **Regression surface:** closed findings `core-111`, `core-149`, `io-031` and `io-004`'s eight shapes; the equivalence
  bench against HEAD.
- **Acceptance scenarios this could break:** 4, 5, 11 and 26, re-driven.
- **Engines:** Node unit tests only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

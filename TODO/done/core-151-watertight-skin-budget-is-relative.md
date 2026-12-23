---
title: The thin-skin guard in the export repair is a relative budget: a skin wedges again in a body of 140 mm or more
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-23 from `core-149`
depends: []
status: done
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

## As built

- **Rule.** `cleanFlatFaces` (`src/core/kernel/flatFaces.js`) now uses a budget of
  `min(RENAME_BULGE x |solid volume|, BULGE_CAP_MM3)`, with `BULGE_CAP_MM3 = 0.1` mm³. It gates both the collapse
  check and the renamed-face bulge check. Weld radius, `SLIVER_RADIUS` and `MOVE_CAP` are unchanged (`io-031`).
- **Why C = 0.1 mm³.** Measured over the 55 spec files that reach the pass: the largest real collapse the relative
  budget let through moved 0.0502 mm³ (a 25 x 25 x 75 mm cube cut through the dense scan), the largest rename bulge
  0.0451 mm³ (the same cut). The skin's collapse moves 2.693 mm³. C is 2.0 times the largest real repair and 27 times
  under the skin, so it separates them.
- **Tests.** `watertight.spec.js` (100, 140, 200, 300 mm cubes: volume within 1e-6 relative, 0 open edges, cut face
  parallel) and `export.spec.js` (150 and 300 mm; the snapped value is computed, the grid at 300 mm being 0.003 mm).
  Red against the old budget (5 failed: 140/200/300 watertight; 150/300 export), green after.
- **Equivalence bench.** `node bench/watertight-equivalence.mjs --compare before.json` against clean HEAD:
  `IDENTICAL — 10 shapes, every repaired vertex list and every written STL / OBJ / GLB byte unchanged.`
  `io-004`'s shapes are in it.
- **Limit, recorded and not fixed.** The cap is absolute, so a skin under about 30 mm² (0.0101 mm thick) in a body
  over about 46 mm across is still read as a sliver and loses at most 0.1 mm³. It is stated in the module comment
  and in `docs/decisions/persistence-export.md`, "a thin skin in a large body".
- **Acceptance (by spec, not hand-driven; no UI changed).** Scenarios 4, 5, 11 and 26 are covered by
  `e2e/boolean-operations.e2e.js`, `e2e/pi-hole-subtract.e2e.js`, `e2e/export-ui.e2e.js` and
  `e2e/import-model.e2e.js`, run in the full rotating-pair run.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

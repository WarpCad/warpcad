---
title: Exporting a gear pair or planetary set writes an STL with open edges, though every part is closed
category: core
kind: finding
priority: high
model: opus
depends: []
status: done
---

**Shipped 2026-11-27.** The mark option: the gear pair, bevel pair, worm pair and planetary recipes declare their parts
separate, and an export writes one closed shell per visible part; every other group is still unioned. The open-edge
counts below were taken off the origin from the Library defaults; read from the STL bytes before the fix they were
196 (gear pair) and 384 (planetary set), and 0 after. `check_printability` judges the same shells. glTF writes one named
mesh per part. `docs/gears.md` gained **Printing pairs and sets**, and `e2e/gears.e2e.js` reads the downloaded STL.
Filed: `core-089` (a merged or holed set is unioned again).

## Problem

Export reduces a group body to one solid before repairing it: `solidsForExport` calls `toGeom3`, which unions the parts
(`src/core/export.js`, `src/core/kernel/group.js`). On gear assemblies that union leaves edges the T-junction repair
cannot close. Measured 2026-11-27 (`core-049`) with `openEdgesOf(makeWatertight(...))` at Library defaults:

| Body | Open edges, each part | Open edges, as exported |
|---|---|---|
| Gear pair | 0 | 318 |
| Planetary set | 0 | 380 |
| Planetary set, no carrier | 0 | 860 |
| Planetary set, 0.2 mm backlash | 0 | 247 |
| Worm pair, bevel pair | 0 | 0 |

The union also **joins parts that touch**: at the Library default (zero backlash) the exported planetary set has 6
separate shells instead of 9, with the three planets fused to the ring, so a slicer cannot separate them. With 0.2 mm
backlash it has all 9. `docs/gears.md` says printing a planetary set is not ready; remove that paragraph here.

The backlash row shows parts that do not touch still come out open. The file a browser downloaded from a placed
planetary set had 209 unmatched edges, all on the gears' top face. A slicer may repair these, or may not. The gear pair
has been reachable in the app since `ui-057`.

## Affected files

- `src/core/export.js` (`solidsForExport`, `exportBodies`), `src/core/kernel/group.js` (`toGeom3`, `drawnSolidOf`),
  `src/render/export.js` (glTF shares the refusal rules), `docs/gears.md` (Planetary gear set)

## Proposed fix

Do not union parts that cannot overlap: write each part's repaired solid into the same file (the serializer already
takes several solids). Decide how "cannot overlap" is established, since parts of other groups do overlap and need the
union. Options to measure: bounding boxes plus an exact test, or a per-recipe "separate parts" mark on the group.

## Effort

M

## Testing

- Numerics: `exportBodies` output of a gear pair, a planetary set (with and without carrier) and a group of two
  overlapping cubes has no unmatched edge; the default planetary set exports as 9 shells; the overlapping cubes still
  export as one shell.
- Acceptance scenario 11 (export), plus `core-049`'s sweep sizes. All engines are not needed (core only).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

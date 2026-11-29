---
title: The printability check reports thin walls on every helical gear
category: core
kind: finding
priority: medium
model: opus
depends: []
status: done
---

> **What shipped (2026-11-29).** Cause confirmed: every reported spot was a ray cast a few microns from the edge
> where a sloped flank meets an end face, leaving through the other face at about 66° (47° at a 45° helix). `wallThickness`
> (`src/core/kernel/measure.js`) now drops a hit as a corner when the two faces meet at 2·asin(1/3) ≈ 38.9° or more
> (`CORNER_COS` = 7/9: a nozzle line fills such a corner to within one line width of its tip) **and** a second ray, run
> along the sample's own face toward the exit face, leaves the solid within 1.5× the wall ray (`isCornerHit`). The second
> test replaced a plane-intersection probe that failed on a twisted gear's long root slivers; it keeps a thin ceiling over a
> diamond hole, whose faces lean together but never meet. Knife edges under 38.9° (a wing's trailing edge) are still thin.
> Helical, herringbone (with and without a groove), 45° helical and helical ring gears now report no thin wall. The wing's
> thinnest wall reads 0.01 mm mid-span instead of 0.002 mm at its root corner, so the docs stills of that warning were
> regenerated and `e2e/ai-scripted.e2e.js` matches the number with a pattern. Thread rods still read about 0 mm at their
> pointed crests (about 32°) and run-outs (about 13°), which are real knife edges in the mesh; see OWNER.md Q-item.

## Problem

`check_printability` reports five errors, *Wall 0.01 mm thick … thinner than the 0.4 mm nozzle, so it will not print there*,
on any helical spur gear. Measured 2026-11-28 during `ai-054`, on a dropped 24-tooth, module 2, 10 mm thick gear:

| Tooth style | Watertight | Thinnest wall | Errors |
|---|---|---|---|
| Straight | yes | 2.11 mm | 0 |
| Helix 25° | yes | 0.0075 mm | 5 |
| Herringbone 25° | yes | 0.0104 mm | 5 |
| Herringbone 25°, 2 mm groove | yes | 0.0071 mm | 5 |

The points reported sit at or next to the top and bottom faces. The likely cause, **not confirmed**, is the wall sampler
(`src/core/kernel/measure.js`) casting a ray from a sloped flank next to a face, where it leaves through that face after a very
short distance. A person or a model is told a printable gear will not print, and a model may try to repair it.

## Affected files

- `src/core/kernel/measure.js`, `src/core/buildVolume.js`, and their specs

## Proposed fix

Reproduce on the smallest solid with a sloped face meeting a flat one (a twisted extrusion), confirm the cause, then exclude a
hit that is only the edge between two faces meeting at an angle, while still reporting a real thin wall of the same size.

## Effort

M

## Testing

- Unit: a helical gear reports no wall error; a 0.2 mm wall on a twisted solid still does.
- Acceptance scenarios this could break: 11. Kernel measurement: all three engines through the rotating pair.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

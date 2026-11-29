---
title: The printability check reports thin walls on every helical gear
category: core
kind: finding
priority: medium
model: opus
depends: []
status: open
---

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

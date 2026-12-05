---
title: Make the Pi 2 and 3 HDMI socket 6.5 mm tall
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: open
---

## Problem

On `raspberrypi.bplus` models 2 and 3 the `hdmi` block stands 7.4 mm above the board. Raspberry Pi's mechanical drawings
for the B+, 3B and 3B+ all give `Z-Height=6.5` for it (read 2026-12-05:
<https://datasheets.raspberrypi.com/rpi/raspberry-pi-b-plus-mechanical-drawing.pdf>,
<https://datasheets.raspberrypi.com/rpi3/raspberry-pi-3-b-mechanical-drawing.pdf>,
<https://datasheets.raspberrypi.com/rpi3/raspberry-pi-3-b-plus-mechanical-drawing.pdf>). It is the one component height of
those compared that is more than 0.5 mm out; a case cut from it gets a taller opening than needed. 7.4 is V1's.

## Affected files

- `src/core/kernel/tables/rpi-parts.js` (`hdmi`)
- `src/core/kernel/recipes/raspberrypi.bplus.spec.js` and its V1 fixture

## Proposed fix

Set the height to 6.5. Keep the 15 x 11.57 footprint: the drawings do not dimension it.

## Effort

S

## Testing

Unit, tolerance 0.001 mm: `hdmi` on models 2 and 3 is 6.5 tall with its underside on the board top; the V1 fixture diff
names it. **Acceptance**: none. **Regression surface**: `core-014`'s part names and `core-064`'s drill parts.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

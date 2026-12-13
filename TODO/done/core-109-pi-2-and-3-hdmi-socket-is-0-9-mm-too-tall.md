---
title: Make the Pi 2 and 3 HDMI socket 6.5 mm tall
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: done
---

> **Retirement note (2026-12-13):** shipped as proposed: `hdmi` on models 2 and 3 is 15 x 11.57 x 6.5 mm. The V1
> fixture is V1's own output, so it was not edited; `raspberrypi.bplus.spec.js` names the two departures
> (`CORRECTED_MAX_Z_MM`). Two digests in `tessellation-legacy-golden.json` (`raspberrypi.bplus:2` and `:3`) were
> regenerated. No acceptance scenario names a model 2 or 3 Pi. The app was driven by hand-written script: a Pi 2 and
> then a Pi 3 read 6.5 on the HDMI part, and a Pi 2 drilled a plate with `hole1` and `hole2` (`core-064`).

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

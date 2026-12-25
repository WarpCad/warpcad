---
title: Preassign filaments in OrcaSlicer, and keep part names in Bambu Studio and OrcaSlicer, through slicer metadata
category: io
kind: finding
priority: medium
model: sonnet
milestone: none — held on OWNER.md M50 (filed 2026-12-25 by `io-066`)
depends: []
status: open
---

> **Held until OWNER.md M50 is answered.** Everything below was read from the slicers' source, not tried. M50 says which slicer
> the owner uses and what it really does with a WarpCad 3MF; this may then be unnecessary, or shaped differently.

## Problem

The owner asked for a 3MF that keeps colours for a multicolour printer (`io-066`). From the source of OrcaSlicer v2.5.4
(`docs/decisions/persistence-export.md`, "What the slicers read"), a coloured group should open as one object with a part per
colour, but **the filament for each part has to be picked by hand**: only a body of a single colour gets its filament. The
parent object cannot carry a colour (the 3MF core specification forbids `pid` on an object made of components). Bambu Studio
and OrcaSlicer also name the parts after the object with a number, not by our part names.

## Proposed fix

1. Read M50's answer first. If the colours and parts already arrive as the owner needs, close this.
2. Record what Bambu Studio and OrcaSlicer read from `Metadata/model_settings.config` (per-part `extruder` and `name`), from
   their source at the version the owner has, then write it from `src/io/meshFormats/threeMfWrite.js`. Extruder numbers follow
   the order of the colours in the file.
3. Check that the extra part does not change what PrusaSlicer, Cura or WarpCad's own reader do.

## Testing

- **Unit:** the metadata names every part once, numbers colours in file order, and escapes names; the geometry parts are
  byte-identical to before.
- **Owner:** repeat M50 with the new file.
- **Acceptance scenarios that could break:** 11 and 31.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

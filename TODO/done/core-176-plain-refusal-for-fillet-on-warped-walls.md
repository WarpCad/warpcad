---
title: Refuse Fillet and Chamfer on curved Loft walls in plain words
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: [core-171]
status: done
---

**Shipped 2026-12-27.** The sweep is unchanged and accepts the same shapes. When it fails and a sloped or curved
surface reaches into the radius, the message is replaced (`src/core/kernel/fillet.js`, not `offset.js`):

> Fillet needs walls square to the face for 2 mm back from it, but here they slope or curve: pick another face, or on
> a Loft, add a slice with the same outline more than 2 mm past that end.

It covers more than the Problem below names: leaning flat walls, cones and spheres said "not prismatic" too, and
curved Lofts also showed raw kernel text ("geometry is not closed at vertex …"), "a wall of this face is only 0.00mm
wide" and "slices do not correspond". A real limit on the radius (a thin wall, a closing hole, a radius that spans
the part) keeps its own message. Over ten curved or leaning Lofts, 832 of 844 refusals give the sentence and the rest
are real radius limits. A step inside the radius keeps the old text (`core-188`). Walls that lean without changing
the area are accepted and built wrong, as before (`core-187`).

## Problem

A rim Fillet or Chamfer on a Loft whose walls are curved is refused with the kernel's own message (for example "not prismatic"), which does not say what about the shape is wrong or what to do. `core-171` added one more refused case (rectangle to rhombus to rectangle at 0.2 and 0.5 mm).

## Affected files

- `src/core/kernel/offset.js` and the rim recipes; the operation popovers that show the refusal

## Proposed fix

Detect curved (non-prismatic) walls once and refuse with one sentence that names the cause and a way out.

## Testing

- **Unit:** the refused Lofts give the one sentence.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`, all three engines.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

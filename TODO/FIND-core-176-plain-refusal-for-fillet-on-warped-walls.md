---
title: Refuse Fillet and Chamfer on curved Loft walls in plain words
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: [core-171]
status: open
---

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

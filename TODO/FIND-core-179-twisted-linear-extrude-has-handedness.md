---
title: A twisted Linear extrude is bigger one way than the other
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: [core-171]
status: open
---

## Problem

A 20 mm square extruded Linear, 20 mm tall, is 7,898 mm3 with a Twist of +30 degrees and 8,098 mm3 with -30 degrees (measured 2026-12-26 through `create` and `measure`). A true twist keeps the section, so both should be 8,000 mm3. The same diagonal bias as `core-171`, on the gear path (`twistedExtrude`).

## Affected files

- `src/core/kernel/registry.js` (`twistedExtrude`) and `registry.spec.js`

## Proposed fix

Split warped walls as `kernel/loft.js` does, or choose the number of steps and the split so the two directions match. Gears use this path: state what changes for them.

## Testing

- **Unit:** +30 and -30 degrees give the same volume, closed; gear volumes checked.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

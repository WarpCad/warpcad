---
title: A twisted Linear extrude is bigger one way than the other
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: [core-171]
status: done
---

**Shipped 2026-12-26.** Each step of a twisted extrude now gets walls that do not lean with the direction of the turn
(`src/core/kernel/twist.js`): the diagonal that widens the outline where the sides are short (most gear teeth), and a
point at the middle of the wall where they are long. Sketch twists and helical and herringbone gears use it. A 20 mm
square twisted 30 degrees either way is 7,998.1 mm3, where it was 7,898.4 and 8,097.8. Worm gears are unchanged
(`core-193`), and later cuts through a twisted sketch leave more near-coincident points (`core-194`). The options
and figures are in `docs/decisions/geometry-kernel.md`; the change to saved gears is `Q327`.

**For the release notes** (`CHANGELOG.md` is generated from commit subjects):

> A saved twisted model can change size slightly when next opened. A twist to the left and the same twist to the right
> now give the same size. Twisted sketches change by up to about 3 %, right-hand helical gears by up to about 0.6 %
> (right-hand helical ring gears about 1 %), herringbone gears about 0.2 %, and left-hand gears by under 0.1 % (ring
> gears 0.3 %). Worm gears are not changed.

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

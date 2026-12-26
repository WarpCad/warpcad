---
title: A twisted Loft jumps near 64 degrees as the solid slips to the next corner
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (found while building core-168)
depends: [core-168]
status: open
---

## Problem

Sweep the upper slice's **Twist** on a Loft from a 20 x 10 mm rectangle to a 16 x 6 mm one, 6 mm up. Between 64.6 and
64.7 degrees the upper outline is joined from the next corner, so the solid changes shape all at once. It did this
before core-168 too. Since `core-171` the built solid has the smooth walls' volume:

| | 64.6 degrees | 64.7 degrees | Step |
|---|---|---|---|
| Built solid, before core-168 | 366.8 mm3 | 920.5 mm3 | 553.7 mm3 |
| Built solid, after | 712.1 mm3 | 935.6 mm3 | 223.5 mm3 |
| Smooth walls, before | 677.1 mm3 | 775.6 mm3 | 98.5 mm3 |
| Smooth walls, after | 712.1 mm3 | 935.6 mm3 | 223.5 mm3 |

**Since `core-172`, this reaches more Lofts.** With one extra point in the middle of a side on the upper rectangle, the
Twist sweep used to be smooth (913.0 mm3 at 64 degrees, 913.1 at 65) and now jumps from 714.7 to 936.4 like the 4-point
Loft. The starting corner is now chosen in `planLoft`.

## Affected files

- `src/sketch/resample.js` (`rotateToMatch`, `lineUpShift`) and `resample.spec.js`

## Proposed fix

The typed Twist is known where the slices are built, so match starting corners on the outlines before the twist and
turn afterwards, or pass the twist in as the expected turn. Keep `sketch-010` (twist sign).

## Testing

- **Unit:** the sweep from 0 to 90 degrees has no step above a stated tolerance; 0 degrees stays 872 mm3. Run the sweep again with a fifth point in the middle of a side of
  the upper outline.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`, two Twist values either side of 64.65.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-010`.
- **Documentation:** none unless what a user sees changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

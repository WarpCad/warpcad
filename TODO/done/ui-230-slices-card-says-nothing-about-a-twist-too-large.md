---
title: The Slices card says nothing when a Twist is too large to be followed
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-173)
depends: [core-173]
status: done
---

**What shipped (2026-12-27).** As proposed, with one change to the advice. "Add a slice in between" is not enough by
itself: a new slice has Twist 0, which can leave the whole turn above it, so the sentence names the Twist to give it
(halfway between the two). `loftRings` reports the pairs it joined with the Twist on, the preview worker passes them back
with the solid it already builds (nothing is matched twice), and the upper slice's row says: "Too much twist from Slice 1
to follow, so other corners are joined. Bring the two Twists closer, or add a slice in between with Twist 75°." Done stays
enabled and the built solid is unchanged (the same ring lists for 1,500 random Lofts before and after). On 3,000 random
pairs of each kind the warning never fired under a 30° turn, and a halfway slice cleared 479 of 482 regular cases and 663
of 748 irregular ones; where it does not, the message names the next pair. Filed `ai-096`: the assistant is not told.

## Problem

Past a certain turn between two slices the straight walls would cross, so `loftRings` joins the corners as if the outline
had been drawn turned. A 16 x 6 mm rectangle over a 20 x 10 mm one with Twist 150 looks like a turn of 30 degrees the
other way, and nothing says so.

## Proposed fix

Have the Loft report which pairs fell back, and show a plain sentence on the slice's row in the **Slices** card: the twist
is too large to follow, add a slice in between.

## Affected files

- `src/sketch/resample.js` (`loftRings`), `src/components/sketch/SlicePanel.vue`

## Testing

- **Unit:** the rectangle pair at 150 degrees reports the pair; at 90 degrees it does not.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** phone, tablet and laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Documentation:** `docs/sketch-mode.md`, "How much a Loft can twist between two slices" (the message replaces "no
  message says so").

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

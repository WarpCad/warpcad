---
title: Refuse a Fillet or Chamfer that reaches past a step in plain words
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-176)
depends: [core-176]
status: done
---

**Shipped 2026-12-27.** Only the words change. When the sweep fails on a changing or empty section and a flat surface
square to the face lies inside the radius, the message is (`stepSentence`, `src/core/kernel/fillet.js`):

> Fillet reaches 3 mm in from the face, but the shape has a step or floor 2 mm in: the radius must be less than 2 mm
> here, or pick another face.

The depth is read from the solid's polygons, the nearest one, rounded down to 0.001 mm. A radius 0.001 mm under it is
accepted unless the face is also too narrow (`core-211`); the depth itself is refused. A flare reads "the flare".
Under 0.01 mm no number is named. A slope or curve nearer the face than the step keeps the `core-176` sentence. A step
under 1 % of the area is still built wrong (`core-205`).

## Problem

A rim Fillet or Chamfer whose radius reaches past a flat shoulder or floor, with every wall upright, still shows the
kernel's own text: *the solid is not prismatic over the rim band — cross-section area changes from … see the core-003
addendum …*. For example a 20 mm cube with a 6 × 6 × 2 mm boss on top and a 3 mm Top Fillet. `core-176` reworded
only sloped and curved walls, where the cause is different.

## Affected files

- `src/core/kernel/fillet.js`, `src/core/userReason.js`

## Proposed fix

One sentence naming the step and the way out (a radius smaller than the distance to the step). Check that the smaller
radius really works before naming it.

## Testing

- **Unit:** the stepped cube gives the sentence, and a radius under the step is accepted.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

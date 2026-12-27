---
title: Refuse a Fillet or Chamfer that reaches past a step in plain words
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-176)
depends: [core-176]
status: open
---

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

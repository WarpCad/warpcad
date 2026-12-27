---
title: A Loft between two symmetric outlines can lean to one side
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-178)
depends: [core-178]
status: open
---

## Problem

Where both outlines are each their own mirror image, as a rectangle and a circle or a hexagon, the walls can lean one
way, so the solid is not quite symmetric. The volume is the same either way round. Two starts tie and the old one
(farthest +X) is kept.

## Affected files

- `src/sketch/resample.js`, `resample.spec.js`

## Proposed fix

Match from the line of symmetry, not from one of the two tied corners, when both outlines share it.

## Testing

- **Unit:** rectangle to circle and rectangle to hexagon give rings that are mirror images of themselves.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `core-168`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

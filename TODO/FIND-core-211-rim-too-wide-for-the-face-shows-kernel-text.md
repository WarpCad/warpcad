---
title: A Fillet or Chamfer too wide for a narrow face still shows the kernel's own text
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found while building core-188)
depends: [core-188]
status: open
---

## Problem

A radius too large for the width of the face reads, in the popover, *radius 4mm is wider than the cross-section can
absorb — an inset of 4.000mm collapses it (area 0.0000mm², down from 1.2500mm²). Use a smaller radius.* It can follow
the `core-188` sentence: an L-shaped part (a 20 × 10 × 10 mm base with an 8 × 10 mm upright) says a 12 mm radius must
be less than 10 mm, and 9 mm then gets this text, because the upright is 8 mm wide. So does a 1 × 1 × 5 mm boss at any
radius from 0.5 mm up to its step.

## Affected files

- `src/core/kernel/fillet.js`, `src/core/userReason.js`

## Proposed fix

One plain sentence that says the face is too narrow and, where the section gives it cheaply, the radius it can take.

## Testing

- **Unit:** the two shapes above give the sentence; the number named, if any, is accepted.
- **E2E spec:** `e2e/fillet-chamfer-operation.e2e.js`.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

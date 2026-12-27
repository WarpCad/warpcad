---
title: "On a second slice, webkit-tablet drops canvas presses made at once after arming Line"
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found landing core-174). Parked 2026-12-27 (filing bar): the test was already made to wait; a person does not press that fast
depends: [core-180]
status: deferred
---

## Problem

`e2e/sketch-primitive.e2e.js`, "Loft looks past side points on different sides of two 5-point outlines" (`core-180`)
failed every time on `webkit-tablet`. After adding a second slice and arming **Line**, the first two presses on the
canvas, about 65 ms apart, added no point (`data-sketch-chain-points` stayed `0` with the tool `line` and the canvas
under the pointer), so the outline never closed. Presses about 0.2 s later worked, and so did a 1.5 s pause. Why the
early presses are dropped is not known. `core-174` made the test press its first point until the chain shows it.

A person is unlikely to press that fast, but a dropped press with nothing to say so would be a fault.

## Affected files

- `src/render/sketchDraw.js`, `src/components/viewport/Viewport.vue`, `e2e/sketch-primitive.e2e.js`

## Proposed fix

Find what drops the press. If it is the app, fix it and take the retry out of the test.

## Testing

- **E2E spec:** `e2e/sketch-primitive.e2e.js` on `webkit-tablet`, without the retry.
- **Acceptance scenarios this could break:** those that draw a sketch.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

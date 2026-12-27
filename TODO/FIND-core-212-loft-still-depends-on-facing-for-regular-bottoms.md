---
title: A Loft over a circle, a regular polygon, a rounded outline or a gear still depends on which way it faces
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-191)
depends: [core-191]
status: open
---

## Problem

`core-191` chose the bottom start from the outline's own shape for irregular polygons and wing sections. It left these on
the old rule, so turning both outlines together, or mirroring both in a slanting line, can still change the solid:

- A bottom outline that is a circle, an ellipse, a rounded rectangle, a regular polygon of five or more corners, or has
  more than 14 hull corners (a gear). A 5 mm radius circle under a 16 x 6 mm rectangle, 6 mm up, is 515 mm3, and 424 mm3
  with the rectangle turned a quarter turn.
- Three slices with a small Twist, by at most 7.6 % (measured by script on random shapes); other multi-slice cases by at
  most 0.034 %.

## Affected files

- `src/sketch/resample.js` (`startCandidates`, `planLoft`), `resample.spec.js`

## Proposed fix

Take the start on a circle or regular polygon from the other outline, not from the plane's X axis. `core-191` measured
what the simple routes cost: trying every corner of a regular polygon changed 38 of 72 regular-under-rectangle Lofts, by
up to 24.5 %, and trying every far point of a rounded rectangle changed 24 of 45. Saved Lofts would change again, so
measure how many before building it.

## Effort

M

## Testing

- **Unit:** circle under rectangle and hexagon under rectangle, turned by 90 degrees and by an odd angle, give the same
  solid, turned.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-168`, `core-178`, `core-191`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

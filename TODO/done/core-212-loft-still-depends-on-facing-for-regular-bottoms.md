---
title: A Loft over a circle, a regular polygon, a rounded outline or a gear, under an outline not symmetric the same way, still depends on which way it faces
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-191)
depends: [core-191, core-192]
status: done
---

**Shipped (2026-12-28).** The start of a circle, ellipse, slot, rounded rectangle, regular polygon of five or more
corners or gear is now taken from the rings above, not from the plane's X axis: its vertices are ranked by how well those
rings match from there and the best are planned (64 pair plans, at least 8 starts). Driven by script on a production
build, Chromium, Firefox and WebKit 1440x900: a 5 mm radius circle under the L is 617.836 mm3 as drawn and with the L
turned a quarter turn (before: 581.62 as drawn), and a 10 mm radius circle under a 30 mm NACA 2412 is 1213.676 (before
1128.477); each unioned with a Cube exported with 0 open sides. **Saved Lofts with such a bottom under an outline not
symmetric the same way change shape**, asked in `TODO/OWNER.md` Q342. Rules, figures and leftovers are in
`docs/decisions/geometry-kernel.md`, `core-212`.

Limits: some Lofts of three slices (an ellipse under an S by 6.7 %), Lofts needing more than 256 shared stations, and two
like polygons or gears half a tooth apart with a Twist can still depend on facing. No rounded rectangle was drawn in the
app (the Sketch tools have no corner radius).

**For the release notes** (`CHANGELOG.md` is generated from commit subjects): "A Loft from a circle, a regular polygon, a
rounded outline or a gear is now the same solid whichever way both outlines face; some saved Lofts change shape."

## Problem

`core-191` chose the bottom start from the outline's own shape for irregular polygons and wing sections. `core-192` then
made a Loft whose outlines are all symmetric in the same direction independent of facing, whatever its offsets. Turning
both outlines together, or mirroring both in a slanting line, can still change the solid in these:

- A bottom circle, ellipse, rounded rectangle, regular polygon of five or more corners, or outline of more than 14 hull
  corners (a gear), under an outline **not** symmetric in the same direction: an L, an irregular outline, or a hexagon
  under a rectangle drawn turned 20 degrees. A 5 mm radius circle under a 15 x 20 mm L with 4 mm arms, 6 mm up, is
  582 mm3, and 610 mm3 with the L turned a quarter turn (driven in the app, `core-192`).
- Lofts that need more than 256 shared stations.
- Three slices with a small Twist, by at most 7.6 % (measured by script on random shapes before `core-192`); other
  multi-slice cases by at most 0.034 %.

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

- **Unit:** circle under an L and hexagon under an irregular outline, turned by 90 degrees and by an odd angle, give the same
  solid, turned.
- **E2E spec:** `e2e/sketch-primitive.e2e.js`.
- **Viewports and engines:** laptop; all three engines.
- **Acceptance scenarios this could break:** 9, 17, 38.
- **Closed findings re-run:** `sketch-008`, `sketch-010`, `core-168`, `core-178`, `core-191`, `core-192`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Strength check bends a lightened mesh that is only pulled straight
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-28 (asked for by the owner; noted by core-202)
depends: [core-202]
status: open
---

## Problem

**Analyse → Strength check** turns the chosen side into a point with `sidePointOf`: the average of the vertices at that
side's extreme. On a mesh from Lighten, what is left of an end face is off the middle (`core-201`), so a straight pull is
applied off the bar's axis and read as bending, with no message. Driven in the built app by `core-202` (Chromium and
WebKit, 1440 x 900): on the `pull` mesh (80 x 30 x 10 mm bar, held at -X, 200 lbf along +X, 40 % kept) the +X point is
(40, 2.11, 6) where the bar's is (40, 0, 5). As a cantilever pulled along +X it reads 48.9 MPa at an inside corner. The
plain bar is refused, because that load does not bend it.

`core-202` fixed the same fault in Stress analysis and saves the original faces' middles with each new lightened mesh.
Strength check does not read them, and `docs/strength-checks.md` tells people to use Stress analysis instead.

## Affected files

- `src/stores/analysisPanel.js` (`strengthInputOf`, its caller), `src/core/analysis/sidePoint.js`, and their specs
- `src/core/analysis/loadLine.js` only if its reading of the middles has to change

## Proposed fix

Give `strengthInputOf` the middles from `loadLinesOf(document, body)` and use them for the held and loaded ends in place of
`sidePointOf`'s point, falling back to it for every other body. Settle two things by measuring:

- **One end saved, the other not.** The middles are saved only for faces Lighten loaded or kept. One corrected end and one
  uncorrected end must not read worse than today.
- **Beams.** `beamPointsOf` finds its two supports the same way.

## Interaction model

- **Precondition:** one body selected, a mesh Lighten landed. **Trigger:** Inspector → **Analyse** → **Strength check**.
  **Feedback:** the result, or the same refusal the plain bar gets.
- **Placement, selection response, selection count, small-screen behavior:** unchanged.

## Documentation

- **Page:** `docs/strength-checks.md`, "What it assumes" and "A lightened mesh": remove the advice that Strength check finds
  a lightened mesh's ends off the middle, for meshes that carry their middles.

## Effort

S

## Testing

- **Unit:** the `pull` mesh gets the plain bar's answer for the straight pull; a sideways load on it still gives a figure;
  a moved, turned and mirrored mesh does too; a body with no saved middles gives today's input exactly.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, if a landed mesh is cheap to have there.
- **Viewports and engines:** the three viewports and all three engines, through the rotating pair.
- **Acceptance scenarios this could break:** 38, 40.
- **Closed findings to re-run:** `core-202`, `ui-208`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Strength check reads a bar with one end corner rounded at many times the plain bar's stress
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-28 (found by core-214)
depends: [core-214]
status: done
---

**What shipped (2026-12-28).** As proposed, both together: a cut near a flat end of a tilted member is moved in to where
it clears the end and keeps the larger moment, the member is also cut parallel to that end, and the middle of an end is by
area (`sidePoint.js`). Also fixed, found on the way: a groove, notch or cross hole narrower than the gap between two
stations was never cut (`sectionProfile.js`), and `sectionOf` could lose a corner of a section (`cleanLoop`). The rounded
bar now reads 47.5 MPa sideways and 142 down, the plain bar 47.4 and 142; a 2 mm groove 5 mm deep near the held end went
from 142 to 1,590. Figures, rejected rules and limits: `docs/decisions/3d-print-analysis.md`, `core-215`. Parts that are
not straight can still read low, and `docs/strength-checks.md` says so.

**Release note.** Strength check could read far too low on a part with a narrow groove, notch or cross hole, and did not
notice it; it now looks between its sections and finds them. A bar with one rounded end corner no longer reads many times
too high.

**Driven (2026-12-28), by script, production builds.** Chromium, Firefox and WebKit at 1440 x 900, Chromium also at
820 x 1180 and 390 x 844, the same figures everywhere and no page errors: the rounded bar +Y 47.5, -Z 142, +X 3.56 MPa
(a build of `HEAD`: 560, 285, 24.5); the groove 1590 (`HEAD` 142); a 3 mm cross hole +Y 63.5 (`HEAD` 47.4); a shallow L
bracket held at its plate +Y 134, -Z 1620 (`HEAD` 128, 1050). Spec: `e2e/analysis-panel.e2e.js` (`core-215`) green on all
nine projects, red with the old source.

## Problem

When the load point of **Analyse → Strength check** is off the member's axis at all, `checkLoadCase`
(`src/core/analysis/loadCases.js`) cuts its first section at the held face square to a tilted line. That cut takes about
half the end, and the check reports "an inside corner where the depth steps from 30 to 15 mm, at the held end". The
point is off the axis because `sidePointOf` (`src/core/analysis/sidePoint.js`) averages the **vertices** at the side's
extreme, and one rounded corner adds many of them or moves them. No message says anything is wrong. It matters for the
Assistant's `check_strength` too, which calls the same check.

**Driven in the built app** (by script, production build, 2026-12-28): an 80 x 30 x 10 mm Cube, one vertical edge at +X
rounded r 2 (Subtract a 2 x 2 x 10 Cube from the corner, then Union a 4 mm Cylinder; Fillet rounds a whole face rim and
cannot round one edge), Strength check held at -X, 200 lb. The same on Chromium, Firefox and WebKit at 1440 x 900, and
on Chromium at 820 x 1180 and 390 x 844:

| Load | Plain bar | One corner rounded r 2 |
|---|---|---|
| Sideways +Y | 47.4 MPa | 560 MPa |
| Down -Z | 142 MPa | 285 MPa |
| Pulled +X | refused, rightly | 24.5 MPa |

In Node, on ordinary bodies (cantilever held at -X, 200 lbf at +X), with the corner drawn as one extruded outline, so the
figures differ from the app's:

| Body | Sideways +Y | Down -Z | Pulled +X |
|---|---|---|---|
| Plain 80 x 30 x 10 mm bar | 47.4 MPa | 142.3 | refused, rightly |
| Same, one end corner rounded r 2 | 471.4 | 284.7 | 36.7 |
| Same, one end corner rounded r 8 | 461.1 | 284.7 | 37.4 |
| 100 x 20 x 20, one end corner r 3 | 786.8 | 133.4 | 24.9 |

With the held point 1 mm inside the face the r 2 bar gives 46.9, 140.6 and 5.2.

## Affected files

- `src/core/analysis/loadCases.js` and `src/core/analysis/sidePoint.js`, with their specs

## Proposed fix

First take the sections near the held end so that a tilted line cannot cut half the end. After that, weigh the end's
middle by area instead of by vertices (`sidePointOf`). Measure the two together: the area average alone makes some right
answers wrong (a bar with a slot in its end goes from the right 47.4 to 560).

## Effort

M

## Testing

- **Unit:** the bodies above are within a few per cent of the plain bar; a real step near the held end is still read as an
  inside corner; a hook held at its plate is unchanged. `toBeCloseTo` tolerances.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, a bar with one rounded corner against the plain bar.
- **Acceptance scenarios this could break:** 38 and 40, and those that run Strength check.
- **Closed findings re-run:** `ui-208`, `core-214`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

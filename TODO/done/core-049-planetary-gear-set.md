---
title: Planetary gear set — sun, planets, ring and carrier from one parameter record
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-11-07 (all screw, thread and gear work), was M11
depends: [core-043, core-044]
status: done
---

**Shipped 2026-11-27** (un-parked because it was run by id). Differences from the plan below: the Library row, Inspector
fields, readouts and docs page are in this task, since `ui-057` had already shipped; **three** drive ratios are read out
(the text says four and lists three); helical sets give the planets and ring the hand the sun does not; the carrier plate
is assembled by `profile.extrudeShaft`, because cutting cylinders out of a cylinder left open edges at 25 of 917 swept
sets; the sun's D-flat, keyway, nut trap, hub, set screw and lightening holes are record params with no Inspector
control and no AI tool (`TODO/OWNER.md` Q145). Filed from this run: `core-088` (a group exports with open edges) and
`ai-053` (counts described to the AI as millimetres).

## Goal

A planetary set is the natural showpiece for the gear kit, and the hardest thing to get
right by hand — the tooth counts must satisfy two constraints at once. None of the user's
V1 projects builds one, but the internal-gear support in `jscad-gears` (the 96T ring
example) is half of it. "Done": `gear.planetary` builds a sun, `N` planets, a ring and an
optional carrier plate that all mesh and can be assembled without collision.

## Design

- **Constraints, enforced and explained**: ring `R = S + 2P` (geometry), and equal spacing
  needs `(S + R) / N` to be an integer. `src/core/gear/planetary.js` exposes
  `validPlanetCounts(S, P)` and, given a bad request, returns the *nearest valid* tooth
  counts as a suggestion in the error — never a silently mis-meshing set.
- **Placement**: planets sit on the carrier radius `(S+P)·m/2` at angles `k·360/N`; each
  planet's own phase comes from `core-044`'s `meshPhaseDeg` against the sun, then adjusted so
  the same rotation also meshes the ring. Derive and test that the single phase satisfies
  both meshes (it only does when the equal-spacing constraint above holds).
- **Ratios**: expose the four standard ratios as readouts (`ring fixed`: `1 + R/S`; `carrier
  fixed`: `−R/S`; `sun fixed`: `1 + S/R`), because choosing which member is held is the whole
  design question.
- **Named parts**: `sun`, `planet-1…N`, `ring`, `carrier` (plate with pin bores, a fixed
  small set), `pins`. All use `core-048`'s hub/bore options where relevant.
- **Helical option** reuses `core-042` (opposite hands for sun/planet vs planet/ring is
  *not* needed for planetary — same-hand helical on internal pairs; state the rule used).
- Out of scope: compound planets, differentials, cycloidal and harmonic drives.

## Interaction model

Written 2026-11-27 when the task was run: `ui-057` has shipped, so the Library row this file
mentions is a user-visible control.

- **Precondition**: none (creation).
- **Trigger**: Library → **Gears** → **Planetary gear set**, dragged into the 3D view; the
  preview follows the pointer and the set commits on release.
- **Feedback**: the set lands flat and selected, its parts listed under **Parts**. The
  Inspector shows **Sun teeth**, **Planet teeth**, **Planets**, **Module** and the other gear
  fields, and under **Derived sizes** the ring tooth count, carrier radius and drive ratios.
  A tooth combination that cannot mesh is refused under the field, with the nearest valid
  counts, and the set stays as it was.

## Documentation

`docs/gears.md`: a **Planetary gear set** row in "What you can place" and a section with a
worked example (12-tooth sun, 18-tooth planets, 3 planets: read ring 48 and the 5 : 1
ring-fixed ratio; try 5 planets and read the refusal and its suggestion). Remove "A
planetary set is not available yet." New pictures stay with `docs-021`.

## Affected files

- `src/core/gear/planetary.js` + spec, `src/core/kernel/recipes/gear.planetary.js` + spec,
  `src/core/kernel/registry.js`, `src/core/library.js`.

## Effort

L.

## Testing

- **Numerics**: `R = S+2P`; ratios for (S=12, P=18, R=48, N=3, 4) hold; `validPlanetCounts`
  agrees with brute force for S, P up to 60; nearest-valid suggestion is actually valid.
- **Interference proof**: boolean-intersect volume ≈ 0 between every adjacent pair (sun-planet,
  planet-planet, planet-ring) at 12 sun rotation angles; **negative control** with a count
  that violates equal spacing produces overlap or the named error.
- **Degenerate**: N = 1, N too large for the planets to fit without touching (planet-planet
  clearance), S < 6, P < 6.
- **Re-run**: `core-043` and `core-044` specs; scenarios 1, 3, 10. This is the heaviest
  gear recipe, so **measure** and record fold time at preview and export resolution, with a
  stated ceiling the spec enforces (Node).
- **E2E**: `e2e/gears.e2e.js` against `/` — drag **Planetary gear set** from the Library,
  read the ring teeth and ratios, change the planet count to an invalid one and read the
  refusal, fix it. All three engines and viewports (it touches the viewport and kernel).
- **Acceptance**: scenarios 1, 3, 10 (shared `registry.js` / `library.js`). No closed
  finding was filed against the gear subsystem other than `core-083` (sketch twist); the
  `ui-053` first-drag repro in `e2e/gears.e2e.js` is re-run.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

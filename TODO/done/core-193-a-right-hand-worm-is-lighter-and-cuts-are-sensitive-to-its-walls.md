---
title: A right-hand worm is lighter than a left-hand one, and cuts through a bored worm are sensitive to its walls
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-179)
depends: [core-179]
status: done
---

**Shipped 2026-12-27.** Worms are built with `buildTwist` with a `thread` option: a round hole on the axis does not
turn, the lands take the widening diagonal and the flanks the narrowing one. Both hands have one volume. Seeded cuts
left open went from 219 of 4,320 to 18. The cause was walls lying within a degree of dozens of others, which the boolean
splits badly; `watertight.js` was not changed. A left-hand worm is now a little further under its smooth volume than it
was. The figures are in `docs/decisions/geometry-kernel.md`, "A worm's thread"; the change to saved worms is in `Q327`;
the cuts still open are a line in `TODO/NOTICED.md`.

**For the release notes** (`CHANGELOG.md` is generated from commit subjects):

> A saved worm can change size slightly when next opened. A right-hand worm and the same left-hand one now have the
> same size: right-hand worms get up to about 1.3 % heavier and left-hand ones up to about 1.9 % lighter.
> Far fewer cuts through a worm now export with open sides.

## Problem

A worm's thread is still built with `extrudeLinear`, which cuts every warped wall along the same diagonal, so a right
hand is 1.0 to 1.8 % lighter than a left (measured 2026-12-26: m2, d20, 9,362.7 and 9,459.3 mm3 at Normal).
`core-179` fixed this for twisted sketches and helical gears and left worms out on purpose: with a bore, both other
ways of building the walls left far more later cuts open at one resolution or another. A middle point per wall left
61 of 120 random cuts open at Normal against 3 today, and the widening diagonal 31 against 10 at Legacy. The cause was
not found, and `retessellate.js` did not cure it.

## Affected files

- `src/core/kernel/registry.js` (`leadExtrude`), `src/core/kernel/twist.js` and their specs

## Proposed fix

Find why a cut through a bored worm opens (likely in the boolean or the export repair, `watertight.js`) and fix that
first. Then build worms with `buildTwist`.

## Effort

M

## Testing

- **Unit:** the two hands have the same volume; a sweep of cuts through a bored worm is no more often open than before,
  at Legacy, Normal and Print.
- **E2E spec:** `e2e/gears.e2e.js`.
- **Acceptance scenarios this could break:** 11.
- **Documentation:** `docs/decisions/geometry-kernel.md`, "Twisted extrude walls".

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

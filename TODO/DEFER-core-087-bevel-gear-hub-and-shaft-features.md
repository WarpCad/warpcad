---
title: Bevel gears take the rest of the shaft features — nut trap, set screw and a hub object
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-11-07 (all screw, thread and gear work), was M11
depends: [core-048]
status: deferred
---

## Goal

`core-048` gave `gear.spur` and `gear.wormWheel` every shaft and hub option, but `gear.bevel`
only the ones that reshape its bore (`boreFit`, `boreAngleDeg`, `dFlatMm`, `keywayMm`). "Done":
a bevel gear takes `hub: { diameterMm, lengthMm }`, `setScrew` and `nutTrap` behind its large
end, as closed solids with the same named parts. Answer `TODO/OWNER.md` Q139 first.

## Design

- The bevel's hub is built into its loft (`profile.extrudeToApex`, `hubLengthMm`, diameter
  fixed at the small-end root circle). `hub.diameterMm` has to feed that, and `hubLengthMm`
  stays accepted so saved documents fold unchanged; giving both is refused by name.
- The set screw and nut trap reuse `src/core/kernel/shaft.js`'s construction (windows and a
  tube, no 3D boolean) on the hub's straight wall.
- `lighteningHoles` stays out: a straight hole through a conical web would cross the flanks.

## Interaction model

n/a — core only.

## Documentation

n/a — no user-visible control in this task.

## Affected files

- `src/core/gear/hub.js`, `src/core/kernel/shaft.js`, `src/core/kernel/registry.js`
  (`extrudeToApex`), `src/core/kernel/recipes/gear.bevel.js`, and their specs.

## Effort

M.

## Testing

- **Unit**: each option on a bevel returns the named parts; volume matches the plain bevel plus
  or minus each feature; closed at 12 to 120 teeth, Draft and Print.
- **Re-run**: `core-045`, `core-046` and `core-048` specs; scenarios 3 and 6. Chromium only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

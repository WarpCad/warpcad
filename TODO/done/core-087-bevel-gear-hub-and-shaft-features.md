---
title: Bevel gears take the rest of the shaft features — nut trap, set screw and a hub object
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-11-07 (all screw, thread and gear work), was M11
depends: [core-048]
status: done
---

> **What shipped (2026-11-28).** Run by id, which answers Q139. As planned, plus one expansion: the
> file said *core only*, written before `ui-057` put gears in the Library, so the Inspector's
> **Shaft & hub** group now offers a bevel **Hub**, **Set screw** and **Nut trap** (Q149), with no
> face choice. Switching Hub on takes over the **Hub length** field. A fix found by the browser spec:
> a switch that can't be built now reports the reason that matters instead of "M1.6 is too small"
> (spur gears too). A `hubLengthMm` hub also takes a set screw or nut trap. Not tried: shaft angles
> other than 90 degrees, modules other than 1 and 2, over 120 teeth, and nothing was printed.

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

Precondition: a bevel gear is selected. Trigger: the **Hub**, **Set screw** and **Nut trap**
switches under the Inspector's **Shaft & hub**. Feedback: the switch's fields appear and the gear
rebuilds, or the reason shows under the switch and it stays off.

## Documentation

`docs/gears.md`, "Shaft and hub": the bevel's differences and a worked set-screw example.

## Affected files

- `src/core/gear/hub.js`, `src/core/kernel/shaft.js`, `src/core/kernel/registry.js`
  (`extrudeToApex`), `src/core/kernel/recipes/gear.bevel.js`, and their specs.

## Effort

M.

## Testing

- **Unit**: each option on a bevel returns the named parts; volume matches the plain bevel plus
  or minus each feature; closed at 12 to 120 teeth, Draft and Print.
- **Re-run**: `core-045`, `core-046` and `core-048` specs; scenarios 3 and 6. Chromium only.
- **E2E**: `e2e/gears.e2e.js` against `/`, all nine projects.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

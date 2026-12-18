---
title: 'A material and print model for FDM parts: PLA, PETG and how orientation weakens them'
category: core
kind: feature
priority: medium
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [docs-047]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** "PLA or PETG?" needs numbers for both, and an honest account of how much weaker a part is across its layers than along them.

**Done** is a framework-free data table and functions: for a material, a print orientation and a load direction, return modulus, an allowable stress, an allowable strain, a softening temperature and a sustained-load allowable, each with its source and its uncertainty. Every figure in the table cites where it came from; none is from memory.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-059`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-059`.

## Affected files

- `src/core/analysis/materials.js` and `.spec.js` (new): the model
- `src/core/analysis/materialData.js` (new): the table, each row with a `source` string
- `docs/decisions/3d-print-analysis.md` (replace the "from memory" table with the sourced one)

## Proposed fix

- Materials at first: PLA, PETG, and ABS, ASA, TPU, PA (nylon) only if sourced data is found for them. Each: tensile strength and modulus along the beads, the across-layer factor as a **range**, elongation, heat-deflection temperature, density, a creep knock-down for loads held for months, a fatigue knock-down.
- Orientation: the build direction is a unit vector in the body's frame. The allowable for a stress direction interpolates between the in-plane and across-layer values. State the rule and its limits in the JSDoc; it is a first-order model, not a failure criterion.
- Infill and wall count scale section stiffness; model walls as solid and infill as a fraction, and say so in the result.
- Every function returns the value **and** the range, so a tool can say "between 1.5 and 3".
- Sources must be licence-clean: manufacturer datasheets and published papers are cited, not copied wholesale. A dataset under a non-commercial licence is not used.
- The across-layer factor is the weakest number here. `testing-063` (printed coupons) replaces the literature range with a measured one when it runs.

## Effort

L (multi-session / needs design discussion)

## Testing

`materials.spec.js`:

- Every table row has a non-empty `source`, a positive modulus and strength, and an across-layer factor in (0, 1].
- Loading along the beads returns the in-plane value; across the layers returns the reduced one; 45° lies between, monotonically.
- Unit conversions are named and tested (`gPerCm3ToTonnePerMm3`).
- Degenerate: an unknown material (refuse and list the known ones), a zero-length build direction, a temperature above the softening point (allowable is zero, with a reason), infill of 0 % and 100 %.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-059`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none; no closed finding was filed against a material table. `core-065` (a hardware table citing a retailer's chart instead of the standard, deferred) is the same class of problem: cite primary sources from the start.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: 'Hand formulas for printed parts: bending, corners, snap-fits, gear teeth, pressure, buckling, frequency'
category: core
kind: feature
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135, core-136]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** the calculations a mechanical engineer does on paper, as tested functions, so the Assistant's numbers are computed and not guessed by a language model.

**Done** is a framework-free module with one function per row of the formula table in the decision record, each returning the result, the formula's name, its inputs echoed with units, and its validity limits. The eight worked examples in the record reproduce to the figures printed there.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-078`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-078`.

## Affected files

- `src/core/analysis/formulas/beam.js`, `stressConcentration.js`, `snapFit.js`, `gearTooth.js`, `pressure.js`, `buckling.js`, `vibration.js`, each with a `.spec.js` (new)
- `src/core/analysis/formulas/index.js`, `index.spec.js` (new; the public entry point, and a spec that checks the unit-bearing names, the shared result shape and the closed `ai-053` finding)
- `src/core/analysis/formulas/common.js` (new; the shared result and refusal shape and input checks, so no formula module imports `index.js`)

## As built (2026-12-22)

- **Scope.** The record's examples 2 and 3 (wing lift, hull flotation) need a vortex-lattice method and hydrostatics, which are `core-146` and `core-147`. They are not reproduced here. The other six worked examples reproduce to the figures printed in the record.
- **Lewis Y** covers 20-degree full-depth spur gears only (Shigley, 10th ed., Table 14-2, rows 12 to 400 teeth plus the rack, interpolated). Another pressure angle, a profile shift or a helix is refused with a reason, never extrapolated.
- **Snap-fit** has the constant section and the thickness-to-half taper (Bayer type 2, y = 1.09·ε·l²/h). The Bayer type 3 taper (width to a quarter) is refused: its coefficient is not confirmed.
- **Naming.** The formulas use `MPa` in names (`modulusMPa`, `strengthMPa`); `materialData.js` uses `modulusMpa`. Not renamed in this task: `ai-078` maps one to the other where it joins them.
- `eulerBuckling` needs `areaMm2` and `strengthMPa` for the slenderness limit. Beam spans under 2 depths are refused as not a beam; 2 to 5 depths carry a shear note. `lewisBendingStress` takes an optional dynamic factor and either a load or a torque.

## Proposed fix

- Beam: cantilever and simply supported, point and distributed load, stress σ = M·c/I and tip deflection, with I and c from `core-135`.
- Stress concentration: K_t for a filleted shoulder in bending and a hole in tension, from a published chart fitted to a formula; cite it. Clamp and flag outside the chart's range.
- Snap-fit: ε ≈ 1.5·t·δ/L² for a constant section, the tapered variant, and mating force.
- Gear tooth: Lewis bending with Y from tooth count and pressure angle, reusing the tooth geometry in `src/core/gear/`.
- Pressure: thin-wall hoop stress, and Lamé when r/t is under 10. The function returns the stress only; the warning is `ai-078`'s.
- Buckling: Euler with K as an explicit argument and no default, and the slenderness below which Euler does not apply.
- Vibration: first frequency of a cantilever with and without a tip mass.
- Units: N, mm, MPa throughout; no function takes a bare number whose unit is not in its parameter name.

## Effort

L (multi-session / needs design discussion)

## Testing

One spec per formula file, each value `toBeCloseTo` a hand calculation at 0.1 %:

- The record's examples: 33.3 N·m bracket moment and 6.2 MPa at a 20 × 40 root; 2.67 % snap-fit strain; 5.2 MPa gear tooth; 1.67 MPa thin-wall and 1.95 MPa Lamé; 1.26 kN and 0.32 kN stool-leg buckling for K = 1 and 2; about 42 Hz for the drone arm.
- Degenerate: zero length, zero thickness, zero load, a wall thicker than the radius, K_t inputs outside the chart, a column too stocky for Euler, a gear with too few teeth for the Y table. Each returns a reason, never `NaN` or `Infinity`.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-078`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `ai-053` (gear counts described as millimetres): the Lewis function takes a tooth **count** and a module in mm; check the names say so.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

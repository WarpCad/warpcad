---
title: 'Hand formulas for printed parts: bending, corners, snap-fits, gear teeth, pressure, buckling, frequency'
category: core
kind: feature
priority: medium
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-135, core-136]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** the calculations a mechanical engineer does on paper, as tested functions, so the Assistant's numbers are computed and not guessed by a language model.

**Done** is a framework-free module with one function per row of the formula table in the decision record, each returning the result, the formula's name, its inputs echoed with units, and its validity limits. The eight worked examples in the record reproduce to the figures printed there.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-078`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-078`.

## Affected files

- `src/core/analysis/formulas/beam.js`, `stressConcentration.js`, `snapFit.js`, `gearTooth.js`, `pressure.js`, `buckling.js`, `vibration.js`, each with a `.spec.js` (new)
- `src/core/analysis/formulas/index.js` (new)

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

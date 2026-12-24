---
title: Steady heat conduction through a body
category: core
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-141]
status: done
---

**Shipped 2026-12-23.** `solveThermal(problem, options)` and `solveThermalBlock(input, options)` in `src/core/analysis/fem/solveThermal.js`, with their spec and five validation-corpus cases (`__fixtures__/validation/thermal.json`). One unknown a node on `core-141`'s mesh, element loop and conjugate gradient; fixed temperatures are eliminated; convection is a consistent face matrix on the exposed faces. Conductivity is an input (the material table has none; Q284 in `TODO/OWNER.md`), the softening temperature comes from the table's heat-deflection figure with its range, and the result carries the cells at or above it. The worker job (`analysisJob.js`) is not extended: it is `solveStatic`-shaped, and `ai-080` adds the thermal message beside the modal one. Bar: linear to better than 1e-6 °C. Fin: tip rise +4.4 %, root heat −1.6 % against the 1D closed form.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "How hot does this motor mount get, and is that too hot for PLA?"

**Done** is a temperature field for a body with fixed-temperature faces, heat-input faces and convection to air, on the same voxel mesh, and the region above the material's softening temperature.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `src/core/analysis/fem/solveThermal.js` and `.spec.js` (new)

## Proposed fix

One unknown a node, the same assembly and solver as `core-141`. Convection coefficient is an input with a stated still-air default and a wide warning: it dominates the answer.

## Effort

M (a few hours)

## Testing

A bar between two temperatures is linear within 1e-6; a fin against the closed form within 5 %.

- Degenerate: no fixed temperature and no convection (singular: refuse), zero conductivity, a heat input on no face.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none beyond `core-141`'s.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

**Decided 2026-12-24 (owner, /owner), Q284:** Keep both: thermal conductivity is a required input, and still air defaults to 10 W/m²K with its warning.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

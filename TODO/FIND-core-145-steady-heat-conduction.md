---
title: Steady heat conduction through a body
category: core
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-141]
status: open
---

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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

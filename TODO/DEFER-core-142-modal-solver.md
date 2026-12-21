---
title: Natural frequencies and mode shapes of a body
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-141]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** "Will my drone arm shake itself apart at the motor's speed?" needs the arm's own frequencies.

**Done** is the first few natural frequencies in Hz and their mode shapes for a body with given supports and optional point masses (a motor), from the same mesh and stiffness as `core-141`.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-080`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-080`.

## Affected files

- `src/core/analysis/fem/mass.js`, `solveModal.js`, each with a `.spec.js` (new)

## Proposed fix

Lumped mass matrix; the lowest modes by inverse (subspace) iteration or Lanczos on top of `core-139`'s solver. Density in tonnes per mm³, converted at the boundary by name.

## Effort

M (a few hours)

## Testing

First cantilever frequency within 5 % of 0.5596·√(EI/(ρ·A·L⁴)); the tip-mass case against `core-137`'s formula; a free-free bar's rigid-body modes reported as zero and separated.

- Degenerate: repeated frequencies (a square bar), no supports, a point mass on no node, more modes asked than unknowns.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-stress.e2e.js`, owned by `ai-080`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none beyond `core-141`'s.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

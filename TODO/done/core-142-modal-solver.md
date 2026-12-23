---
title: Natural frequencies and mode shapes of a body
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-141]
status: done
---

**As built (2026-12-23).** `src/core/analysis/fem/mass.js` (lumped mass from the cell volumes and the density, in tonnes per mm³ converted at the boundary by name, plus point masses spread over a face by the area each node carries) and `solveModal.js` (`solveModal`, async with an `AbortSignal` and `onProgress`, and `solveModalBlock`, the block form the validation corpus uses). The lowest modes come from block subspace iteration (Bathe) on the static solver's matrix-free operator and `core-139`'s conjugate gradient, with a small dense Rayleigh–Ritz step per sweep; `solveStatic.js` now exports `resolveMaterial` and a shared `blockGrid`, behaviour unchanged. A body with no supports reports its rigid-body modes at exactly 0 Hz, separated from the elastic ones. Corpus (`__fixtures__/validation/modal.json`, five cases), bounds set before running: cantilever f1 261.606 Hz against 261.524 Hz closed form (+0.032 %, 5 % allowed); drone arm with a 30 g tip mass 42.133 Hz against `core-137`'s Rayleigh formula 41.952 Hz (+0.432 %, 2 % allowed); free-free first elastic 1602.41 Hz against 1664.14 Hz Blevins (-3.71 %, 5 % allowed); a square bar's repeated frequencies match to 1e-6. The NAFEMS free-vibration benchmark is not in the corpus: its terms were not checked in this task. Export-use: `solveModalBlock` has no caller in the app until `ai-080`, so `bench/analysis-solve.mjs` gained a `fem-modal-cantilever` case that calls it and prints the first frequency (the same way `solveBlock` has its caller); no allow-list entry was added to `scripts/export-use.spec.js`. Unit tests only; nothing existing changed in behaviour, so no acceptance scenario is affected.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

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

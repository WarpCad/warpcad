---
title: Estimate fatigue life and creep for a printed part
category: core
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-136, core-137]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** a shelf bracket does not fail on day one; it sags over a year. A drone arm fails after a million small shakes. This turns a stress into "how long".

**Done** is a framework-free module giving a sustained-load allowable and a sag multiplier for a given duration and temperature, and a cycles-to-failure band for an alternating stress, each as a range with its source.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-078`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-078`.

## Affected files

- `src/core/analysis/life/creep.js`, `fatigue.js`, each with a `.spec.js` (new)
- `src/core/analysis/materialData.js` (creep and S-N data with sources)

## Proposed fix

Time-dependent modulus from published creep data per material; a Basquin-type S-N band with a mean-stress correction. Both are wide bands for FDM; return the band, never a single life.

## Effort

M (a few hours)

## Testing

Monotonic: longer duration or higher temperature never raises the allowable; higher stress never lengthens life. Values match the cited sources at their data points.

- Degenerate: zero stress (infinite life, stated), a duration of zero, a temperature above softening, a material with no data (refuse).

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-078`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

## As built (2026-12-22)

- **Files.** `src/core/analysis/life/creep.js` (`creepAllowable`) and `src/core/analysis/life/fatigue.js` (`fatigueLife`), each with a `.spec.js`, and creep and S-N blocks with sources in `src/core/analysis/materialData.js`. Both return a band, never a single figure, and refuse a material with no data.
- **Gaps, all stated in the results:**
  - **No sag multiplier.** The record has no creep strain against time, so `creepAllowable` returns `sagMultiplier: null`.
  - **PLA S-N slope is not in the record.** `fatigueLife` returns bounds only for PLA.
  - **No temperature dependence is cited for PLA creep.**
  - **The Goodman mean-stress correction is a standard method, not record data.**
  - **The PETG fatigue scatter factor is a derivation**, not a cited figure.
- **Allow-list.** `creepAllowable` and `fatigueLife` have no caller yet (the strength-check tool is to use them), so `scripts/export-use.spec.js` carries two `ALLOWED_WITH_REASON` entries (owner approved 2026-12-22). Remove them when the caller lands.
- **Not touched.** No existing module changes behaviour; no UI, so no acceptance scenario applies.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

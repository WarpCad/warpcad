---
title: Estimate fatigue life and creep for a printed part
category: core
kind: feature
priority: low
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-118, core-119]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** a shelf bracket does not fail on day one; it sags over a year. A drone arm fails after a million small shakes. This turns a stress into "how long".

**Done** is a framework-free module giving a sustained-load allowable and a sag multiplier for a given duration and temperature, and a cycles-to-failure band for an alternating stress, each as a range with its source.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-060`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-060`.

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

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-060`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

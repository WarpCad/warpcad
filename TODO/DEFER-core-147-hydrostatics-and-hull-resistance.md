---
title: Where a hull floats, whether it stays upright, and how fast it goes
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-135]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** "Will my boat float level with the battery in it, and will it tip over?"

**Done** is a framework-free module: a hull body, a list of masses with positions, and water density in; the waterline (sinkage, trim, heel at rest), displaced volume, centre of buoyancy, metacentric height GM, a righting-arm curve, hull speed and a resistance estimate against speed out.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-083`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-083`.

## Affected files

- `src/core/analysis/hydro/hydrostatics.js`, `stability.js`, `resistance.js`, each with a `.spec.js` (new)

## Proposed fix

- Clip the hull by a plane (`core-135`'s slicing and mass properties do the work) and iterate the plane until weight equals buoyancy and the moments balance.
- GM = KB + BM − KG with BM = I_waterplane / ∇.
- Resistance: flat-plate friction (ITTC 1957 line) on the wetted area plus a wave-making rise near hull speed; state that model scale sits at low Reynolds number where this is rough.
- A hull that is open at the deck is the normal case: treat the body as the outer shell and warn if the deck edge goes under.

## Effort

L (multi-session / needs design discussion)

## Testing

A box barge against closed forms (draught, KB, BM, GM) at 1e-6; a cylinder floating on its side; a 1.5 kg mass displaces 1.5 × 10⁶ mm³ of fresh water; hull speed 1.88 knots at 0.6 m.

- Degenerate: heavier than its own enclosed volume (it sinks: say so), zero mass, a mass list whose centre is outside the hull, a hull with negative GM (it capsizes: report, do not iterate forever), a body that is not a single closed shell.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-hull.e2e.js`, owned by `ai-083`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

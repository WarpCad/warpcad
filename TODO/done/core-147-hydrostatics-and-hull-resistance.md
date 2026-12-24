---
title: Where a hull floats, whether it stays upright, and how fast it goes
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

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

## As built

**Shipped 2026-12-23.** `src/core/analysis/hydro/`: `hydrostatics.js` (`floatingPosition(geometry, masses, options)` gives the float position, displaced volume, centre of buoyancy, GM and freeboard, or a `SinksRefusal` with `sinks: true`), `stability.js` (`rightingArmCurve`, `stabilityVerdictOf(gm)`) and `resistance.js` (`hullSpeedOf`, `ittc1957FrictionCoefficient`, `resistanceAt`, `resistanceCurve`), each with a spec. No UI, no tool, no docs page and no e2e: `ai-083` owns those. No existing module changes behaviour, and the import graph is clean (`scripts/import-cycles.spec.js`), so no acceptance scenario is touched. No closed finding applies.

**Closed-form checks (all at 1e-6 unless stated).** Barge: draught 50 mm, KB 25 mm, BM_T 66.667 mm, BM_L 600 mm, GM_T 31.667 mm, wetted area 200000 mm². A 1.5 kg mass displaces 1.5e6 mm³. An off-centre weight heels and trims as the wall-sided equation says. A cylinder on its side agrees within 0.5 % (a 64-gon). An open-deck hull floats like the solid barge. A catamaran's BM matches. A negative GM capsizes with 0 iterations. The GZ curve matches sin·(GM + ½·BM·tan²) to 25°. The deck edge goes under at 48.40° against 48.37° closed form (0.5° tolerance). ITTC 1957 C_F is 0.0046875 at Re 1e6.

**Hull speed** is the decision record's 2.43·√(LWL in metres) knots (`docs/decisions/3d-print-analysis.md`, Physics), not 1.4·√L: 1.88 knots at 0.6 m.

**Known limits.**
- The GM in `floatingPosition` is the local GM at the rest attitude. `ai-083` must show `gmTransverseMm` for the upright verdict.
- The GZ curve holds trim fixed.
- Freeboard reads the corners in 32 stations.
- The masses must include the hull's own weight.
- There is no loll angle, and the verdict is binary.
- `maxDisplacementKg` is approximate on curved deck edges.
- Wave-making resistance is a rough fit (1.5 % of the weight at hull speed, sixth-power rise), unsourced and from memory. Q287 in `TODO/OWNER.md` asks whether to keep it. Friction on the ITTC line is also rough at model scale (Re near 5e5, where flow can stay laminar).

**Decided 2026-12-24 (owner, /owner), Q287:** Keep the rough wave-making fit (1.5 % of the weight at hull speed, sixth power), stated as rough.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A vortex-lattice solver for a model wing's lift and bending loads
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135]
status: done
---

**Shipped 2026-12-23.** `solveWing`, `wingLoads`, `planformFromShape`, `planformFromSketchParams` and `planformFromSections` in `src/core/analysis/aero/` (`vlm.js`, `planform.js`, `loads.js`), each with a spec, and seven validation-corpus cases (`__fixtures__/validation/aero.json`, registered as `aero/vlm` and `aero/loads`). Horseshoe vortices on the camber surface, a dense solve; SI inside, the planform reader converts from millimetres by name. Every result says it is inviscid and attached with no stall; a stall warning fires at a section lift coefficient of 1.2 or 12 degrees. Rectangular wings sit within 0.9 % of Tuck (1993) equation 5.2 at aspect ratios 4, 6 and 8; the elliptic check runs at aspect ratio 12 (2.30 % under 2π·AR/(AR+2), span load within 0.96 % of elliptic) because that formula is a lifting-line result and the solver is 3.04 % under it at aspect ratio 10 (`TODO/OWNER.md` Q285); the record's spar example (1 kg, 4 g, 1 m span, 20 m/s) gives a root moment of 4.13 N·m against the closed form 4.16. `core-093` re-run: scenario 17's knife-edge wing cut at five sections agrees with the parameter reader. No caller yet, so `planformFromSketchParams`, `planformFromSections` and `wingLoads` have allow-list lines in `scripts/export-use.spec.js` (`ai-082` adds the caller). Filed from it: `sketch-010` (the Twist sign) and OWNER.md Q285 and Q286.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "What does my wing's spar have to carry in a 4 g pull-up?" needs how lift is spread along the span.

**Done** is a framework-free solver: a wing planform (span, chord at stations, sweep, dihedral, twist, section camber) and a flight condition in; lift coefficient, spanwise lift distribution, induced drag, and shear and bending moment along the span at a chosen load factor out.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-082`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-082`.

## Affected files

- `src/core/analysis/aero/vlm.js`, `planform.js`, `loads.js`, each with a `.spec.js` (new)

## Proposed fix

- Horseshoe vortices on the camber surface, a dense solve of a few hundred unknowns (no sparse code).
- The planform is read from the wing's own sketch and loft parameters where the body was built with them (scenario 17's wing), otherwise from sections cut with `core-135`.
- Inviscid and attached flow only: no stall, no profile drag beyond a table value. Say so in the result. XFOIL is not used (decision record).
- SI units inside (m, m/s, kg/m³), converted from millimetres at the boundary by name.

## Effort

L (multi-session / needs design discussion)

## Testing

An untwisted elliptic wing gives a lift-curve slope within 3 % of 2π·AR/(AR + 2) and a spanwise load within 2 % of elliptic; a rectangular wing of aspect ratio 6 against a published value; root moment for the record's example near 4.2 N·m.

- Degenerate: zero span, zero chord at the tip (a pointed tip), zero airspeed, one panel, a wing with no camber at zero incidence (zero lift, not `NaN`).

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-wing.e2e.js`, owned by `ai-082`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-093` (the knife-edge trailing edge read as a 0.01 mm wall): sections cut from a wing must cope with a zero-thickness trailing edge.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

**Decided 2026-12-24 (owner, /owner), Q285:** Keep both references: 2π·AR/(AR + 2) at aspect ratio 12, and Tuck eq. 5.2 for rectangular wings.

**Decided 2026-12-24 (owner, /owner), Q286:** Keep all three: no default profile drag, stall warnings at 1.2 or 12°, and the real span asked for or the assumption stated.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

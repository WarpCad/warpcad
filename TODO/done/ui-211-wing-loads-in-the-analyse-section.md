---
title: Wing loads in the Analyse section, with the spar picked from the project (analyse_wing without the Assistant)
category: ui
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: [ui-206]
status: done
---

**Shipped 2026-12-24** as proposed, with four additions. The tool takes a `byHand` flag, so a person at the panel is never
told to set an input the panel lacks (`spanMm`, `airspeedMPerS`, `sparId`) or to call a tool; the Assistant's words are
unchanged. The chat card is now a **Wing loads** card with the whole result, also without a spar. A spar that is hidden or
deleted goes back to **None**. On a phone the sheet folds to its title row while the marker is shown, because it covered it;
wider screens are filed as [`ui-213`](../FIND-ui-213-analyse-panel-covers-the-marker.md).

**Filed 2026-12-23** with `ui-206`. `analyse_wing` (`ai-082`) gives a model wing's lift, root shear and bending moment, a
stall-speed estimate and, with a spar, the spar's stress and the g at which it fails. It is Assistant-only today, and no card
draws its result (`src/ai/analysisCard.js` reads strength, stress and hull results only), so this adds a wing card both readers
use.

## Goal

A person selects the wing and taps **Analyse → Wing loads**. They give the plane's all-up mass in kilograms and the load
factor (4 g by default), optionally the real tip-to-tip span when the body is a printed panel of a longer wing, and optionally
the spar from a list of the project's other bodies. **Check** gives the lift (whole wing and per half), the root shear in N and
bending moment in N·m, the stall-speed estimate, and with a spar its peak stress, margins and the g at which each material
fails. **Show on part** marks the spar's root where it is most stressed.

Done means: scenario 17's wing panel at 1 kg and 4 g reads a lift of 39.2 N (19.6 N per half) without the Assistant.

## Interaction model

- **Precondition** — `ui-206`'s: exactly one whole, active body selected (the wing).
- **Trigger** — **Wing loads** (`data-testid="inspector-analyse-wing"`) in the Inspector's Analyse section.
- **Feedback** — the panel opens on its inputs: **Mass** (kg, required, no default), **Load factor** (g, 4 chosen, 1 to 10),
  **Real span** (mm, optional; its placeholder is the tool's default, twice the body's own span, worked out by the tool, not
  the component), **Spar** (a select of the project's other bodies by name, "None" chosen), **Material** (PLA / PETG, only
  with a spar), and **Check**. The result: Lift, Lift per half, Root shear, Root moment, Stall speed (marked *estimate*), and
  with a spar the Peak stress, margins per material and **Fails at** in g, plus the PLA temperature note when the tool gives
  it, and the folded Assumptions and Not checked lists. **Show on part** marks the spar's peak (with a spar) or the wing root.
  Stale and re-run rules as `ui-207`.
- **Placement** — n/a: read-only.
- **Selection response** — as `ui-206`. The spar is chosen in the panel, not by a second selection, so the selection stays
  one body and the Inspector stays on the wing.
- **Selection count** — exactly 1, as `ui-206`.
- **Small-screen behavior** — `ui-206`'s bottom sheet; the inputs stack; the Spar select is the app's `SelectInput` at tap
  size.

## Documentation

- **Page** — `docs/model-aircraft.md`, a new section **Without the Assistant** after the wing loads section.
- **Example** — "Build the wing panel from [Airfoil and wing, ready to print](model-aircraft.md) and select it. Scroll the
  Inspector to **Analyse** and tap **Wing loads**. Type `1` in **Mass** (kilograms), leave **Load factor** on `4`, and tap
  **Check**. The panel gives a **Lift** of 39.2 N, 19.6 N per half: four times the plane's 9.81 N weight. Choose the spar body
  under **Spar** and tap **Check** again to see the spar's stress and the g at which it would fail."
- **Media** — `e2e/docs/model-aircraft.docs.js` (or the page's existing docs spec): shot `docs/screenshots/wing-panel.png`,
  embedded in `docs/model-aircraft.md`.

## Affected files

- `src/ai/analysisCard.js` and `.spec.js` (`wingCardOf`), `src/components/ai/AnalysisResultCard.vue` (now also shows a wing
  result in the Assistant)
- `src/components/inspector/AnalyseSection.vue`, `src/stores/analysisPanel.js` (`kind: 'wing'`)
- `src/components/viewport/WingInputs.vue` (new), `AnalysisPanel.vue`
- `e2e/analysis-panel.e2e.js` (a wing test), the model-aircraft docs spec
- `docs/model-aircraft.md`

## Proposed fix

- Call `createWingTool().run({ document }, { ids: [wingId], massKg, loadFactor, spanMm, sparId, material })` through
  `ui-206`'s store; leave `airspeedMPerS`, `maxLiftCoefficient` and `buildDirection` to the tool's stated defaults.
- `wingCardOf(result)` in `src/ai/analysisCard.js`: the numbers with units, the spar's margins and `failsAtLoadFactor`, the
  marker point (the spar check's peak, else the wing root's mid-chord). The Assistant's card picks it up too, so the chat
  gets a wing card for free; say so in the commit and the docs.
- The Spar list excludes the wing itself and hidden bodies, in object-list order.

## Effort

M

## Testing

- **Unit:** `analysisCard.spec.js` (`wingCardOf`: the units, no spar section without a spar, the marker point with and without
  one); `analysisPanel.spec.js` (the wing input, the spar excluded from its own list); `AnalysisResultCard.spec.js` (a wing
  result renders in the chat).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: the wing panel fixture (scenario 17's), Wing loads,
  1 kg, 4 g, Check: lift 39.2 N (`toBeCloseTo` to 0.1) and 19.6 N per half; with the spar chosen, a peak stress in MPa and a
  Fails at in g; the document version is unchanged.
- **Viewports:** all three with a snapshot at each.
- **Engines:** all three (the marker over WebGL).
- **Acceptance scenarios this could break:** 38 (the spar at 4 g: add a hand-driven variant; the Assistant's reply now has a
  card), 17 (the wing is built as before), 7, 1.
- **Closed findings re-run:** `ai-082`'s scripted turn (`e2e/` spec for the wing tool) with the new card under its row, and
  `ui-205` (strength and hull cards unchanged).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

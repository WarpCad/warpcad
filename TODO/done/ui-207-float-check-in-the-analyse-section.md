---
title: Where does it float? in the Analyse section (analyse_hull without the Assistant)
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: [ui-206]
status: done
---

> **Shipped 2026-12-23.** As filed. The numbers come from the new `hullPanelCardOf` (in `src/ai/analysisCard.js`), which wraps `hullCardOf`; both cards gained the Resistance and Effective power figures. `HullInputs.vue` holds the inputs (a form, so Enter in a field runs Check). A found-in-test fix: `Inspector.vue` folds its phone sheet when the panel's kind changes, not only when it opens. One fix of shape: the hull card's sealing line is lifted out of the tool's summary into a note the panel always shows.

**Filed 2026-12-23** with `ui-206`, from the owner's request to give the new analysis tools a UI. `analyse_hull` (`ai-083`) is
reachable only through the Assistant today. This adds it to `ui-206`'s Analyse section and panel, with the first inputs the
panel collects.

## Goal

A person selects a hull and taps **Analyse → Where does it float?**. The panel asks for the boat's all-up weight in kilograms
(required), fresh or salt water, and an optional speed, then shows the draught, freeboard, trim, GM with the tool's plain
verdict (**Stable** or **Capsizes**), the hull speed, and the fixed line that a printed hull must be sealed. **Show on part**
draws the waterline on the hull, the same outline the Assistant's Hull waterline card draws.

Done means: a 300 × 100 × 60 mm box hull at 1 kg reads a draught of about 33.3 mm and **Stable**, without the Assistant.

## Interaction model

- **Precondition** — `ui-206`'s: exactly one whole, active body selected. A body the tool cannot read as a hull (open, not Z
  up) gets the tool's own sentence in the panel.
- **Trigger** — **Where does it float?** (`data-testid="inspector-analyse-hull"`) in the Inspector's Analyse section, after
  **Will it tip?**.
- **Feedback** — the panel opens on its inputs: **Weight** (kg, `NumberField`, focused, no default because the tool needs
  one), **Water** (Fresh / Salt, a two-way segmented control, Fresh chosen), **Speed** (m/s, optional, empty means hull
  speed), and **Check**. Check (or Enter in a field) runs it; the result appears under the inputs: the verdict line, Draught,
  Freeboard, Trim (with the lower end named), GM, Hull speed, the resistance and power line, the sealing note, and the folded
  Assumptions and Not checked lists. A hull that sinks shows the tool's sentence with the most it can carry. **Show on part**
  draws the waterline loops and the draught label (`stores/analysisMarker.js`'s `pathsMm`), then reads **Hide marker**.
  Changing an input after a result marks the result stale until Check is pressed again; an edit to the hull re-runs with the
  same inputs.
- **Placement** — n/a: read-only.
- **Selection response** — as `ui-206`: the panel stays open while the hull stays the only selection.
- **Selection count** — exactly 1, as `ui-206`.
- **Small-screen behavior** — the bottom sheet of `ui-206`. The three inputs sit on one row at tablet and laptop width and
  stack at phone width; the numeric keyboard opens for Weight and Speed (`inputmode="decimal"`). The sheet's height grows
  with the result and scrolls inside itself, never over the Library tab.

## Documentation

- **Page** — `docs/model-boats.md`, a new section **Without the Assistant** after "Where does it float?".
- **Example** — "Drag a **Cube** into the 3D view and set its **Size** to X `300`, Y `100`, Z `60`: a box hull 300 mm long.
  With it selected, scroll the Inspector to **Analyse** and tap **Where does it float?**. Type `1` in **Weight** (kilograms),
  leave **Water** on **Fresh**, and tap **Check**. The panel gives a **Draught** of 33.3 mm (1 kg displaces 1 litre, and the
  hull's footprint is 0.03 m², so it sinks 1 / 30 of a metre) and **Stable**. Tap **Show on part** to see the waterline drawn
  on the hull."
- **Media** — `e2e/docs/model-boats.docs.js`: shot `docs/screenshots/hull-panel.png` (laptop, with the waterline shown),
  embedded in `docs/model-boats.md`.

## Affected files

- `src/components/inspector/AnalyseSection.vue` (the button)
- `src/stores/analysisPanel.js` (`kind: 'hull'`, its inputs, the stale-on-input rule)
- `src/components/viewport/AnalysisPanel.vue` (an inputs slot), `HullInputs.vue` and `HullResult.vue` if over 30 template
  lines each (new, `src/components/viewport/`)
- `e2e/analysis-panel.e2e.js` (a hull test), `e2e/docs/model-boats.docs.js`
- `docs/model-boats.md`

## Proposed fix

- Run `createHullTool().run({ document }, { ids: [bodyId], masses: [{ massKg }], water, speedMPerS })` through `ui-206`'s
  store. One weight at the hull's own centre is the only mass the panel offers (the tool's own default for a mass with no
  place); a battery at a place stays the Assistant's, and the panel says so in one line under Weight.
- The numbers come from `analysisCardOf(result)` (`src/ai/analysisCard.js`'s `hullCardOf`), so the panel and the Assistant's
  card read the same figures. Add the resistance and power line to `hullCardOf` if it is missing, for both readers.
- Inputs are UI state in the store, not the document: they reset when the panel closes.
- Validation: Weight must be above 0 (the field shows its invalid state and Check stays disabled, `ui-198`'s rule); Speed, if
  given, above 0.

## Effort

S–M

## Testing

- **Unit:** `analysisPanel.spec.js` (hull inputs reach the tool unchanged, an input change marks the result stale, an edit
  re-runs with the same inputs); `AnalysisPanel.spec.js` (Check disabled for an empty or zero weight, the sealing note always
  shown, a sinking hull's sentence).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: a 300 × 100 × 60 cube, Where does it float?, Weight 1,
  Check: draught 33.3 mm (`toBeCloseTo` to 0.1) and Stable; Salt lowers the draught to 32.5 mm; Show on part draws the
  waterline (the marker store's `pathsMm` is non-empty); Weight 20 says it sinks and gives the most it carries (1.8 kg in
  fresh water, the box's 1.8 L).
- **Viewports:** all three with a snapshot at each (the inputs stack on a phone).
- **Engines:** all three (the waterline is drawn over WebGL).
- **Acceptance scenarios this could break:** 39 (add a hand-driven variant: the same hull through the Inspector gives the
  Assistant's draught), 7 (touch navigation with the sheet open), 1.
- **Closed findings re-run:** `ai-083`'s waterline marker through the Assistant's card still draws and hides; `ui-206`'s
  tipping test still passes with the inputs slot added.

**Decided 2026-12-24 (owner, /owner), Q299:** Resistance and effective power stay on both the Analyse panel and the Assistant's Hull waterline card.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

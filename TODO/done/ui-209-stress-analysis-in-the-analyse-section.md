---
title: Stress and vibration analysis in the Analyse section, with progress and Stop (analyse_stress without the Assistant)
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: [ui-208]
status: done
---

> **What shipped (2026-12-23).** As filed, with three choices made on the way. The docs bracket is an arm and a back plate joined into one body, so the held face is **−X** (the plate's back) and the load face **+X** (the arm's end), since a side is the whole face at that end of the body and **+Z** would be the plate's top, not the arm's. **Held face** and **Load face** start unchosen, and **Run** stays off until the held face is chosen and the load is on a different face. An edit to the body never restarts a solve: one in flight is discarded by the tool's own stale sentence, and a finished answer is dropped with a sentence. Vibration runs and stops the same way, but on the docs bracket it ran past the tool's two-minute cap in the browser (`TODO/OWNER.md` Q301), so the e2e stops that run instead of waiting for a frequency.

**Filed 2026-12-23** with `ui-206`. `analyse_stress` (`ai-080`) is the whole-body voxel solve: where a part is stressed, or
how it vibrates. It is the first long-running read in the panel, so this task adds progress and Stop. It reuses `ui-208`'s
side chooser for the held face and the loaded face.

## Goal

A person selects one part and taps **Analyse → Stress analysis**. They choose **Stress** or **Vibration**, the held face (a
side), and for Stress the loaded face (a side), the force (N, kg or lb) and its direction, and the material (PLA or PETG).
**Run** shows a progress bar with **Stop**; the result is the Assistant's card (peak von Mises stress or lowest frequency,
where, margins) and **Show on part** colours the body blue to red with `render-012`'s legend, exactly as the Assistant's card
does.

Done means: the bracket fixture (`e2e/fixtures/bracket.warpcad`), held at its back face and loaded down on its arm's top, shows a
peak at the inside corner and colours the body, with no Assistant connected.

## Interaction model

- **Precondition** — `ui-206`'s: exactly one whole, active body selected.
- **Trigger** — **Stress analysis** (`data-testid="inspector-analyse-stress"`) in the Inspector's Analyse section.
- **Feedback** — the panel opens on its inputs:
  - **Mode** — Stress / Vibration, Stress chosen.
  - **Held face** — `ui-208`'s side chooser, required (the tool refuses a body held nowhere: it would fly away).
  - **Load face**, **Force** (number and N / kg / lb) and **Direction** (the six sides' directions, Down chosen), Stress only.
  - **Material** — PLA / PETG, PLA chosen.
  - **Holds a person**, **Over a person** check boxes.
  - **Run** starts it; the button becomes a progress bar with the tool's own progress fraction and **Stop**. Stop ends it and
    says "Stopped; nothing was changed." An edit to the body while it runs discards the answer with the tool's sentence.
    A body over the cell cap is refused at once with the tool's sentence (the size it would need).
  - The result: `ui-208`'s shared card body (peak, where, margins, orientation, the load-test line, the pressure warning when
    the tool gives one), and the folded Assumptions and Not checked lists. **Show on part** shows the field and the legend
    (`stores/resultField.js`), and reads **Hide colours**; the legend's **Deflection** and **Close** work as for the
    Assistant's card.
- **Placement** — n/a: read-only.
- **Selection response** — as `ui-206`. A run in progress is stopped if the panel closes.
- **Selection count** — exactly 1, as `ui-206`.
- **Small-screen behavior** — `ui-206`'s bottom sheet. With colours shown on a phone the sheet folds to its title row so the
  legend and the coloured part are both visible; tapping the title row unfolds it.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Full analysis: where a part is stressed, and how it vibrates", a new
  subsection **Without the Assistant**.
- **Example** — "Use the L-shaped bracket from the Assistant example above (a back plate with an arm, joined into one
  body). Select it, scroll the Inspector to **Analyse** and tap **Stress analysis**. Leave **Mode** on **Stress**, tap the side
  of the back face under **Held face** (−Y for a plate standing on the XZ plane), the arm's top under **Load face** (+Z),
  type `222` in **Force** with **N** chosen, leave **Direction** on **Down**, choose **PETG**, and tap **Run**. A bar shows
  progress while it solves, and **Stop** ends it. The panel then gives the peak stress in MPa at the inside corner; tap
  **Show on part** and the bracket is coloured blue to red, red at the corner." Write the sides to match the bracket the
  docs build, and the figures from the e2e run.
- **Media** — `e2e/docs/strength-checks.docs.js`: shot `docs/screenshots/stress-panel.png` (laptop, the coloured bracket and
  the panel), embedded in `docs/strength-checks.md`.

## Affected files

- `src/components/inspector/AnalyseSection.vue` (the button)
- `src/stores/analysisPanel.js` (`kind: 'stress'`, its inputs, a pending run with `AbortController` and a progress fraction)
- `src/components/viewport/StressInputs.vue` (new), `AnalysisPanel.vue` (progress and Stop)
- `e2e/analysis-panel.e2e.js` (a stress test), `e2e/docs/strength-checks.docs.js`
- `docs/strength-checks.md`

## Proposed fix

- Call `createStressTool().run(ctx, input)` with `ctx = { document, signal, onProgress, liveGeometryOf }`: `signal` from the
  store's `AbortController` (Stop, panel close), `onProgress` writes the store's `progress`, and `liveGeometryOf` reads the
  live document so an edit mid-solve is caught the way the Assistant's fork does. A `{ pending }` result is awaited; the
  solve stays in the analysis worker (`core/analysis/analysisClient.js`), never the main thread.
- `fixed` is `[{ side }]` and `loads` is `[{ side, force, direction }]` from the side chooser; `material` and the person flags
  as chosen. `cellCount` and `modeCount` are left to the tool's defaults.
- The field handle comes back in the result (`field`), so **Show on part** is the same `resultField.show` the Assistant card
  calls. Use `ui-208`'s `AnalysisCardBody.vue` for the numbers.
- Only one run at a time across the panel: opening another analysis stops this one.

## Effort

M

## Testing

- **Unit:** `analysisPanel.spec.js` (the tool input from each mode; Stop aborts the signal and leaves no result; closing the
  panel aborts; a progress callback moves `progress`; an edit mid-run gives the tool's stale sentence, with the tool mocked at
  the boundary); `AnalysisPanel.spec.js` (Run becomes the progress bar and Stop; Vibration hides the load fields).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: open the bracket fixture, Stress analysis, held at
  the back face, 222 N down on the arm's top, PETG, Run: a progress bar shows, then a peak stress in MPa; Show on part shows the legend
  (`resultField.shown`); Stop on a second run leaves the first result's colours hidden and says Stopped; the document version
  is unchanged.
- **Viewports:** all three with a snapshot at each.
- **Engines:** all three (the field is drawn in WebGL; the worker runs on each engine).
- **Acceptance scenarios this could break:** 37 (see where it is stressed: add a hand-driven variant), 24 (edit while it
  works: an edit during the run discards the answer), 7, 1.
- **Closed findings re-run:** `render-012` (legend, Deflection and Close), `ai-080` (stale result discarded after an edit), and
  `ui-205` (the Assistant card's Show on part still colours the body).

**Decided 2026-12-24 (owner, /owner), Q301:** Look into the modal solver's speed on the L-shaped bracket; filed `perf-011` for Opus.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

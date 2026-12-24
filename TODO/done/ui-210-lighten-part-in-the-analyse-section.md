---
title: Lighten in the Analyse section, landing as one undoable local edit (lighten_part without the Assistant)
category: ui
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: [ui-209]
status: done
---

**Shipped 2026-12-24**, as proposed, with these differences:

- The documented example pushes with 20 N, not 222 N, so the margin it quotes is above 1 (2.33). The e2e test still uses 222 N.
- **Keep solid** needs at least one face, as `lighten_part` does; the panel says so and keeps **Lighten** off until one is pressed.
- On a phone the sheet covers the part, so it has **See the shape** / **See the figures**.
- A Hide is not an undo step (`ui-089`), so the landing step records which body it hid and Undo and Redo switch it.
- By hand, a refusal never advises `cellCount` or `maxIterations`. The tool's 5-minute stop is unchanged and documented; the
  e2e test's second (Discard) run uses a coarse mesh through an e2e-build-only hook. A real phone is unmeasured
  (`OWNER.md` E15). The Stress panel has the same advice problem (`ui-212`).


**Filed 2026-12-23** with `ui-206`. `lighten_part` (`ai-081`) is the one analysis tool that writes: it lands a topology-
optimised mesh body at the original's place and hides the original. Through the Assistant that write is an `ai`-origin merge
that **Undo AI turn** takes back. Run by hand it must be one `local`-origin transaction that the ordinary **Undo** takes back,
which is what makes this task `opus`: a write path the tool does not have yet.

## Goal

A person selects a solid part and taps **Analyse → Lighten**. They choose the held face, the loaded face with its force and
direction, any faces to keep solid (where it is bolted), and how much to keep (a share of its volume). **Lighten** runs the
optimisation with progress and Stop. The result is previewed: the new mass against the old, the peak stress of the lightened
part and its margin, and the shape drawn see-through over the original. **Apply** lands it, the original hidden; **Undo**
takes it back in one step. **Discard** leaves the project as it was.

Done means: the bracket fixture lightened to 40 % of its volume lands one new body, hides the original, and one Undo restores
the project exactly (same document version contents, original shown).

## Interaction model

- **Precondition** — `ui-206`'s: exactly one whole, active body selected, a closed solid.
- **Trigger** — **Lighten** (`data-testid="inspector-analyse-lighten"`) in the Inspector's Analyse section, last, because it
  is the only entry that changes the project.
- **Feedback** — the panel opens on its inputs: **Held face** and **Load face** (`ui-208`'s side chooser), **Force** and
  **Direction** (as `ui-209`), **Keep solid** (the same chooser, several sides may be pressed, none by default), **Keep**
  (a slider and a number, 20 to 80 % of the volume, 50 % chosen), **Material** (PLA / PETG), and **Lighten**. Lighten shows
  `ui-209`'s progress bar and Stop. When it finishes the panel shows the old and new mass in grams, the share kept, the peak
  stress and margin of the result, the folded Assumptions and Not checked lists, and the see-through preview in the view; then
  **Apply** and **Discard**. Apply lands it: the new body appears selected, named after the original with " (lightened)", the
  original hidden (its eye off in the object list), and a toast says "Lightened: 182 g to 73 g. Undo to put it back." Undo
  removes the new body and shows the original again, in one step.
- **Placement** — at the original's place, not placed by drag: it replaces the original where it stands. CLAUDE.md's
  placement rule is for new geometry from the Library; this is an operation on an existing body, like Fillet.
- **Selection response** — after Apply the new body is selected and the Inspector shows it (a mesh import: its size, no
  parameters); the gizmo attaches as for any body.
- **Selection count** — exactly 1, as `ui-206`.
- **Small-screen behavior** — `ui-206`'s bottom sheet; the Keep slider is full width with a 44 px thumb; Apply and Discard sit
  in one row at the bottom of the sheet.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Lighten a part", a new subsection **Without the Assistant**.
- **Example** — "Select the bracket, scroll the Inspector to **Analyse** and tap **Lighten**. Tap the back face's side under
  **Held face** and the arm's top under **Load face**, type `222` in **Force** with **N**, tap the back face's side again under
  **Keep solid** (it is bolted there), set **Keep** to `40` %, and tap **Lighten**. When the bar finishes, the panel gives the
  new mass and the peak stress; the see-through shape shows what is left. Tap **Apply**. The lightened bracket replaces the
  original, which is hidden, not deleted. Press **Undo** to put the original back." Figures from the e2e run.
- **Media** — `e2e/docs/strength-checks.docs.js`: shot `docs/screenshots/lighten-panel.png` (laptop, the preview and the
  panel), embedded in `docs/strength-checks.md`.

## Affected files

- `src/ai/tools/lighten.js` (split the long read from the write, so the UI can preview before landing)
- `src/stores/document.js` (an action that lands a lightened body in one `local`-origin batch, the way
  `src/stores/modelImport.js` lands an imported mesh through `importUserPart`)
- `src/stores/analysisPanel.js` (`kind: 'lighten'`, the preview, Apply, Discard)
- `src/components/viewport/LightenInputs.vue` (new), `AnalysisPanel.vue`, a see-through preview in `src/render/`
  (reuse `render/tiltGhost.js`'s material)
- `src/components/inspector/AnalyseSection.vue`
- `e2e/analysis-panel.e2e.js` (a lighten test), `e2e/docs/strength-checks.docs.js`
- `docs/strength-checks.md`

## Proposed fix

- **Split the tool, not fork it.** `lighten_part` today optimises and writes in one call. Factor the long part into
  `optimiseLighten(document, input, ctx)` (returns the encoded mesh, the masses, the stress check and the summary, writing
  nothing) and keep the tool's `run` as optimise-then-write, so the Assistant path is unchanged. The panel calls the first for
  the preview and lands it on Apply.
- **The write** is one batch with origin `local` through the document store (the command layer), mirroring
  `stores/modelImport.js`: `importUserPart` for the part and its
  placing records, the original's colour copied, `setViewHidden` on the original. It enters the local undo stack as one step.
  Check `assertWriteOrigin` and the merge-undo bookkeeping (`core/mergeUndo.js`) do not assume `ai` or `mcp`.
- Apply re-checks that the original has not changed since the run (the tool's stale rule); if it has, it refuses with the
  tool's sentence and lands nothing.
- The preview mesh is a plain, non-reactive variable; it is disposed on Apply, Discard and close.

## Effort

M–L

## Testing

- **Unit:** `lighten.spec.js` (the split: `optimiseLighten` writes nothing; `run` still lands the same body with the same
  origin rules as before); a command spec for the local landing (one undo step restores the document's records exactly, the
  original shown); `analysisPanel.spec.js` (Apply lands once; Discard and close land nothing; Apply after an edit refuses).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: the bracket fixture, Lighten at 40 %, Apply: one more
  body in the object list, the original hidden, the new one selected; Undo: back to one shown body and the original's
  records unchanged; a second run then Discard changes nothing.
- **Viewports:** all three with a snapshot at each.
- **Engines:** all three (the worker, the preview in WebGL, and IndexedDB autosave of the landed asset).
- **Acceptance scenarios this could break:** 10 (save, reload: the landed mesh asset survives a reload), 14 (delete and bring
  back), 24 (edit while the Assistant works: the Assistant's `lighten_part` still lands as an `ai` merge), 1.
- **Closed findings re-run:** `ai-081` (the Assistant's lighten and Undo AI turn, after the split), `core-124` (a failed
  batch puts every setting back: a failed landing leaves the original shown), `ui-052` (dependents of the original).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Colour a body by an analysis result, with a legend
category: render
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [ui-205]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** see the stress on the part itself: blue where it is idle, red where it will crack, with a scale in MPa.

**Done** is a viewport mode that colours one body from a per-cell scalar field, with a legend, an exaggerated-deflection toggle, and a clean return to normal colours.

## Interaction model

- **Precondition** — an analysis result with a field exists for a body in this session (from `analyse_stress`).
- **Trigger** — **Show on part** on the result card (`ui-205`). While shown, a legend chip in the viewport chrome carries **Deflection** (toggle) and **Close** (`data-testid="result-field-close"`).
- **Feedback** — the body is drawn in the field's colours, other bodies dim, the legend shows the range with units and the peak value, and a marker sits at the peak.
- **Placement** — n/a.
- **Selection response** — selection still works; selecting the coloured body shows its usual inspector. The transform gizmo is hidden while the field is shown, because moving the body would invalidate it; **Close** brings it back.
- **Selection count** — n/a.
- **Small-screen behavior** — not the same as desktop: at phone width the legend is a compact bar along the top edge of the viewport, clear of the navigation pad and view cube, with **Close** at tap size.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Reading the colours".
- **Example** — "Tap **Show on part**. Red is the highest stress; the number beside it is the peak in MPa. Tap **Deflection** to see the shape it bends into, exaggerated. Tap **Close** to return to the part's own colours."
- **Media** — `e2e/docs/strength-checks.docs.js`, shots `docs/screenshots/strength-field-laptop.png` and `strength-field-phone.png`.

## Affected files

- `src/render/resultField.js` and `.spec.js` (new)
- `src/components/viewport/ResultLegend.vue` and `.spec.js` (new)
- `e2e/result-field.e2e.js` (new)
- `docs/strength-checks.md`

## Proposed fix

- Vertex colours on a display mesh built from the voxel surface, or a 3D texture lookup; pick by measuring on all three engines. WebGL only, no WebGPU.
- A colour scale that reads in dark and light themes and for colour-blind viewers; colours come from tokens.
- The field's arrays stay non-reactive; no per-frame allocation.
- It reuses the section plane (`render-010`) when present, so a person can cut the part and see stress inside.

## Effort

L (multi-session / needs design discussion)

## Testing

`resultField.spec.js` (value-to-colour mapping, a constant field, `NaN` cells drawn neutral, an empty field).

- **E2E spec:** `e2e/result-field.e2e.js` at `/`, with a fixture field: shown, legend values, deflection toggle, close restores colours and the gizmo.
- **Viewports:** all three with a snapshot at each.
- **Engines:** all three (WebGL).
- **Performance:** orbit frame time with the field shown stays inside 16 ms (`bench/orbit-frame-time.mjs`).
- **Acceptance scenarios this could break:** 1, 7 and 13 (recolour a body: its own colour must come back exactly).
- **Closed findings re-run:** `render-010` (section plane) once closed, `testing-039` (overlay and gizmo engine checks), `core-054` (colour override lost).

## As built (Opus half, 2026-12-22)

- **The producer does not exist yet.** No `analyse_stress` in `src/ai/tools/`; it is already filed as `ai-080` (`TODO/FIND-ai-080-analyse-stress-tool.md`), which depends on this task, so no new TODO. A fixture field drives the view until then.
- **Field contract** (`src/core/analysis/resultField.js`, framework-free): a voxel grid in world millimetres, Z-up, x fastest (`originMm`, `cellMm`, `dims`, `values` as `Float32Array` with `NaN` for no value, optional `displacementMm` three per cell), plus `bodyId`, `quantity`, `unit`. `createResultField` validates it and reads JSON `null` as `NaN`. A tool result never carries the arrays (it goes to the model as JSON): `registerResultField` returns a handle (`field: 'field-3'` in the result) and keeps the last 4.
- **Drawing: vertex colours on a display mesh**, not a 3D texture. Each mesh of the body gets a non-pickable child mesh, its triangles split until no edge is longer than one cell (`subdivideTriangles`, capped at 400,000 triangles). Without the split a box's 8 corners blend red to blue through purple, which is off the scale. Colours come from five `--result-scale-*` tokens (ColorBrewer RdYlBu, colour-blind safe, the same in both themes) and `--result-none` for cells with no value. They are stored as a 256-entry table in linear light. The body mesh wears an invisible material, so picking and selection still hit it. Deflection is one relative morph target (exaggerated to 1/20 of the grid diagonal) with a faint unbent body behind. Other unselected bodies are dimmed. Close is one ordinary paint pass, so every body gets its own material back (checked in the browser: `#6f8fb8`, opaque, after Close).
- **Section plane (`render-010`, closed):** the display mesh is a child of the body mesh, so the section's clipped-twin pass cuts it too. The cut face is the section colour, not the field. Colouring the inside of a cut needs the 3D-texture route; not done.
- **UI state** `src/stores/resultField.js`; **legend** `src/components/viewport/ResultLegend.vue`. **Show on part** on the card shows the field when its result carries a live handle (button reads **Hide colours**), else the ui-205 marker. The gizmo is hidden while shown.
- **Legend placement (judgment call):** top-centre covered the Operations toolbar at laptop and tablet. It is now a 172px card in the column under the view cube, which the toolbar's gizmo reserve always leaves free; at phone it is a bar under the toolbar from the left inset to the cube column. Checked by screenshot at 1440×900, 820×1180 (touch) and 390×844: nothing overlaps and Close is 44×44. Untested: a phone toolbar taller than about 100px (a two-selection operand line) could reach the bar at 116px.
- **e2e hook** (`VITE_E2E_HOOKS=1`): `window.__e2eResultField.attach(input)` gives the latest strength card a fixture field, so a spec presses the real **Show on part**; `.show(input)` shows one directly; `.info()` reads what the view drew.
- **Frame time** (`bench/orbit-frame-time.mjs --field [--deflection]`, new flags; headless Chromium, software rasteriser, Apple M4 Pro, 1440×900, 5 runs each): baseline p50 16.7, p95 18.4–18.7, p99 19.8–25.0 ms. Field p50 16.7, p95 18.3–19.4, p99 18.6–32.9 (one 178.6 ms frame in one set that did not repeat). Field with Deflection p50 16.7, p95 18.5–19.6, p99 20.0–27.4. p50 is vsync-bound in every case; the field adds under about 1 ms at p95. Not a GPU measurement.

## As built (Sonnet half, 2026-12-22)

- **E2E:** `e2e/result-field.e2e.js` at `/` (dev-only, like `analysis-result-card.e2e.js`: the scripted provider). It runs the `strength-check` turn, attaches a fixture field sized to the body's `data-body-bounds`, and presses the real **Show on part**. Asserts the legend min, max and peak, the display mesh, no overlap of the legend with the view cube, Operations toolbar or navigation chrome, **Close** at 44 px, **Deflection** on and off, and **Close** and **Hide colours** each restoring the gizmo and the body's exact material (`__e2eBodyMaterials`). A second test places two bodies, selects both, and checks the taller toolbar does not reach the legend. Ran 2 tests on all nine projects (3 engines by 3 viewports), 18 of 18 passed, with a snapshot per project in `test-results/result-field-snapshots/`; the rotating pair run 255 (chromium-laptop + firefox-phone) and the dev-only run (11 specs, same pair) were green.
- **Phone toolbar overlap (the untested risk):** with two bodies selected at 390x844 the Operations toolbar did not reach the legend bar in Chromium, Firefox or WebKit. No fix was needed. Not measured on real hardware.
- **Docs:** "Reading the colours" in `docs/strength-checks.md`; `strength-field-laptop.png` and `strength-field-phone.png` (and `.dark`) from `e2e/docs/strength-checks.docs.js`; `e2e/docs-media.spec.js` green.
- **Unit:** full run 637 files, 14268 passed; typecheck clean. `scripts/export-use.spec.js` flagged `clearResultFields` and `releaseResultField` (spec-only seams); both are allow-listed with a reason there.
- **Acceptance:** scenario 13 PASS by spec: Close and Hide colours restore the exact material (`result-field.e2e.js`), plus `color-opacity.e2e.js` and `inspector-color-control.e2e.js` in the full runs. Scenario 1 PASS by spec (`primitive-placement.e2e.js`, green in the pair run). Scenario 7 PASS by spec (`nav-chrome-tap.e2e.js`, and the legend is asserted clear of the navigation chrome at every viewport); not hand-driven with the `run` skill and not re-driven with the field shown. Closed findings: `render-010` `section-view.e2e.js`, `testing-039` `gizmo-overlay-pixels.e2e.js`, `core-054` (unit plus the colour specs above): all green in the pair run, not hand-driven; the section plus field case (cut face shows the section colour) is documented, not asserted.
- **`ai-080`:** it no longer waits on this task, but it still waits on `core-141` and `core-142`, so it stays waiting (rows 255 and 256), not Ready. Its `depends` no longer names `render-012`.
- **Owner:** `TODO/OWNER.md` H14, an iPhone check of the legend bar, the toolbar and Close. No result is recorded.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

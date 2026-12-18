---
title: Colour a body by an analysis result, with a legend
category: render
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [ui-180]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** see the stress on the part itself: blue where it is idle, red where it will crack, with a scale in MPa.

**Done** is a viewport mode that colours one body from a per-cell scalar field, with a legend, an exaggerated-deflection toggle, and a clean return to normal colours.

## Interaction model

- **Precondition** — an analysis result with a field exists for a body in this session (from `analyse_stress`).
- **Trigger** — **Show on part** on the result card (`ui-180`). While shown, a legend chip in the viewport chrome carries **Deflection** (toggle) and **Close** (`data-testid="result-field-close"`).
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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Offer the finished mesh while Lighten looks for pockets
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by ai-086)
depends: [ai-086]
status: done
---

## What shipped (2026-12-25)

As proposed: `optimiseLighten` takes a second signal (`meshNow`) that ends the pocket stage alone, and calls
`onMeshReady()` as that stage starts, which is what puts the button up. One thing beyond the proposal: on a phone the
progress row, with the button, arrived below the sheet's fold (43 % of the button on screen), so while the button is
on offer the row sticks to the foot of the sheet. An edit to the body during the run takes the button away, since the
tool would discard that mesh. The times in **Problem** are from before `perf-013`: on the 60 × 20 × 30 mm block of
`docs/strength-checks.md`, held at one end, in Chromium on one laptop, the button appeared after about 23 s, the run
left alone took 98.6 s, and a press showed the mesh in under half a second.

## Problem

Since `ai-086`, **Analyse → Lighten** works out the mesh and then looks for pockets, which takes the wait from tens of
seconds to two or three minutes on a small block. **Stop** throws both away, so a person who only wants the mesh must
wait for a search that used to not exist.

Shares `AnalysisPanel.vue` and `stores/analysisPanel.js` with `ui-215`: do not build the two at once.

## Interaction model

- **Precondition:** a Lighten run in the panel whose mesh is ready and whose pocket search is still running.
- **Trigger:** a **Use the mesh now** button beside **Stop** in the panel's progress row.
- **Feedback:** the search ends; the mesh preview, its figures and *A mesh, not editable: you chose not to wait for
  pockets.* appear, with **Apply** and **Discard**. Nothing is written until **Apply**.
- **Placement, selection response, selection count:** n/a, as Lighten today.
- **Small-screen behavior:** the button wraps in the progress row at 390 px and stays at tap size.

## Documentation

- **Page:** `docs/strength-checks.md`, "Lightening without the Assistant" and "How long it takes".
- **Example:** "Lighten the block to 40 %. When the line under the bar reads *Laying out pockets*, tap **Use the mesh
  now**, then **Apply**."
- **Media:** none; `lighten-panel.png` shows a finished run.

## Affected files

- `src/ai/tools/lighten.js`, `src/stores/analysisPanel.js`, `src/components/viewport/RunProgress.vue`, their specs
- `e2e/analysis-panel.e2e.js`, `docs/strength-checks.md`

## Proposed fix

A second signal for the pocket stage alone: aborting it lands the mesh outcome the run already holds, as running out of
time does, with its own reason. The Assistant's row is left as it is.

## Effort

S

## Testing

- **Unit:** the button shows only in the pocket stage; pressing it gives the mesh outcome and writes nothing; **Stop**
  still writes nothing.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: the block, press it, read the reason, **Apply**, **Undo**.
- **Viewports and engines:** three viewports; all three engines (worker).
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

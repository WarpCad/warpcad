---
title: Show a strength check as a card in the Assistant, and mark the critical point on the part
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [ai-078]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** a paragraph saying "the peak is at (12, 0, 3)" does not help a person find it. The result appears as a card with the headline numbers, and tapping it puts a marker on the part where it would break.

**Done** is a result card in the Assistant transcript for `check_strength` (and later `analyse_frame`, `analyse_stress`), a marker in the viewport at the critical point, and the pressure warning shown in the card in full, unable to be collapsed.

## Interaction model

- **Precondition** — an Assistant turn has returned a `check_strength` result in this session. Nothing need be selected.
- **Trigger** — the card appears by itself under the reply. Its **Show on part** button (`data-testid="analysis-show-on-part"`) is the control; it lives in the card, in the Assistant transcript.
- **Feedback** — the camera frames the body, a marker with a short label (for example "6.2 MPa") sits at the critical point, and the button reads **Hide marker**. The marker goes when the button is pressed again, when the body is edited or deleted, or when the next turn starts. Nothing is written to the document.
- **Placement** — n/a: no geometry is created.
- **Selection response** — n/a: the selection and inspector are untouched, so the transform gizmo does not move.
- **Selection count** — n/a.
- **Small-screen behavior** — not the same as desktop. At phone and tablet width the Assistant is a sheet over the viewport: **Show on part** drops the sheet to its Half height so the marker is visible above it. The card's buttons stay at tap size and the card never scrolls sideways.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Reading the result".
- **Example** — "After the reply, tap **Show on part** on the card. The view turns to the clamped end of the bar and a marker shows 6.2 MPa where it would crack. Tap **Hide marker** to remove it."
- **Media** — `e2e/docs/strength-checks.docs.js`, shots `docs/screenshots/strength-card.png` and `strength-marker.png`, and a movie `docs/media/strength-show-on-part.gif`, all embedded in `docs/strength-checks.md`.

## Affected files

- `src/components/ai/AnalysisResultCard.vue` and `.spec.js` (new)
- `src/render/` (a marker overlay; reuse the Tilt test's and Overlap panel's red-contact drawing if it fits)
- `src/stores/` (UI-only: which result's marker is shown; never the result's numbers as document state)
- `e2e/analysis-result-card.e2e.js` (new)
- `docs/strength-checks.md`

## Proposed fix

- The card renders from the tool result object the transcript already holds; no coordinate math in the component beyond its own layout (`CLAUDE.md`, Conventions). World-to-screen for the label is `src/render/`'s.
- Colours from design tokens; the warning uses the existing danger token, dark and light.
- The marker is render state, not document state: it never enters undo, a save or a merge.
- Check `src/ai/tools/overlay.js` and `capture_view` so an agent without a viewport (MCP) can ask for the same marker in a captured picture; if that is more than a few lines, file it as its own task.

## Effort

M (a few hours)

## Testing

`AnalysisResultCard.spec.js` (renders numbers with units, the warning cannot collapse, no marker button when the result has no location).

- **E2E spec:** `e2e/analysis-result-card.e2e.js`, at `/`, scripted provider: the card appears, **Show on part** shows the marker, editing the body removes it, a pressure result shows the full warning.
- **Viewports:** all three reference viewports with a snapshot at each, since small-screen behaviour differs.
- **Engines:** all three (a viewport overlay over WebGL).
- **Acceptance scenarios this could break:** 7 (touch-only navigation, the marker must not eat gestures), 17 and 24 (the Assistant transcript), 1 (bodies stay visible under the marker). Proposed scenarios 34 and 36 assert this card.
- **Closed findings re-run:** `ui-110` (overlay behaviour composables) and `testing-039` (overlay and gizmo engine checks): re-run their overlay checks with the marker shown. `ai-half-sheet` behaviour from `ui-142`: the activity row and **Undo AI turn** still show at Half height with a card in the transcript.

## As built (2026-12-22)

- **Card.** `src/components/ai/AnalysisResultCard.vue`, rendered under the **Checked strength** row in `ChatPanel.vue`. It reads `src/ai/analysisCard.js`, a pure function of the tool result (kept on the row as `ToolItem.analysis`, in memory only): load and pressure in N or MPa, peak stress or strain, where, margins per material in the recommended orientation, the fixed pressure warning word for word (a plain paragraph, nothing folds it) and the load-test line. No verdict, no pass mark.
- **Marker.** `src/stores/analysisMarker.js` (UI state only: which row, the point, the label, a frame request). `src/render/analysisMarker.js` projects the point each frame with `annotate.js`'s `worldToScreen`; `src/components/viewport/AnalysisMarker.vue` draws a ring and label, `pointer-events: none`, in `Viewport.vue`. **Show on part** frames the body (`orbit.frameBounds`), drops a Tall sheet to Half, and the button reads **Hide marker**. The marker goes on a second press, on any document version change (edit, delete, undo) and when the next turn starts. It never selects, never writes the document.
- **Taken as a reversible recommendation:** it frames the body, it does not turn the camera to a particular side of it, so the doc example says "frames the bar". The label is the peak stress ("16.3 MPa"), or strain as a percentage.
- **Tests.** `analysisCard.spec.js`, `AnalysisResultCard.spec.js`, `analysisMarker.spec.js` (store and render), `transcript.spec.js`; `e2e/analysis-result-card.e2e.js` (dev-only, scripted provider; snapshots in `test-results/analysis-result-card-snapshots/`).
- **Docs.** `docs/strength-checks.md` "Reading the result"; `strength-card.png`, `strength-marker.png`, `strength-show-on-part.gif` from `e2e/docs/strength-checks.docs.js`; the two older strength stills regenerated because the card now shows in them.
- **Follow-up filed:** `ai-084`, `capture_view` drawing the marker for an agent with no viewport. `overlay.js` only resolves a reference-image overlay and the offscreen renderer has no screen-space label path, so it is more than a few lines.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

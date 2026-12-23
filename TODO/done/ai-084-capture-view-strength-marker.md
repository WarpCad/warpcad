---
title: '`capture_view` draws a strength check''s marker, so an agent without a viewport can see where it breaks'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-22 by `ui-205`
depends: [ui-205]
status: done
---

**Filed 2026-12-22 by `ui-205`.** The Assistant's strength card puts a marker with a short label on the critical
point of a body (`src/stores/analysisMarker.js`, drawn by `src/components/viewport/AnalysisMarker.vue`). That marker
is a DOM overlay over the live view, so `capture_view` (which renders offscreen, `src/render/offscreenCapture.js`)
does not draw it, and an agent that has no viewport (MCP) cannot ask for it.

## Goal

**In user terms:** a Claude Code session driving a project file asks for the view of a bar and gets a picture with the
red marker and its "16.3 MPa" label at the point where the strength check says it breaks.

**Done** is a `capture_view` option (for example `marker: { pointMm, label }`, or `check: <a check_strength result>`) that
draws the same ring and label into the captured PNG, with the point and label rounded as the card shows them.

## Why it is its own task

`src/ai/tools/overlay.js` only resolves a **reference-image** overlay (`TODO/ai-008`) for a capture; the offscreen
renderer has no screen-space label path. A marker needs a world-to-screen projection and text drawn into the capture
canvas, a schema addition on `capture_view`, and a transport check for `ai`, `mcp` and `webmcp`: more than a few lines.

## Interaction model

n/a for the app's UI: no new control. The option is a tool argument. Selection, the Inspector and the document are untouched.

## Documentation

`docs/agent-tools.md` (the generated tool list) and `docs/strength-checks.md`, section "Reading the result": one sentence
saying an agent can ask for the marker in a captured picture.

## Affected files

- `src/ai/tools/capture.js`, `src/ai/tools/overlay.js`, `src/render/offscreenCapture.js` and their specs.
- `src/render/analysisMarker.js` (reuse its projection).

## Testing

Unit: the captured pixels at the marker's projected point are the danger colour; no marker with no option. No e2e spec of
its own beyond `e2e/ai-strength.e2e.js` asking for it through the scripted provider. Engines: Chromium plus one more.

## Effort

S to M.

## As built

- `capture_view` takes `marker: { pointMm, label }` (millimetres, world space; label up to 40 characters, such as "16.3 MPa"). The `check: <result>` form was not added: a `check_strength` result has many keys and the tool schemas are closed objects, so the plain form is what the agent passes (`peak.atMm` and the figure with its unit).
- The point is projected with `worldToScreen` through `captureMarkerPoint` (`src/render/analysisMarker.js`) from the capture's own camera; `drawAnalysisMarker` draws the ring and label with plain 2D canvas calls after the scene is read back and scaled down, so the text is not supersampled and does not touch `contentFraction`. Text uses `fillText` with `system-ui`, which behaves the same on Chromium, Firefox and WebKit; `roundRect` is avoided (older WebKit). The label is kept inside the picture. It is not drawn with `overlay` (a straight-down orthographic view): that combination is refused.
- The tool stays `transports: ['ai']`: `capture_view` needs the browser's GPU, so it is not on `mcp` or `webmcp` (existing specs hold that). The option rides on the one tool; there is no second registry.
- Tests: Node cannot read pixels, so the unit tests check the projected point and the recorded canvas calls (ring centre, stroke colour, label position). `e2e/ai-strength.e2e.js` (dev-only, scripted `strength-capture` transcript) counts the danger-coloured pixels in the returned picture. Run on the rotating pair of `npm run test:e2e:dev`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

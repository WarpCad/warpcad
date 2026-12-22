---
title: '`capture_view` draws a strength check''s marker, so an agent without a viewport can see where it breaks'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-22 by `ui-205`
depends: [ui-205]
status: open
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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

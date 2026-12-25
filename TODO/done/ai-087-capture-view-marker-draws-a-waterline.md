---
title: '`capture_view` can draw a waterline'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by ai-083)
depends: []
status: done
---

**What shipped** (2026-12-25). `marker.pathsMm` as proposed: at most 16 outlines and 600 points, at least 2 points each,
drawn over the picture (the result's note says the far side shows through, as the viewport's line does); a segment with an
end behind the camera is left out. Three things went beyond the file:

- `analyse_hull` now thins its waterline (240 points at most, to 0.1 mm unless a hull needs more slack to fit, rounded to 0.01 mm), so an agent can write it back
  into the call; a finely meshed hull gave hundreds or thousands of points.
- The preview host of the live bridge (`npm start`, `npm run preview`) refused any reply over 64 KiB, so a
  `capture_view` picture over about 48 KB never reached an MCP client, with or without a marker. The limit is now 12 MiB.
- Driving scenario 39: a heavy weight near one end of a hull threw a `RangeError` (*Something went wrong*, the turn lost).
  `floatingPosition` now refuses it in a sentence.

## Goal

The request, as written in `TODO/NEW-TODO.md` ("ai: `capture_view` cannot draw a waterline"):

> Found by `ai-083`. `analyse_hull`'s result card draws the waterline on the hull (a closed outline in world mm plus a labelled ring) through **Show on part**, but `capture_view`'s `marker` takes one point and a label only (`src/ai/tools/capture.js`, `src/render/analysisMarker.js`), so an agent without a viewport sees the ring and no outline. Fix idea: let `marker` carry `pathsMm` the way `stores/analysisMarker.js` now does, and draw it with `drawAnalysisMarker`'s plain 2D calls.

Done means: a `capture_view` call whose `marker` carries the outline from `analyse_hull` returns a picture with the outline, the
ring and the label on the hull.

## Interaction model

Does not apply: this changes what a tool draws into its picture. No control in the app changes.

## Documentation

- **Page:** `docs/agent-tools.md` and `docs/agent-prompting.md` are generated from the tool's schema (`scripts/agent-docs.mjs`);
  regenerate them. `docs/model-boats.md` gains a line if the outline is worth asking for by name.
- **Example:** "Where does the hull float? Show me a picture with the waterline drawn." **Media:** none.

## Affected files

- `src/ai/tools/capture.js` (the `marker` schema, its checks and `markerDrawn`) and `capture.spec.js`
- `src/render/offscreenCapture.js` (`markerForCapture`)
- `src/render/analysisMarker.js` (`captureMarkerPoint`, `drawAnalysisMarker`) and its spec
- `src/ai/transcript.js`: the `analyse_tipping` comment gives this gap as the reason it has no card, and points at
  `TODO/NEW-TODO.md`. Point it at this task, or remove it.

## Proposed fix

Add an optional `pathsMm` to `marker`: closed outlines in world millimetres, the shape `src/stores/analysisMarker.js` holds.
Project each point the way the marker's own point is projected and stroke the outline with plain 2D calls, under the ring
and label. Cap the number of outlines and points in code, and refuse a value that is not finite, as `pointMm` does.

To settle while building: the outline is drawn over the picture, so the hull does not hide its far side as it may in the
viewport. Say so in the result's note, or draw it another way. A point behind the camera must not draw a stray line.

A card for `analyse_tipping` is not part of this task.

## Effort

M

## Testing

- **Unit:** `capture.spec.js`: the paths are accepted, capped and refused when malformed, and a marker without them gives the
  same call as today. The marker's spec: the outline is stroked at the projected points; one point, no points, and a point
  behind the camera.
- **E2E spec:** `e2e/ai-capture.e2e.js`, navigating to `/`: a scripted capture with an outline changes the picture's pixels
  along it.
- **Viewports and engines:** one viewport is enough (the picture has its own size); all three engines (canvas and WebGL).
- **Acceptance scenarios this could break:** 39.
- **Closed findings re-run:** `ai-084` (a point and label alone still draw).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

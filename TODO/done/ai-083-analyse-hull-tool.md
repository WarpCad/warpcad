---
title: '`analyse_hull`: waterline, stability and speed for a model boat'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-147, ui-205]
status: done
---

**What shipped (2026-12-23).** `analyse_hull` as proposed, on the `ai`, `mcp` and `webmcp` transports, with these choices (each stated in the tool's reply; `Q294` in `OWNER.md` asks whether to keep them): masses are `{ massKg, positionMm? | bodyId? }`, a weight with no place sits at the hull's own centre; fresh water unless `water: "salt"`; speed defaults to hull speed; a hull that sinks is an answer (with the most it can carry), a capsizing one reports its figures at the last position tried. It also gives the righting-arm curve (0 to 90 degrees) and the fixed FDM sealing line, and makes no claim about the skin. The waterline is passed as closed outlines in world mm (`src/core/analysis/hydro/waterline.js`, new: the water's plane against the hull's outside, the inner wall of an open deck dropped). `ui-205`'s marker took only a point, so it was extended minimally: the store carries `pathsMm` and a caption, `src/render/waterlineLines.js` draws them as one line in the scene, and `analysisCard.js` builds the hull card. Scenario 39 added. Not driven: a real model using the tool.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "Here is my hull, the battery goes here, the motor there. Where is the waterline and will it tip?"

**Done** is a read-only tool taking a hull body, a list of masses (bodies in the project with a mass, or explicit points) and fresh or salt water, returning draught, freeboard, trim, GM with a plain verdict, hull speed and power for a speed, plus the fixed line that an FDM hull must be sealed.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and a hull body exists.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `analyse_hull`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document changes; the result card (`ui-205`) offers **Show on part**, which draws the waterline on the hull.
- **Placement** — n/a: read-only.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, unless one hull body is named.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — new `docs/model-boats.md` (sidebar entry), linked from `docs/strength-checks.md`.
- **Example** — "With a hull in the project, type: *All up it weighs 1.5 kg with the battery 100 mm behind the middle. Where does it float?* The reply gives the draught in mm, how far the stern sits down, and whether it is stable. Tap **Show on part** to see the waterline."
- **Media** — `e2e/docs/model-boats.docs.js`, shots `docs/screenshots/hull-reply.png` and `hull-waterline.png`.

## Affected files

- `src/ai/tools/hull.js` and `.spec.js` (new)
- `src/ai/tools/index.js`
- `docs/model-boats.md` (new)
- `e2e/ai-hull.e2e.js` (new)

## Proposed fix

A wrapper over `core-147`. The waterline is passed to `ui-205`'s marker as a polyline in world mm. No strength claim about the hull skin.

## Effort

M (a few hours)

## Testing

`hull.spec.js`: the box barge, a hull that sinks, a capsizing hull, masses outside the hull, salt against fresh water.

- **E2E spec:** `e2e/ai-hull.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `analyse_hull` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. A new scenario for the boat is proposed only if this is built; draft it here first.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. 
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines, and all three viewports for the waterline drawing.

**Decided 2026-12-24 (owner, /owner), Q294:** Keep all five assumptions, each stated in the reply.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

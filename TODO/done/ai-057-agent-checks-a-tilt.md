---
title: Let the agent check and picture a tilt with the existing tools
category: ai
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-114, ai-056]
status: done
---

> **Shipped as written, with these differences.** The tools are synchronous, so the tilt runs in the
> page's thread through new `prepareTiltSync`, `checkTiltAngleSync` and `sweepTiltSync` in
> `core/tilt.js`; the sweep became one generator shared with the worker driver. Edge ids are
> `e<index>-<check>` (`src/ai/tools/edgeList.js`) so a stale id is detectable. `capture_view` turns the
> geometry in the tool, so `offscreenCapture.js` needed no change. `check_clearance`'s `a` and `b` are
> now optional when `tilt` is given. The fit-check wording is in the system prompt and the docs, not
> the MCP server instructions (they are at their character cap).

## Goal

Asked "does the Pi case hit anything when it's tilted onto the Pi?", an agent answers with the part,
the angles and a picture. It does this through options on the tools it already has, the same
check as the person's Tilt test (`ui-177`), not a new tool. The owner chose the simple Tilt test
over a path tool (2026-12-05), so the agent side stays small too.

Done when, on all three paths (MCP, WebMCP, BYOK chat, one registry in `src/ai/tools/`):

- `describe_body` lists a body's straight edges (`edges: [{ id, fromMm, toMm }]`, at most 24), so the
  model names an edge instead of guessing an axis;
- `check_clearance` takes `tilt: { id, edge, angleDeg?, includeHidden? }`. With `angleDeg` it checks
  that one angle; without it, it sweeps ±45° and returns the hit ranges (`core-114`);
- `capture_view` takes `tilt: { id, edge, angleDeg }` to draw the tilted copy with its overlap in red;
- the instructions say to use `tilt` when a part rocks or rotates into place.

## Interaction model

No new control, and nothing is written: these are read-only checks.

## Documentation

- **Page** — `docs/mcp.md`, `docs/agent-prompting.md`, and an "Ask the Assistant" paragraph in
  `docs/checking-fit.md` (from `ai-056`).
- **Example** — "The Pi case tilts on about its bottom edge away from the jacks. Does it hit anything
  on the way?" The agent finds the edge in `describe_body`, calls `check_clearance` with `tilt` (no
  angle, so it sweeps), then `capture_view` at the worst angle. It replies "The case hits Raspberry Pi
  › ethernet from 6° to 18°", with the picture.
- **Media** — none required (agent output varies).

## Affected files

- `src/ai/tools/read.js` (`describe_body` edges)
- `src/ai/tools/clearance.js` (`tilt`)
- `src/ai/tools/capture.js`, `src/render/offscreenCapture.js` (`tilt`)
- `src/ai/tools/index.js`, `src/ai/mcpInstructions.js`, the `warpcad://guide` resource

## Proposed fix

1. Edges are numbered in `hinge/edges.js`'s order, which is stable for unchanged geometry. A stale
   edge id (the body changed) is refused with "describe_body again".
2. One sweep per call, inside the existing per-turn call limit.
3. On the MCP-file path, `check_clearance`'s `tilt` runs in Node through the same framework-free code
   if the kernel loads there, as `check_clearance` already does. `capture_view`'s `tilt` is
   browser-only and is refused with a reason on that path.

## Effort

S–M

## Testing

- **Unit** — `read.spec.js`: a box lists 12 edges, and a dense mesh lists no more than 24.
  `clearance.spec.js`: the `core-114` fixture through `tilt` matches `sweepTilt`; one angle matches
  `checkTiltAngle`; a stale edge id is refused. `capture.spec.js`: `tilt` reaches the renderer
  (mocked) and is refused on the MCP path.
- **E2E** — extend `e2e/webmcp.e2e.js` with a `check_clearance` `tilt` call on the fixture, asserting
  that the hit names `ethernet`. No API key: BYOK through a mocked endpoint only.
- **Engines** — Chromium, Firefox and WebKit for the E2E; Chromium for unit specs.
- **Acceptance** — re-drive 25 (An MCP agent edits the project you have open) and 27 (An in-browser
  agent adds ten cubes).
- **Closed findings re-run** — `ai-041` gap 4 (parts of one group named in a check).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

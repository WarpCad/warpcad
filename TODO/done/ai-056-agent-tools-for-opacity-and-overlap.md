---
title: Give the agent opacity, overlap pictures and part-by-part clearance
category: ai
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-113]
status: done
---

> **What shipped (2026-12-06).** As proposed, with three differences. (1) `style.recolor` stays in
> `NOT_OFFERED`: the coverage spec requires every operand-taking registry op to be offered through
> `operate` or declined, so the entry now says it has its own tool, `set_color`. (2) The overlap colour
> is a new theme token, `--scene-overlap` (`theme.js`, `semantic.css`), because the style guard
> forbids a hardcoded colour in `src/render/`. (3) The fit-check guidance lives in the guide text
> (`prompt.js`) and the `build` recipe, not the MCP server instructions, which were already 1 character
> under their 2,048 cap; the instructions keep the existing pointer to the guide. `capture_view`'s
> schema changed, so `drawing-board.json` was re-stamped (`npm run ai:stamp`; its calls are unchanged).
> `capture_view` is browser-only, so on the MCP file path it is not offered at all and `overlaps` needs no
> separate refusal. The overlaps use `overlapsOf` on the turn's fork, synchronously, like `check_clearance`.

## Goal

An agent checking a fit sees what a person sees with `ui-174`, `ui-175` and `ui-176`. It can make a
case see-through, take a picture with the overlaps drawn in red, and read which parts hit. For
example, asked "does the Pi case hit the ethernet port?", it answers with the part name, the size of
the overlap and a picture, not just one volume number for the whole body.

Three gaps today:

1. **No recolour tool.** `style.recolor` is in `NOT_OFFERED` (`src/ai/tools/operate.js`, around line
   566) as "a later addition". An agent cannot set colour or opacity at all.
2. **`capture_view` ignores opacity and cannot draw overlaps.** `offscreenCapture.js` reads
   `body.color` but not `colorAlpha`. It already takes `section` (so cut views exist for agents) and
   `highlight`, but not overlap solids.
3. **`check_clearance` names no parts.** `core-113` adds `overlaps` with part names and bounds. This
   task covers the tool description and the instructions that tell an agent to use them.

Done when, on all three paths (MCP, WebMCP, BYOK chat, through the one registry in `src/ai/tools/`),
a `set_color` tool writes colour and opacity for a body or a named part. `capture_view` renders
opacity and takes `overlaps: [idA, idB, …]` to draw `core-113`'s overlap solids in the danger colour.
The guide resource and `mcpInstructions.js` say to use these when asked about fit.

## Interaction model

No new control. Agent writes appear in the open tab like any other `ai` or `mcp`-origin change, and
**Undo AI turn** reverses a `set_color`. The Assistant's activity row for a check already exists
(`ActivityRow.vue`, the `ai-007` check row); `capture_view` with overlaps uses it unchanged.

## Documentation

- **Page** — `docs/mcp.md` and `docs/agent-prompting.md` (tool list and a fit-checking prompt), plus a
  short "Ask the Assistant" section in `docs/checking-fit.md`.
- **Example** — in the Assistant: "Make the Pi case 30 % see-through and show me where it hits the
  board." The agent calls `set_color` on the case with opacity 0.3, then `check_clearance`, then
  `capture_view` with `overlaps` set to the case and the Pi. It replies with "Pi case × Raspberry Pi ›
  ethernet, 101 mm³" and the picture. **Undo AI turn** makes the case opaque again.
- **Media** — none required (agent output varies). If a still is added, it comes from a mocked
  endpoint in `e2e/docs/`, never a live key.

## Affected files

- `src/ai/tools/style.js` (new): `set_color { id, color: '#rrggbb', opacity?: 0.1–1, part? }`, through
  `document.setColorOverride` with the turn's origin
- `src/ai/tools/operate.js` (remove `style.recolor` from `NOT_OFFERED`, with a pointer to `set_color`)
- `src/ai/tools/capture.js` and `src/render/offscreenCapture.js` (opacity, `overlaps`)
- `src/ai/tools/clearance.js` (description names the `overlaps` field and `includeHidden`)
- `src/ai/tools/index.js` (table row), `src/ai/mcpInstructions.js`, the `warpcad://guide` resource
- `mcp/` (only if the MCP server lists tools by hand; it should read the registry)

## Proposed fix

1. `set_color` validates the hex colour, an opacity in [0.1, 1] (below that a part is unfindable,
   the same limit as `ui-174`'s slider), and that the part exists on a group. It refuses a part on a
   plain solid with the message `clearance.js`'s `sideOf` uses. Opacity alone keeps the colour on
   screen, as in `ui-174`.
2. `capture_view`'s `overlaps` calls `core-113` in the worker (capture is browser-only already) and
   adds the overlap meshes with the shared x-ray material. On the MCP-file path, where there is no
   renderer, the field is refused with a reason, like other browser-only fields.
3. The instructions gain one line: to check a fit, call `check_clearance` (with `includeHidden` for
   plug clearance), then `capture_view` with `overlaps` and, if useful, a `section`.

## Effort

M

## Testing

- **Unit** — `style.spec.js`: colour and opacity written as one record with the turn's origin; opacity
  alone keeps the on-screen colour; part on a group; refusals for a bad hex, an opacity of 0.05 or 1.5,
  an unknown part, and a part on a plain solid. `capture.spec.js`: opacity reaches the material
  (mocked renderer); `overlaps` with fewer than 2 ids is refused; `overlaps` on the MCP path is
  refused. `index.spec.js` and `operate.spec.js`: `style.recolor` is no longer in `NOT_OFFERED` and the
  coverage check still passes.
- **E2E** — extend `e2e/webmcp.e2e.js` (and `e2e/ai-live-bridge-preview.e2e.js` if the live bridge
  needs its own check), which already drive tools against `/`, to call `set_color` with opacity 0.3 and assert the mesh is
  translucent in the tab, then **Undo AI turn** and assert it is opaque. No API key: BYOK is covered
  by a mocked endpoint only (memory: no API-key testing).
- **Engines** — Chromium, Firefox and WebKit for the E2E (translucent WebGL), Chromium for the
  capture unit specs.
- **Acceptance** — re-drive 25 (An MCP agent edits the project you have open), 27 (An in-browser
  agent adds ten cubes) and 24 (Edit while the Assistant works).
- **Closed findings re-run** — `ai-041` gap 4 (measuring between parts of one group) and `ai-051`
  (agent delete), whose tool-coverage spec this task extends.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

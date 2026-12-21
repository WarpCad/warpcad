---
title: '`list_print_materials`: the agent reads material figures instead of recalling them'
category: ai
kind: feature
priority: medium
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-136]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** when a person asks "PLA or PETG?", the Assistant quotes the app's sourced table, with its ranges, and not whatever a model remembers.

**Done** is a read-only tool that returns the material table (or one material for a given print orientation and load direction) with sources and uncertainty, and a system-prompt rule that strength figures come from tools.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and nothing else; no body is needed.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `list_print_materials`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document or viewport changes.
- **Placement** — n/a: read-only, creates no geometry.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, for an unknown material name, listing the known ones.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — new `docs/strength-checks.md` (sidebar entry per `.claude/commands/docs.md` Step 4), section "Materials". This task creates the page; `ai-078`, `ai-079` and `ui-205` extend it.
- **Example** — "Open **Assistant** and type: *Compare PLA and PETG for a part loaded across its layers.* The reply lists strength, stiffness and softening temperature for both, as ranges, and says which figure is least certain." Units are MPa, GPa and °C.
- **Media** — `e2e/docs/strength-checks.docs.js`, shot `docs/screenshots/strength-materials.png`, embedded in `docs/strength-checks.md`.

## Affected files

- `src/ai/tools/materials.js` and `.spec.js` (new)
- `src/ai/tools/index.js` (register `createMaterialsTool()`)
- `src/ai/prompt.js` (one rule: quote strength figures from tools, state ranges)
- `docs/strength-checks.md` (new)
- `e2e/ai-strength.e2e.js` (new)

## Proposed fix

Copy the shape of `src/ai/tools/printability.js`: a frozen defaults object, a schema built with `objectSchema`, a result that names what it did not cover. Input: optional `material`, `buildDirection`, `loadDirection`. Output: values with `min`, `max`, `source`. Read-only, so no write origin is needed and it never enters an AI turn's undo.

## Effort

S (< 1hr)

## Testing

`materials.spec.js` (tool level): the full table, one material, an unknown name, a load across the layers, the strict-wire schema (`toStrictWire`).

- **E2E spec:** `e2e/ai-strength.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `list_print_materials` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Proposed scenario 34 (decision record) is the one this serves; it does not exist until `testing-077`.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. 
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines, as `e2e/ai-scripted.e2e.js` runs: the Assistant path stores its key in IndexedDB.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

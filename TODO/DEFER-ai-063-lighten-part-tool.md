---
title: '`lighten_part`: the agent carves away material a load does not need'
category: ai
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-125, ai-062]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** "Make this bracket as light as you can while it still holds 50 lb." A new, lighter body appears beside the original, printable without support, with its new stress reported.

**Done** is a tool that runs `core-125` on a body and lands the result as one new body in the AI turn, leaving the original hidden, not deleted, so **Undo AI turn** restores everything.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and exactly one watertight body is named, with fixed faces, loads and the faces to keep.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `lighten_part`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Progress with **Stop**; then a new body appears in the viewport and the Objects list, named after the original, and the reply gives mass before and after and the new peak stress. **Undo AI turn** removes it and shows the original again.
- **Placement** — The new body appears at the original's transform, on purpose: it replaces that part in place. This is an operation on existing geometry, not creation, so the placement rule's drag does not apply.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, unless exactly one body id is given.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Lighten a part".
- **Example** — "With a solid bracket block in the project, open **Assistant** and type: *Lighten this bracket to 40 % of its volume. Keep the screw faces and the shelf face. It prints with the back face on the bed.* A webbed bracket replaces the block; the reply gives grams before and after."
- **Media** — `e2e/docs/strength-checks.docs.js`, shot `docs/screenshots/strength-lightened.png`, movie `docs/media/strength-lighten.gif`.

## Affected files

- `src/ai/tools/lighten.js` and `.spec.js` (new)
- `src/ai/tools/index.js`
- `docs/strength-checks.md`
- `e2e/ai-lighten.e2e.js` (new)

## Proposed fix

- The result is a mesh asset feature on the timeline (the document never persists a derived mesh as state; a mesh asset is an import, which is the existing way a mesh enters a document, `docs/decisions/mesh-import.md`). Decide with the owner whether a generated mesh asset is acceptable or whether the result must be re-expressed as features; log it as a question, take the mesh asset as the reversible default.
- Lands through the command layer in the turn's `ai`-origin batch.
- Asset size is capped; decimate the surface before storing.

## Effort

L (multi-session / needs design discussion)

## Testing

`lighten.spec.js`: the result is one new body, the original is hidden, the asset is under the cap, refusals.

- **E2E spec:** `e2e/ai-lighten.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `lighten_part` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Also 10 (save, reload, nothing changed), 11 (export opens elsewhere), 22 (merge) and 26 (mesh asset bodies), because a new asset enters the project file.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. `core-054` and `core-055` (captured parts losing colour or refusing): the new body keeps the original's colour and can be saved to the library.
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines (worker, IndexedDB persistence of the asset).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

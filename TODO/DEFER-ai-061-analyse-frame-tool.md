---
title: '`analyse_frame`: split a load between the legs, struts and rails of a stick model'
category: ai
kind: feature
priority: low
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-120, ai-060]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** "Will this stool hold me, and does it need stretchers?" The Assistant describes the legs and rails as members, and the tool returns the force in each, the sway, and each leg's buckling margin.

**Done** is a read-only tool taking nodes, members (each naming the body it stands for, or explicit section sizes), supports and loads, and returning member forces, reactions, displacements and buckling margins, with the end condition it assumed for each member stated.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and the members' bodies exist, or the model gives explicit section sizes.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `analyse_frame`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document changes.
- **Placement** — n/a: read-only.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, when the model has no supports or is a mechanism, naming the loose node.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Frames: stools, brackets and trusses".
- **Example** — "With a four-legged stool in the project, type: *A 100 kg person sits on this. Do the legs buckle?* The reply gives the load on each leg in newtons and the buckling margin for a leg free at the floor and for one held by stretchers."
- **Media** — `e2e/docs/strength-checks.docs.js`, shot `docs/screenshots/strength-frame-reply.png`.

## Affected files

- `src/ai/tools/frame.js` and `.spec.js` (new)
- `src/ai/tools/index.js`
- `docs/strength-checks.md`
- `e2e/ai-strength.e2e.js`

## Proposed fix

A thin wrapper: validate, take section properties from `core-117` where a member names a body, call `core-120`, shape the result. Cap nodes and members in `src/ai/tools/limits.js`.

## Effort

M (a few hours)

## Testing

`frame.spec.js`: the stool (245 N a leg at rest), a two-bar bracket, a mechanism refused, a member naming a missing body, the node and member caps.

- **E2E spec:** `e2e/ai-strength.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `analyse_frame` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Proposed scenario 35.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. 
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

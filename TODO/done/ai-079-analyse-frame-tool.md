---
title: '`analyse_frame`: split a load between the legs, struts and rails of a stick model'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-138, ai-078]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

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

A thin wrapper: validate, take section properties from `core-135` where a member names a body, call `core-138`, shape the result. Cap nodes and members in `src/ai/tools/limits.js`.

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

## As built

Closed 2026-12-22.

- `src/ai/tools/frame.js` registers `analyse_frame { nodes, members, supports, loads?, plane? }` (read-only; `ai`, `mcp` and `webmcp` from the one registry). It wraps `core-138`'s `solveFrame`: a member names its body (`body`; the section is the body cut through its centre of volume, square to the member, by `core-135`'s `sectionOf`, with the principal axes set so the weak axis is the buckling one) or gives explicit sizes (`section`). The modulus is the material table's in-plane value (PLA by default; `core-136`). A load is a force in N or a weight in N, kg or lb, acting down.
- The result gives each member's force (compression negative), shear, moment, a section note, and a `buckling` block with the end condition, its K, the critical load and the margin, plus reactions, node displacements, a one-line `summary`, the solver's assumptions and `notChecked`.
- `src/ai/tools/limits.js` gained `frameNodes: 50` and `frameMembers: 100`; the caps refuse with a sentence. `src/ai/prompt.js` gained the rule (state each end condition, never call a frame safe); the activity row reads **Analysed frame**.
- `e2e/ai-strength.e2e.js` plays `e2e/fixtures/ai/strength-frame.json` (dev-only scripted provider). It proves plumbing, not the model's judgement. Docs: `docs/strength-checks.md`, "Frames: stools, brackets and trusses", still `strength-frame-reply.png` (and dark) from `e2e/docs/strength-checks.docs.js`; `docs/agent-tools.md`, `docs/agent-prompting.md` and `public/llms-full.txt` regenerated.
- **Performance** (node, one thread): the 8-node, 8-member stool solves in about 1 ms warm; a model at both caps (50 nodes, 97 members) in 24 to 123 ms. It runs in the tool call, not in the kernel worker, since it is not kernel geometry.
- Re-driven, by spec (not hand-driven): acceptance 17, 24, 25 and 27 (Last run lines added to `TODO/ACCEPTANCE.md`); closed findings `ai-053` (`frame.spec.js`: every unit-named schema property names its unit) and `ai-050` (`frame.spec.js`: listed on `ai`, `mcp` and `webmcp`; `e2e/webmcp.e2e.js` green). No new scenario: 34 to 36 cover strength checks and this tool needs no live-model drive of its own beyond the plumbing spec.
- Judgement calls (taken, reversible):
  1. The solver's Euler margin is K = 1. A member's `endCondition` (the four of `check_strength`'s column) rescales the critical load by 1/K²; with none given it reads pinned-pinned and the result says so in that member's `buckling.assumed`. It is never silently assumed.
  2. A body's torsion constant is the polar moment (exact for a round, an over-estimate for a rectangle); torsion barely loads a stool's legs and rails, and the assumption is listed.
  3. Poisson's ratio is taken as 0.35 for the shear modulus; the material table has no figure for it.
  4. A member's section is held constant along it; a body whose section varies is read at its centre.
  5. The in-plane modulus is used for every member, so a leg whose load runs across its layers is less stiff than the figure says. Said in the assumptions.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

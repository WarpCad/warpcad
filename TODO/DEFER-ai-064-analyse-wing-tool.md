---
title: '`analyse_wing`: lift, and what the spar carries, for a model aeroplane'
category: ai
kind: feature
priority: low
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-128, ai-060]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** "My plane weighs 1 kg. Will the wing spar survive a 4 g pull-up?" The reply gives lift per half wing, the root bending moment, the spar's stress and the g at which it gives up.

**Done** is a read-only tool taking the wing body (and optionally the spar body), all-up mass, airspeed and load factor, returning the lift distribution, root shear and moment, the stall-speed estimate, and the spar check through `check_strength`'s code.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and a wing body exists.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `analyse_wing`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document changes; the result card (`ui-180`) marks the spar root.
- **Placement** — n/a: read-only.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, unless one wing body is named.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — new `docs/model-aircraft.md` (sidebar entry), linked from `docs/strength-checks.md`.
- **Example** — "After the Assistant has built a wing (see the airfoil example), type: *The plane weighs 1 kg. Can the spar take a 4 g pull-up?* The reply gives about 20 N a half wing and a root moment near 4 N·m, then the stress in the spar."
- **Media** — `e2e/docs/model-aircraft.docs.js`, shot `docs/screenshots/wing-loads-reply.png`.

## Affected files

- `src/ai/tools/wing.js` and `.spec.js` (new)
- `src/ai/tools/index.js`
- `docs/model-aircraft.md` (new)
- `e2e/ai-wing.e2e.js` (new)

## Proposed fix

A wrapper over `core-128` and `ai-060`'s section check. States: inviscid, no stall modelling, no flutter. Adds the temperature note when the material is PLA.

## Effort

M (a few hours)

## Testing

`wing.spec.js`: the record's example, a wing with no spar body, refusals.

- **E2E spec:** `e2e/ai-wing.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `analyse_wing` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Proposed scenario 38 is written and driven here, as an extension of 17.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. `e2e/sketch-airfoil.e2e.js` stays green: the wing's parameters are read, not changed.
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: '`analyse_wing`: lift, and what the spar carries, for a model aeroplane'
category: ai
kind: feature
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-146, ai-078]
status: done
---

**What shipped (2026-12-23).** `analyse_wing` as proposed, with these choices made along the way (each is stated in the tool's own reply, and `Q293` in `OWNER.md` asks whether to keep them): the wing is read from the sketch's own numbers when it is an airfoil loft, else from sections cut through the body, and either way as the **right half** of the wing; an optional `spanMm` (tip to tip) stretches a printed panel to the real span, and with none the body's own span is used and the reply says to pass the real one (Q286's reversible route); airspeed is assumed (the speed at which the pull-up needs a lift coefficient of 0.6) unless given; the stall speed is an estimate at an assumed C_Lmax of 1.2; the spar is a cantilever held at its low end, loaded with the root shear at the centre of lift, through `check_strength`'s `checkLoadCase`, and the result adds `failsAtLoadFactor`, the g at which each material reaches its allowable. The result card marks the spar root (the transcript hands the card the spar's section check). No change to the system prompt: it has no room (the live guide is 1 character under its 12,000 cap), so the guidance lives in the tool description. Driving scenario 38 found that at phone and tablet width the marker sits behind the Assistant sheet for a tall body; filed in `TODO/NEW-TODO.md`.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "My plane weighs 1 kg. Will the wing spar survive a 4 g pull-up?" The reply gives lift per half wing, the root bending moment, the spar's stress and the g at which it gives up.

**Done** is a read-only tool taking the wing body (and optionally the spar body), all-up mass, airspeed and load factor, returning the lift distribution, root shear and moment, the stall-speed estimate, and the spar check through `check_strength`'s code.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and a wing body exists.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `analyse_wing`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document changes; the result card (`ui-205`) marks the spar root.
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

A wrapper over `core-146` and `ai-078`'s section check. States: inviscid, no stall modelling, no flutter. Adds the temperature note when the material is PLA.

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

**Decided 2026-12-24 (owner, /owner), Q293:** Keep all five assumptions, each stated in the reply.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

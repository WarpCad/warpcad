---
title: '`analyse_stress`: a full stress, vibration or heat analysis of a body, run from the Assistant'
category: ai
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-141, core-142, ai-078]
status: done
---

**As built (2026-12-23).** `src/ai/tools/stress.js`: `analyse_stress` with modes `static` and `modal`, offered on `ai`, `mcp` and `webmcp`. **Thermal is not built**: `core-145` was open when this was built (it closed on `main` while the landing waited, and its mode is not wired), so the mode enum is `['static','modal']` and a `thermal` call fails validation (tested); the docs say so. Static returns the peak von Mises (MPa) and where, the largest movement, the across-layer check, the mesh used, the stated accuracy and the hand-formula cross-check; modal returns the lowest frequencies. The field goes out as a `render-012` handle only. Refusals: not one body, nothing fixed, no load, over 100,000 cells (`limits.js`, `stressCells`; 120 s `stressSolveMs`). **Beyond the Affected files, an architecture change to the tool contract**: a long read returns `{ pending: Promise }`; the registry chains its bookkeeping and `agent.js`, `bridge/tabEndpoint.js` and `mcp/projectFile.js` await it (recorded in `docs/decisions/ai-partner.md`); `ToolContext` gained `signal`, `onProgress` and `liveGeometryOf` (an edit mid-solve discards the result; the tab endpoint takes its after-state before the await). `analysisJob.js` runs `solveModal`; `capture_view` gained an optional `field` handle; the transcript, `ActivityRow.vue` ("working NN %") and the analysis card (title, Hz headline) show progress. Closed-form results, reported not adjusted: tip deflection 0.04 % from FL³/3EI; first frequency 0.03 % from `core-142`'s Euler-Bernoulli; peak von Mises 17.6 % low against σ = FLc/I (inside its 20 % tolerance; stress is read at cell centres, about 14 % low at 7 cells through the depth, stated in the result). Tests: `stress.spec.js` (25, worker stood in at its boundary), 272 unit files and 4,596 tests green over the affected directories, typecheck clean. E2E: `e2e/ai-stress.e2e.js` green on four engine/viewport projects. **Not done**: the docs media (`e2e/docs/strength-checks.docs.js` shot `strength-stress-field.png` and movie `strength-analyse.gif`; the docs section is text only, to avoid dead image links); `bench/bundle-load.mjs` and `perf-002`; the `core-085` frame-time reading; scenarios 24 (mid-solve edit), 25 and 27 not driven in a browser by hand and scenario 37 not driven by a person; Stop and the mid-solve edit are unit-tested only. No owner action is needed for the media.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "Show me where this bracket is stressed." The Assistant runs the solver, the part is coloured by stress, and the reply gives the peak, where it is, and how it compares with the hand formula.

**Done** is a tool with modes `static`, `modal` and `thermal` (as each core task lands), taking a body, fixed faces, loads and a material, running in the worker with progress and cancel, and returning the peak, its location, a field handle the viewport can draw, the mesh size used and the result's stated accuracy.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and exactly one watertight body is named, with at least one fixed face and one load.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `analyse_stress`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. A progress line with a **Stop** that cancels the solve; when it finishes, the result card offers **Show on part**, which colours the body (`render-012`). Nothing in the document changes.
- **Placement** — n/a: read-only, creates no geometry.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, unless exactly one body id is given, when there is no support (the part would fly away), and when the cell cap is exceeded.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Full analysis".
- **Example** — "Open the bracket example. Type: *Fix the back face, put 222 N down on the top face, and show me the stress in PETG.* Wait for the progress line to finish, then tap **Show on part**: the inside corner turns red and the legend reads in MPa."
- **Media** — `e2e/docs/strength-checks.docs.js`, shot `docs/screenshots/strength-stress-field.png`, movie `docs/media/strength-analyse.gif`.

## Affected files

- `src/ai/tools/stress.js` and `.spec.js` (new)
- `src/ai/tools/index.js`, `src/ai/tools/limits.js` (cell and time caps)
- `docs/strength-checks.md`
- `e2e/ai-stress.e2e.js` (new)

## Proposed fix

- Over MCP in Node there is no viewport: return the numbers and offer the field through `capture_view`, as the overlap picture is.
- The analysis code is a lazily loaded chunk; check `bench/bundle-load.mjs` before and after.
- The result always includes the hand-formula cross-check when a load case from `ai-078` fits, and says when the two disagree by more than the stated tolerance.
- The pressure rule from `ai-078` applies unchanged: a full analysis does not make a pressure part approvable.
- **The field contract is `render-012`'s** (`src/core/analysis/resultField.js`): build the field with `createResultField` (voxel grid in world mm, x fastest, `NaN` for no value, optional `displacementMm`), call `registerResultField`, and put only the returned handle in the result as `field`. The arrays never go to the model. The Assistant card's **Show on part** then colours the body.

## Effort

L (multi-session / needs design discussion)

## Testing

`stress.spec.js` with the worker mocked at the boundary: each mode, refusals, the caps, cancel, the pressure rule.

- **E2E spec:** `e2e/ai-stress.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `analyse_stress` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Proposed scenario 37 is written and driven by this task, at all three viewports. Scenario 24 (edit while the Assistant works) matters most: the person edits the body mid-solve and the stale result is discarded.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. `core-085` (main thread blocked when a dense result landed): frame-time reading while a solve runs and lands. `perf-002` (bundle load time): the chunk is not in the first load.
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines, at all three viewports (worker, typed-array transfer, a WebGL result).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

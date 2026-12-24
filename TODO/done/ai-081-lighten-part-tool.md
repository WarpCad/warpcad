---
title: '`lighten_part`: the agent carves away material a load does not need'
category: ai
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-143, ai-080]
status: done
---

**As built (2026-12-23).** `src/ai/tools/lighten.js`: `lighten_part` takes one body, `fixed`, `loads`, `keep` and a `target` (a volume share or a mass), and runs `core-143`'s SIMP optimiser with the overhang filter in the analysis worker (`analysisClient.optimiseOffThread`, progress, Stop and a 5-minute cap). **The result is a mesh asset** (an `asset.mesh` and `import.mesh` pair in a project part placed at the original's transform, the way an imported STL enters a project), which is the reversible default for the owner's question, filed as OWNER.md Q291. The original is hidden, not deleted, and its colour is copied on. **Decimation:** `src/core/analysis/topopt/decimate.js` (Garland-Heckbert quadric edge collapse in the worker, each collapse within `DECIMATION_TOLERANCE_CELLS` = 0.25 of a cell, closed surfaces stay closed). **Caps** (`limits.js`): `lightenCells` 50,000, `lightenAssetBytes` 1 MiB, `lightenSolveMs` 5 minutes; a result over the asset cap is refused and writes nothing. Measured in Node: a 60 x 20 x 30 mm block, 50 lb, 40 % target: 44 s, 14,244 to 1,378 triangles, a 16,488-byte asset, 44.6 g to 17.9 g, peak 10.4 MPa, no unsupported overhang cell; in the browser with 3,000 cells and 40 iterations it takes about 19 s and the reply reads 44.6 g to 17.9 g, 2.73 MPa. **Beyond the Affected files:** (1) the tool contract gained a *long write*: `ToolContext.landWrite`, which `bridge/tabEndpoint.js` diffs around so an edit the person makes during the solve stays theirs (`docs/decisions/ai-partner.md`); (2) `core/mergeUndo.js` snapshots now carry the hidden switches, so **Undo AI turn** shows the original again on both its paths (`mergeUndo.spec.js`); (3) the activity row reads *Lightened <name>* (`transcript.js`); (4) **a `core-143` bug fixed**: on a plain 3D cantilever the optimiser's inner solve went NaN after 30 to 60 iterations with the overhang filter on, its default, because `createOverhangFilter.apply` took a denormal support sum through `sum ** (1 / q - 1)` (Infinity) times a neighbour's 0; a support sum under `SMAX_MIN_SUM` = 1e-280 (a support density of about 1e-7, which changes the result by less than 1e-7) is now treated as empty. The regression test in `filters.spec.js` fails on the old code, and the cause is in `TROUBLESHOOTING.md` (2026-12-23). `core-143` stays closed. **Tests:** `lighten.spec.js` (28), `decimate.spec.js` (8), `mergeUndo.spec.js` (6), `filters.spec.js` (25); `e2e/ai-lighten.e2e.js` (a recorded turn lightens a block, the activity row and reply are asserted, Undo AI turn; and a reload keeps the lightened body) green on chromium-laptop, firefox-phone and webkit-tablet, 6 of 6; `e2e/webmcp.e2e.js` now asserts `lighten_part` is registered over WebMCP (`ai-050`). **Not driven, and the owner should know:** a model's own choice to call it; a person's edit during a real solve in a browser (the `landWrite` diff is unit-tested only); a real MCP or WebMCP client calling it; exporting a lightened body (scenario 11); merging a project that holds one (scenario 22); subtracting from one (scenario 26); saving it to the library (`core-055`); `core-054`'s colour is covered by `lighten.spec.js` only. **Known limits:** MCP on a closed file re-runs a write if the file changes on disk during it, which repeats a long optimisation; an undo after a *file* merge (`stores/document.js` `restoreAfterMerge`) still drops hide switches, while Undo AI turn restores them; a tab-endpoint group hide changed between calls may be reverted by Undo AI turn; and a `core-143` run stopped early on a nearly uniform field can be refused as "in N pieces" on tiny problems (not a confirmed defect, so not filed). **Owed:** docs media (`e2e/docs/strength-checks.docs.js`, `strength-lightened.png`, `strength-lighten.gif`; the docs section is text only). **Seen, not caused:** `ai-capture.e2e.js:222` fails on webkit-tablet on HEAD without this change.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "Make this bracket as light as you can while it still holds 50 lb." A new, lighter body appears beside the original, printable without support, with its new stress reported.

**Done** is a tool that runs `core-143` on a body and lands the result as one new body in the AI turn, leaving the original hidden, not deleted, so **Undo AI turn** restores everything.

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

**Decided 2026-12-24 (owner, /owner), Q291:** The result should be re-expressed as editable features; filed the research task `core-152`, and the mesh asset stays until it leads to something better.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

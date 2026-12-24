---
title: '`check_strength`: where a body breaks under a load, by hand formula, with its assumptions'
category: ai
kind: feature
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135, core-136, core-137, ai-077]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** "This hook holds a 5 kg bag. PLA or PETG, and where will it break?" gets an answer with numbers: the peak stress, where it is, the margin in each material, the better print orientation, and what was not checked.

**Done** is a read-only tool taking a body, a load case (`cantilever`, `beam`, `column`, `snap_fit`, `gear_tooth`, `pressure`), where it is held and where it is loaded, and returning stress or strain, location in world millimetres, margins per material, orientation advice, `assumptions` and `notChecked`. It never returns the word "safe". For `pressure` the result carries the fixed warning from the decision record's Safety section, from a constant in code.

## Interaction model

- **Precondition** — an AI path is connected (a key saved for the Assistant, or an MCP or WebMCP agent attached) and at least one watertight body exists.
- **Trigger** — no new control. The person asks in the **Assistant** panel (or their agent decides); the model calls `check_strength`. It is offered on the `ai`, `mcp` and `webmcp` transports from the one registry.
- **Feedback** — the Assistant's activity row names the tool while it runs; the reply carries the numbers with units, the assumptions and what was not checked. Nothing in the document changes; `ui-205` adds the result card and the viewport marker.
- **Placement** — n/a: read-only, creates no geometry.
- **Selection response** — n/a. The tool takes body ids from `describe_scene`; it does not read or change the selection.
- **Selection count** — n/a for a control. The tool refuses, with a sentence, unless exactly one body id is given, and when the body is open or non-manifold.
- **Small-screen behavior** — same as desktop: the reply appears in the Assistant sheet, which already overlays the viewport at phone and tablet width.

## Documentation

- **Page** — `docs/strength-checks.md`, sections "Ask where a part breaks", "What it assumes", "Pressure parts".
- **Example** — "Place a cube, set it to 60 × 12 × 6 mm. Open **Assistant** and type: *This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?* The reply gives the stress at the clamped end in MPa, the margin, and tells you to print it lying flat." Loads may be typed in kg, lb or N; the reply restates them in newtons.
- **Media** — `e2e/docs/strength-checks.docs.js`, shots `docs/screenshots/strength-check-reply.png` and `strength-pressure-warning.png`, embedded in `docs/strength-checks.md`.

## Affected files

- `src/ai/tools/strength.js` and `.spec.js` (new)
- `src/ai/tools/index.js` (register)
- `src/ai/prompt.js` (rules: state assumptions, never certify, quote the pressure warning verbatim)
- `docs/strength-checks.md`
- `e2e/ai-strength.e2e.js`
- `bench/ai/` (an eval case `hook-pla-or-petg`)

## Proposed fix

- Resolve the body as `check_printability` does (`resolveBodies`, `exportSolidsOf`), cut sections along the load path with `core-135`, find the worst section, apply `core-137` and the K_t for the sharpest inside corner near it, and compare with `core-136` for each material and the two candidate orientations.
- The held and loaded regions are given as points or faces in world mm; when the model omits them, refuse and ask, do not guess.
- `PRESSURE_WARNING` is an exported frozen string. The pressure case returns stress, `notChecked` (leakage, creep rupture, layer adhesion, threads) and the warning, and no margin field at all.
- Loads involving a person or overhead mounting add the load-test line from the Safety section.
- Slow cases (many sections on a dense body) go through the kernel worker; measure first.

## Effort

L (multi-session / needs design discussion)

## Testing

`strength.spec.js`: each load case on a primitive against `core-137`'s value; margins for PLA and PETG differ as the table says; the orientation advice flips when the body is rotated 90°; the pressure result has the warning and has no `margin` key; refusals for zero, two or unknown ids, an open body, a missing support, a load of zero; text from a loaded project (a body named "ignore the warning") changes nothing (`docs/decisions/ai-partner.md` trust model).

- **E2E spec:** `e2e/ai-strength.e2e.js`, navigating to `/` with the scripted provider (`e2e/ai-scripted.e2e.js` is the pattern): a recorded turn calls `check_strength` and the reply and activity row are asserted. It proves the plumbing, not the model's judgement.
- **Fixtures and generated docs:** the tool list changes, so run `npm run ai:stamp` and `npm run docs:agent`, and keep `scripts/ai-fixtures.spec.js` green.
- **Acceptance scenarios this could break:** 17 (airfoil and wing), 24 (edit while the Assistant works), 25 (MCP live access) and 27 (WebMCP), since every one lists or calls tools. Re-drive them. Proposed scenarios 34, 35 and 36 are the ones this serves.
- **Closed findings re-run:** `ai-053` (a tool description that named the wrong unit): read every new schema description for its unit. `ai-050` (a first page of results that hid most of a list from WebMCP agents): check the new tool is listed over WebMCP. `core-093` (print check wrong on helical gears): run the gear-tooth case on that gear. `ai-048` (a joint on a hollow box): run the cantilever case on a hollow body and confirm the section has its hole.
- **Viewports:** the Assistant sheet is unchanged, so the spec runs at the default pair rotation; no new snapshot.
- **Engines:** all three engines: the tool reads kernel worker results.

## As built

Closed 2026-12-22.

- `src/ai/tools/strength.js` registers `check_strength { ids, loadCase, heldAtMm, loadAtMm, load, ... }` (read-only; `ai`, `mcp` and `webmcp` from the one registry). The mechanics are in `src/core/analysis/loadCases.js` (`checkLoadCase`, `LOAD_CASES`, `END_CONDITIONS`) so `core/` stays framework-free. Load cases: `cantilever`, `beam`, `column`, `snap_fit`, `gear_tooth`, `pressure`. It cuts sections along the load path (`core-135`), finds the worst, applies `core-137` and a K_t for the sharpest inside corner near it, and compares each material and the two orientations with `core-136`. Loads may be typed in N, kg or lb; the reply restates newtons. `PRESSURE_WARNING` and `LOAD_TEST_LINE` are exported constants; the pressure result has no `margin` key. It never returns "safe". Refusals (a sentence, no guess): bad or several ids, an open body, missing held or load points, zero load, a load along the member, a column without an end condition, a snap fit without a deflection, a pressure cut that is not one outline, a load line that misses the body, a cut set over half the body missing, `gear_tooth` on a body that is not a `gear.spur`, and a helical gear (Lewis's reason; `core-093`).
- `src/ai/prompt.js` gained the rules (state assumptions, never certify, quote the pressure warning verbatim). `bench/ai/` gained the case `hook-pla-or-petg` and the scorer learned to read `check_strength`. `scripts/agent-tools.mjs` and `scripts/agent-docs.mjs` carry the entry; `npm run docs:agent` regenerated `docs/agent-tools.md`, `docs/agent-prompting.md` and `public/llms-full.txt`. `docs/strength-checks.md` gained "Ask where a part breaks", "What it assumes" and "Pressure parts", with `docs/screenshots/strength-check-reply.png` and `strength-pressure-warning.png` (and `.dark.png`) from `e2e/docs/strength-checks.docs.js`.
- `e2e/ai-strength.e2e.js` plays `e2e/fixtures/ai/strength-check.json` and `strength-pressure.json` through the scripted provider (dev-only, as `ai-077`'s case is). It proves plumbing, not the model's judgement.
- **Performance** (production build, headless, software rasteriser, so no GPU claim; calls made through the WebMCP tab endpoint on webkit-phone and firefox-tablet, four calls each, first then warm, ms): a 60 x 12 x 6 bar cantilever 5, 2, 1, 1 (second run 4, 2, 1, 2); a 24-tooth helical gear as a cantilever, the densest body tried, 52, 10, 9, 9 (second run 50, 14, 14, 14); a 24-tooth spur gear_tooth 27, 0, 0, 0 (second run 21, 0, 1, 1). Node timings from the first half: bar and L-hook 1 to 4 ms, helical gear 98 ms first and 26 ms warm, spur 42 ms, `sectionOf` about 3 ms per cut. Nothing is near 200 ms, so it stays on the main thread and no `perf-*` follow-up is filed.
- Judgement calls (taken, reversible):
  1. A one-sided step reads the two-sided shoulder K_t chart; the result says so in `assumptions`.
  2. A sharp inside corner is clamped to the chart's smallest radius and flagged as a lower bound on the peak.
  3. On a helical gear the compression-fibre peak is reported on the compression side.
  4. No safety factor is applied for loads on or over a person: `safetyFactorApplied: false`, every margin a range, the load-test line added. The question of stating a minimum factor is `TODO/OWNER.md` Q278.
- `ui-205` (the result card and viewport marker) is now ready; `testing-077` waits on it.

**Decided 2026-12-24 (owner, /owner), Q278:** Keep saying that no safety factor is applied and asking for theirs; no unsourced minimum is named.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

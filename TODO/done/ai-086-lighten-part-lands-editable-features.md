---
title: '`lighten_part` and the Analyse panel land sketched pockets instead of a mesh'
category: ai
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-24 (core-152's go)
depends: [core-153, core-155, ui-214]
status: done
---

**What shipped** (2026-12-25): both paths, as proposed, with these differences. The mesh is made first and is the
fallback, so the wait is longer than before, not shorter: about 2 to 3 minutes on a small block in Chromium (23 to 36 s
before), 5 at worst. Features landed in 6 of 10 measured test cases (`docs/decisions/3d-print-analysis.md`, "Lighten
lands pockets"). **Edit** on a sketch step in History now opens the sketch editor, since a sketch a Subtract has used
could not be opened before. The live-MCP bridge now gives `lighten_part` 330 s (every call had 60 s); the Mac app's
host still has 60 s. Filed `perf-013` (faster solve), `ui-216` (use the mesh without waiting) and `core-167`
(the verdict changes with the size of the load).

## Goal

**In user terms:** after "make this bracket lighter", the part is still the part you drew, with a Subtract in its history cut by
a sketch called *Pockets*. Open the sketch to move a rib, thicken a web or resize a hole.

**Done** is both paths (the Assistant's `lighten_part` and **Analyse → Lighten**) landing those features when the fit passes its
checks, reporting the fitted part's **own** mass and stress, and landing today's mesh, with the reason, when it does not.

**Decided 2026-12-25 (owner, OWNER.md Q307):** go ahead for every print direction. Each part is stress-checked on the finer lattice, and lands as today's mesh, with the reason, when the pockets do not pass. `core-154` met its gate on the seven agreed rows, but fragilely:
a fresh block is 31 to 63 % over the mesh (`docs/decisions/3d-print-analysis.md`, "Straight cuts that hold when the part prints as it sits").

**From `core-154`:** pass the body in cells of about 0.83 mm. The stress check of each part, with the mesh as the fallback, is mandatory and must use
the finer lattice: one held-out layout reads 63 % over the mesh at 0.625 mm and about eight times over on the 1 mm lattice, where it hinges.

**From `core-155`** (`src/core/analysis/topopt/pockets.js`):

- `src/core/analysis/analysisJob.js` needs a job that calls `fitPockets`, with `geometry` packed to cross from the worker; `cut`
  is plain JSON and crosses as it is.
- Pass whole kept sides or `KeptPlane`s as `keptFaces`, never load patches: each plane is measured whole.
- Append `pocketRecords(document, operand, cut)` as one transaction.
- A refusal has a `code` and a `reason` sentence. A cancel is not heard inside one boolean.

## Interaction model

- **Precondition** — as today: exactly one closed body; held, loaded and kept faces, a target.
- **Trigger** — no new control: `lighten_part` through the Assistant or an agent, and **Lighten** in the Inspector's Analyse
  section.
- **Feedback** — the result says which kind it is, first: "Editable: 4 pockets in one sketch", or "A mesh, not editable:" and the
  reason in one sentence. The panel shows it above the masses, before **Apply**. The see-through preview is the fitted part.
- **Placement** — in place, as an operation on an existing body. The Subtract consumes the original, as any Subtract does, so
  nothing is hidden (Q304's default). A mesh fallback still lands beside a hidden original.
- **Selection response** — after **Apply** the lightened body is selected; the Inspector shows its Subtract, and the gizmo
  attaches as to any body.
- **Selection count** — exactly 1, as today.
- **Small-screen behavior** — same sheet as today; the new line wraps under the title. The sketch opens in the sketch editor,
  which already works at phone width.

## Documentation

- **Page** — `docs/strength-checks.md`, "Lighten a part": replace "What it is" (it says the result is a mesh).
- **Example** — "Lighten the block to 40 %. In **History**, open the sketch *Pockets*. Drag a corner of the largest outline 2 mm
  and press **Done**: the rib beside it moves. Run **Analyse → Stress analysis** again, because the figure you had was for the
  shape before the edit."
- **Media** — `e2e/docs/strength-checks.docs.js`: retake `docs/screenshots/lighten-panel.png`; add
  `docs/screenshots/lighten-pockets-sketch.png` (the sketch open in the editor), embedded in the same section.

## Affected files

- `src/ai/tools/lighten.js`, `src/stores/analysisPanel.js`, `src/stores/document.js` (the landing), their specs
- `src/components/viewport/AnalysisPanel.vue`
- `e2e/ai-lighten.e2e.js`, `e2e/analysis-panel.e2e.js`, `e2e/fixtures/ai/lighten-part.json`
- `docs/strength-checks.md`, `e2e/docs/strength-checks.docs.js`

## Proposed fix

- **Choose the axis.** Try each axis `core-154` accepts and keep the one whose fitted part has the lowest peak. None accepted
  means the mesh, saying "this shape is not a straight extrusion between its loaded and held faces".
- **Check the fitted part itself, never the mesh.** Evaluate the records in a scratch document, cut that body afresh with
  `voxelize` at about 60,000 cells (a coarser lattice passed a part the finer one failed), put the same supports and loads on it, and run
  `solveStatic`. Mass, stress, margin and movement in the answer all come from that solve. The accuracy sentence says so.
- **The gate.** Solve the mesh on the same lattice at the same mass. Accept the features when their peak, 5 mm clear of the
  held and loaded faces, is at most 10 % above the mesh's (Q305). The peak at a clamp grows as the cells shrink, so it is
  reported and never gated on. Say when the fitted part moves more than the mesh would.
- **When it fails** (no axis, a refusal from `core-155`, or the gate), land the mesh as today and give the reason. If the mesh
  fails too, refuse as today and write nothing.
- One batch, one origin, so **Undo AI turn** and **Undo** each take it back whole. The pockets' records carry the intent.
- Keep to `LIMITS.lightenSolveMs`. The slab took 7 to 37 s beside 35 to 49 s for the mesh in Node, before the two stress
  solves of about 60,000 cells; measure the total in a browser first.

## Effort

L

## Testing

- **Unit** (`lighten.spec.js`): the block lands a sketch, a turn and a Subtract; the reported peak is the fitted body's (change
  the fit and the figure changes); the gate at 10 % each way; each fallback reason; Stop between the two optimisations; a stale
  body; the record limit.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: lighten the block, read "Editable", **Apply**, open the sketch,
  drag a point, **Done**, the volume changes, **Undo** twice restores the original. `e2e/ai-lighten.e2e.js`: the recorded turn
  lands features and **Undo AI turn** takes them back. A case that falls back shows its reason.
- **Viewports and engines:** all three viewports with a snapshot of the panel's result line; all three engines (worker, kernel,
  persistence).
- **Closed findings re-run:** `ai-081` (its block), `ui-210` (Apply, one Undo).
- **Acceptance scenarios this could break:** 9 (sketch), 10 (save and reload), 11 (export), 12 (edit a step in the history),
  14 (delete and bring back), 22 (merge), 24 (edit while the Assistant works), 25 and 27 (agents).
- Tool text changes, so run `npm run ai:stamp` and `npm run docs:agent`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

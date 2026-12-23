---
title: 'A small frame solver: beams joined at nodes, loads in, forces and deflections out'
category: core
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-135, core-136]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** a stool, a two-bar shelf bracket or a truss is several beams sharing load, which a single-beam formula cannot split. This solves the stick model.

**Done** is a framework-free 3D direct-stiffness solver for beam elements (six degrees of freedom a node) with supports and point loads, returning node displacements, member end forces, reactions and each member's buckling margin.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-079`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-079`.

## Affected files

- `src/core/analysis/frame/solve.js`, `element.js`, each with a `.spec.js` (new)

## Proposed fix

- Euler-Bernoulli beam elements, dense Cholesky or LDLᵀ (a frame has tens of unknowns; no sparse code needed).
- Inputs are plain data: nodes in mm, members with section properties from `core-135` and a material from `core-136`, supports, loads in N.
- Detect a mechanism (singular stiffness) and say which node is unrestrained instead of returning garbage.
- No library: `awatif-fem` was rejected in the decision record (frames only, no licence field on npm, pulls in `mathjs`).

## Effort

M (a few hours)

## Testing

`solve.spec.js` at 0.1 % against textbook cases: a cantilever (tip deflection F·L³/3EI), a simply supported beam, a propped cantilever, a two-bar truss, a portal frame under side load, a 3D tripod.

- Degenerate: zero-length member, coincident nodes, no supports, a mechanism, a member with zero area, collinear members with a free rotation.

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-079`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** none.
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

## As built (2026-12-22)

- **Files.** `src/core/analysis/frame/element.js` (member axes, section properties from a shape or as given, the 12 × 12 local stiffness and its rotation to global axes) and `src/core/analysis/frame/solve.js` (`solveFrame`: validation, assembly, a dense LDLᵀ factorisation, then displacements, member end forces, reactions and buckling margins). Each has a `.spec.js` beside it. The Affected-files line above ("each with a `.spec.js`") means the specs, not a file named `.spec.js`.
- **Input.** Plain data: nodes in mm, members (beam or pin-ended truss bar) with a section inline or named, a material inline or named (`modulusMPa` plus `shearModulusMPa` or `poissonRatio`), supports (`fixed`, `pinned` or a list of degrees of freedom), point loads in N and N·mm, and an optional `plane` (`xy`, `xz`, `yz`) that holds the out-of-plane freedoms.
- **Refusals, each with its reason.** No members, no supports, a zero-length member, two nodes at one point, a node no member reaches, a zero area, a beam with no second moment, a bad orientation vector, and a mechanism, which names the node and the direction it is free to move or turn in.
- **Validation.** Every Testing case matches its closed form at 0.1 %: cantilever tip deflection, simply supported beam, propped cantilever, two-bar truss, 3D tripod. The portal frame under side load matches at about 1e-6 (a large area is used so axial stretch is negligible, as the closed form assumes); stated in the spec and fixture. Corpus cases in `src/core/analysis/__fixtures__/validation/frame.json` agree at about 1e-11.
- **Judgement calls, all listed in the result's `assumptions`:** the buckling margin uses K = 1 about the weaker axis; truss-only nodes have their rotations held; a planar model holds out-of-plane nodes; a vertical member's local axes use global X as the reference; a rectangle's torsion constant is Roark's approximation (within 0.2 % of the series); a mechanism is a pivot below 1e-11 of its diagonal.
- **Not touched.** No existing module changes behaviour; `scripts/import-cycles.spec.js` passes. `ai-079` is ready.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: 'A small frame solver: beams joined at nodes, loads in, forces and deflections out'
category: core
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-135, core-136]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

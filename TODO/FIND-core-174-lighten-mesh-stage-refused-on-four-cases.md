---
title: "Lighten's mesh stage refuses four of the bracket test cases, so there is nothing to compare"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found by core-156)
depends: [core-156]
status: open
---

## Problem

While measuring cuts along two axes (`docs/decisions/3d-print-analysis.md`, "Cuts along two axes"), the mesh stage itself
refused four cases, before any search for pockets: `post` printed on -X, `offset` on -Y, `sideload` on -Y and `gallows`
on -Z (the bed is the face it prints on). The bodies are described in that section. A person with one of these gets no
lightening at all. The reason each one is refused was not looked into.

## Affected files

- `src/core/analysis/topopt/`, `src/ai/tools/lighten.js`, their specs

## Proposed fix

Rebuild the four cases, record each refusal's code and sentence, and say which are right (nothing can be printed that
way at this mass) and which are faults. Fix the faults; make sure the others say what the person can change.

## Effort

M

## Testing

- **Unit:** one spec per fault found.
- **E2E spec:** none new unless a message changes; then `e2e/analysis-panel.e2e.js`.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

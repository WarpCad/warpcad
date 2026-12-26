---
title: "A lightened mesh whose margin is below 1 lands with no warning line, judged by the coarse solve"
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found by core-175)
depends: [core-175]
status: open
---

## Problem

Since `core-175` a landed Lighten mesh shows its margin from about 60,000 cells. That margin can be below 1 (the part
would break at this load) and the panel shows it like any other: no warning line. The mesh stage also accepts its own
result on the optimiser's coarse cells, so nothing earlier catches it. Measured in Node on the `slab-edge` case: 0.46 on
fine cells, 1.01 on coarse (`docs/decisions/3d-print-analysis.md`, "The landed mesh's stress").

## Affected files

- `src/ai/tools/lighten.js`, `src/ai/analysisCard.js`, `src/components/` (the Lighten panel), their specs

## Proposed fix

When the margin shown is below 1, say so in a line of its own in the panel, the summary and `lighten_part`'s answer: at
this load the part would break; keep more of the volume or keep the part as it is. Leave **Apply** as it is.

## Documentation

`docs/strength-checks.md`: "Read the margin before you apply".

## Effort

S

## Testing

- **Unit:** `lighten.spec.js`: a margin below 1 carries the line, one above does not.
- **E2E spec:** `e2e/analysis-panel.e2e.js`'s Lighten tests on three engines, three viewports.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

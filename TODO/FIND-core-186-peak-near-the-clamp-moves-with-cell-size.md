---
title: "A lightened mesh’s peak beside the held face moves by up to 30 % with the cell size"
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found by core-175)
depends: [core-175]
status: open
---

## Problem

The peak `core-175` shows still depends on the cell size among the sizes allowed: long-x 16.6 to 21.8 MPa, long-z 12.1 to
14.6, block-x 12.3 to 15.1. On long-x, long-y, long-z and slab-edge it is about 0.3 mm from the held face, so it is partly
the clamp's own. A person reads one number and a margin from it.

## Affected files

- `src/ai/tools/lighten.js`, `src/ai/analysisCard.js`, their specs

## Proposed fix

The search already works out the peak 5 mm clear of the held and loaded faces (what pockets are judged on). Show it
beside the whole-part peak for a mesh, with one sentence saying which is which.

## Documentation

`docs/strength-checks.md`: "Lighten a part", "What to trust".

## Effort

S

## Testing

- **Unit:** `lighten.spec.js`.
- **E2E spec:** `e2e/analysis-panel.e2e.js`'s Lighten tests on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

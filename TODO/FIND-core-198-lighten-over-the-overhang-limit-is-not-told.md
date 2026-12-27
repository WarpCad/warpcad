---
title: "Lighten can land a shape over its own overhang limit when more is kept than can be printed, and the panel is not told"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-174)
depends: [core-174]
status: open
---

## Problem

When the target is larger than the share of the body that can be printed that way up, Lighten can land a shape that
leans past its overhang limit. The count reaches only the tool result (`unsupportedCells`); the panel says nothing.

Measured by `core-174` (Node): `post` -x at 90 % kept lands with 13 violations, `offset` -y at 90 % with 27, and a small
test body does it from 70 %, which the panel's slider (20 to 80 %) allows.

## Affected files

- `src/core/analysis/topopt/simp.js`, `src/ai/tools/lighten.js`, `src/ai/analysisCard.js`, the Lighten panel, their specs

## Proposed fix

Compare the target with `printableCells`: say so, or cap the target at it, and show any remaining violations in the
panel. Once the shape cannot break the limit, a bed that joins nothing can be refused at once, before the mesh run, not
after it (`core-174` runs the check after, because run first it would refuse 6 of 600 random parts that land today).

## Testing

- **Unit:** a body and target that cannot be printed in full: the answer says so and no violation is left uncounted.
- **E2E spec:** `e2e/analysis-panel.e2e.js` when a message changes.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

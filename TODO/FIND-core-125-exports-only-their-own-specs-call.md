---
title: Remove functions that only their own specs call
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: open
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

These have no caller in the app, so their specs pass on a path users never run:

- `recordForDrop` (`src/core/library.js:642`); placement uses `recordsForDrop`
- `librarySections` (`src/core/library.js:384`)
- `calculateFormula` (`src/core/formula.js:1054`)
- `hiddenBodyIds` (`src/core/visibility.js:169`)
- `promptBodiesWithRoles` (`src/core/prompt.js:826`)
- `createMesh` (`src/render/mesh.js:758`)
- `VIEWPORT_COLORS` (`src/render/scene.js:75`)
- `traceRegion` (`src/sketch/trace.js:561`)

Not used even by a spec: `MAGNET_MAX_REACH_MM` (`joint.magnet.js:74`), `boundsOfPart` (`rpi-recipe-kit.js:622`),
`tiltEdgeOf` (`src/core/tilt.js:158`), `isIdentityMatrix` (`src/io/meshMatrix.js:113`), `ndcIsInside`
(`src/render/pick.js:92`), `WEBMCP_ORIGIN` (`src/ai/webmcp/toolShape.js:31`). `FIT_CLASSES` is defined twice, in
`tables/fit-clearances.js:37` and `tables/bolt-specs.js:153`.

## Affected files

- the modules above and their specs

## Proposed fix

Delete them. Where a spec covers behaviour that matters, point it at the function the app calls. Keep one `FIT_CLASSES`,
or a comment saying why there are two. Keep the `set…Dependencies`, `set…WorkerFactory` and `reset…` test hooks. Search
again before each deletion.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

Typecheck and the full unit run. No e2e.

**Acceptance scenarios:** none. **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

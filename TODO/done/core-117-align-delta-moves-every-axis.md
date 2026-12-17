---
title: group.align's deltaMm moves the body along every axis, not only the named ones
category: core
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, found 2026-12-07 building the PiCam Touch project over MCP
depends: []
status: done
---

**Decided 2026-12-17:** run first in the Findings queue, ahead of every other ready finding. The owner chose this in `/whats-next`. No reason beyond the recommendation was given.

**Shipped 2026-12-17:** `calcCenterWith` (`src/core/kernel/group.js`) now adds a scalar delta on the named axes only; a per-axis vector is added as given. Both `group.align` paths (a group and a bare solid) go through it, so the registry needed no change. No V1 fixture or recipe relied on the all-axes behaviour, so it is not kept reachable. No fixture has a non-zero align delta, so no migration; that is parked as `TODO/OWNER.md` Q210. Docs: `docs/snap-align.md` Offset bullet.

## Problem

`group.align` with `axes: "y"` and `deltaMm: 13.5` moved the body 13.5 mm along X as well as Y
(seen on the PiCam Touch project: step `align-ivabc7-119`, params `{ axes: "y", deltaMm: 13.5 }`,
body landed 13.5 mm off in X). The op's own description, in the MCP schema and the Inspector, says
`deltaMm` is the "offset from centred" along the given axes.

Cause: `calcCenterWith` in `src/core/kernel/group.js` (about line 515) centres only the named axes
(`axisApply`), then adds a scalar `delta` to **all three** components:
`offset.map((value, index) => value + delta)`. Its JSDoc says so ("Scalar added to every axis"), a
faithful port of `jscad-utils`. So the kernel does what it was ported to do; the op contract does not
match it.

Effects seen: an align on one axis with a delta silently shifts the other two. A later snap on those
axes hides it, which is why it went unnoticed; a later align on another axis does not, and two aligns
with deltas cannot be combined without one polluting the other. The project had to work around it
(compensating deltas, symmetric case, rebuilding bodies with align before snap).

## Proposed fix

In the op (`group.align` in `src/core/kernel/registry.js`) or in `calcCenterWith`, apply a scalar
delta only on the axes named. Keep the V1-faithful behaviour reachable only if something needs it
(check `src/core/kernel/group.spec.js`'s V1 fixtures first). Saved projects that relied on the
old behaviour with a non-zero delta and a single axis would move: decide whether a document migration
or a version flag is needed (grep fixtures and docs for align steps with `deltaMm`).

## Testing

- Unit: `group.spec.js`: align on `y` with delta 5 moves only Y; on `xy` moves X and Y; on `xyz` all.
- E2E: an Inspector align with an offset on one axis leaves the other coordinates unchanged.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

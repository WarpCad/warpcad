---
title: The quick tilt check is 35-40 ms at p95 with every body shown, over its 30 ms target
category: perf
kind: finding
priority: low
model: opus
milestone: deferred 2026-12-14 (needs work inside @jscad/modeling's boolean; OWNER.md Q207)
depends: [perf-009]
status: deferred
---

## Problem

`perf-009` brought the exact tilt check well inside its target but not the quick check, which the slider asks while it is
dragged. On the owner's project with all eight fixed bodies shown it is 28–30 ms at the median and 35–40 ms at p95 in
Chromium with the real worker (target under 30 ms). With only the Pi shown it is 3–6 ms (p95 7–14 ms). The sweep that
draws the tick marks costs what the quick check costs: 27–30 s with every body shown.

Measured in Node, about 80% of a quick check is the boolean intersections with parts that really are hit, each against a
586–1,410-polygon piece of the moving body; the top self-time function is JSCAD's `poly3.measureBoundingSphere` inside
the BSP split. See [`bench/results/2026-12-13-perf-009.md`](../bench/results/2026-12-13-perf-009.md), which also lists
the cheaper levers that were tried and did not help.

## Proposed fix

Not to be picked up by `/run-todos`: wait for the owner's answer to Q207. The sound options both work inside or around
`@jscad/modeling`'s boolean: reuse the moving piece's BSP tree between angles, or replace the quick check's boolean with a
non-BSP overlap test. Answering between sweep samples from the sweep's intervals is not an option, since it can miss a hit
on a feature thinner than the 0.2 mm step.

## Affected files

- `src/core/kernel/tilt.js`

## Effort

M to L

## Testing

- **Perf** — `bench/tilt-latency.mjs` before and after; the hits unchanged in `src/core/tilt.spec.js`, including the
  no-tunnelling test.
- **Acceptance** — none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

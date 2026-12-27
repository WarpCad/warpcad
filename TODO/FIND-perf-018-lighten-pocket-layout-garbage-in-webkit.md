---
title: "Lighten's pocket layout can leave hundreds of MB uncollected in WebKit"
category: perf
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found by perf-016)
depends: [perf-016]
status: open
---

## Problem

After `perf-016` the large swing in the docs' bracket is gone, but one other was seen. On the docs' 60 x 20 x 30 mm
block, printed on its front, one session of four on the build before `perf-016` peaked at 1,018 MB of physical
footprint in Playwright's WebKit; the other seven sessions, old and new, peaked at 327 to 376. It climbed during the
pocket layout ("Laying out pockets along y", 155 to 1,018 MB), which `perf-016` does not touch. On the bracket, a heap
already 3.4 GB rose to 5.3 GB during its layout. Live typed arrays in Node stay at or under 64 MB at every progress
call, so this looks like garbage too. It was seen once, so it may not repeat.

## Affected files

- `src/core/analysis/topopt/simp.js`, and what its cut-layout steps call

## Proposed fix

Measure first: enough WebKit sessions of the block to see the spike again, then the layout alone in a worker, as
`perf-016` did for the decimation. Find what allocates a step (temporary arrays, maps or closures in the loop). Change
only buffer lifetime, with results the same to the bit: the layout turns on differences near 1e-9 (`core-182`).

## Effort

M

## Testing

- **Unit:** a spec that fails on the allocation found, and one that pins the outline to the bit.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

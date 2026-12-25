---
title: A faster static solve for Lighten's two stress checks
category: perf
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-25 (found by ai-086)
depends: [ai-086]
status: done
---

**What shipped** (2026-12-25): multigrid preconditions every static solve, with Jacobi behind it, and a pocket layout
that cannot finish in time is given up early. It differs from the proposal in three ways. The sparse LDLT was measured
and rejected (227 s to set up and 1,856 MiB at 77,184 cells). The skip sits in `topopt/asPockets.js`, not
`ai/tools/lighten.js`. The optimiser's starting solve stays on Jacobi, because a 1e-7 difference there changed layouts.
A block is about two to three times faster than it was with `ai-086`, and still slower than the 23 to 36 s before it
(`docs/decisions/3d-print-analysis.md`, "A faster static solve"). Follow-ups: `perf-014` (the optimiser's inner
solves) and `ai-089` (the Mac app's 60 s limit, carried from this file's Problem). Not measured: any phone, larger
parts, full-size Firefox or WebKit for anything but the block.

## Problem

Looking for pockets (`ai-086`) adds minutes to **Lighten**. The two checks, the pocketed part and the stored mesh, each
solved at about 60,000 cells, are about 95 s of each fully checked case: the Jacobi-preconditioned solve takes 1,800 to
2,900 iterations. Loosening the residual from 1e-8 to 1e-5 saves only 12 to 18 %, so that is not the fix.

Measured in Chromium, production build, one laptop, one run each (`docs/decisions/3d-print-analysis.md`, "Lighten lands
pockets"):

| Part, print direction | Lands | Peak MPa, pockets / mesh | Wait before → now |
|---|---|---|---|
| block, as it sits | 3 pockets | 2.03 / 6.66 | 23-36 → 130-142 s (three directions) |
| block-y | 3 pockets | 1.89 / 6.30 | same range |
| block-x | 3 pockets | 1.65 / 12.31 | same range |
| long-y | 6 pockets | 6.86 / 14.26 | 19-26 → 178-192 s (three directions) |
| long-x | 6 pockets | 6.86 / 12.25 | same range |
| long-z, as it sits | mesh, 18 % over | 12.5 / 10.6 | same range |
| pull | 5 pockets | 12.78 / 19.15 | 32 → 190 s |
| slab | mesh, layout in 2 pieces | - | 128 → 149 s |
| slab-edge | mesh, out of time | - | 135 → 298 s |
| bracket | mesh, layout in 2 pieces | - | 45 → 49 s |

Features land in 6 of these 10 test cases, which are not a sample of real use. Memory 540 to 600 MB; limit 300 s.

**Also:** the Mac app's MCP host still gives every call 60 s (`warpcad-native`, `src-tauri/src/mcp/gate.rs`,
`CALL_TIMEOUT_MS`), so a `lighten_part` through it is answered "did not answer" and lands afterwards. `ai-086` gave
the tool 330 s in `mcp/bridge.js` only (`LONG_CALL_TIMEOUT_MS`).

## Affected files

- `src/core/analysis/topopt/asPockets.js`, `src/core/analysis/` solvers, their specs
- `src/ai/tools/lighten.js` (the early skip), `docs/strength-checks.md` ("How long it takes")

## Proposed fix

- Compare a better preconditioner with the sparse LDLT that `perf-011` and `perf-012` built, at 60,000 cells: time and
  memory for each, in a browser. Take the faster one that fits.
- Skip the pocket search early when the time left cannot cover it: `slab-edge` spends 163 s for nothing.
- Measure the table above again, and add full-size times on Firefox and WebKit.

## Effort

M

## Testing

- **Unit:** the new solve matches the old one on the existing solver cases, within their tolerances; the early skip lands
  the mesh with the time reason.
- **E2E spec:** `e2e/analysis-panel.e2e.js` (the ai-086 block) and `e2e/ai-lighten.e2e.js`, all three engines (worker).
- **Acceptance scenarios this could break:** none that do not run a solve; re-drive the Lighten part of `ai-086`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

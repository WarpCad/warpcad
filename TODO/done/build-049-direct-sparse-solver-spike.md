---
title: 'Spike: is a WASM direct sparse solver worth its size and licence?'
category: build
kind: feature
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [docs-051, core-139]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** nothing visible. If `core-139`'s iterative solver is too slow or stalls on thin parts, a direct solver compiled to WASM is the known cure. This measures whether it is needed and what it costs, and adopts nothing.

**Done** is a note in the decision record: solve time and memory against `core-139` on the validation cases, WASM size gzipped, the licence read from source, and a recommendation.

## Interaction model

Does not apply: a `build` spike with no UI surface.

## Documentation

Does not apply: no UI surface.

## Affected files

- `bench/analysis-direct-solver.mjs` (new, not shipped)
- `docs/decisions/3d-print-analysis.md` (a dated "Direct solver" section)

## Proposed fix

Candidates: Eigen's sparse Cholesky (reported MPL-2.0, on the allow-list) built with Emscripten; others only if their licence passes `docs-051`. The WASM must load in a worker under the production CSP and in Node. **This is a licence check and a measurement.** Adding the dependency is a separate task and the owner's decision.

## Effort

M (a few hours)

## Testing

No shipped code. The bench script runs in Node and prints its table.

- **Acceptance scenarios this could break:** none.
- **Closed findings re-run:** none.
- **Engines:** if adoption follows, all three, because WASM is on `CLAUDE.md`'s cross-engine list.

## As built (2026-12-23)

- **Files.** `bench/analysis-direct-solver.mjs` (new, not shipped, no dependency, no allow-list change) and a dated "Direct solver" section in `docs/decisions/3d-print-analysis.md`. Nothing under `src/`.
- **Measured.** `core-139`'s `solvePcg` against a JavaScript simplicial up-looking LDLᵀ (nested-dissection ordering) on the ten frame cases, `cube-16`, `cube-24`, `cube-32`, `beam-99x17x17`, `laplace-47`, `plate-100x100x1` and `strip-400x4x2`: solve time, iterations, fill, memory counted from typed arrays, residuals, agreement between the two answers. PCG is 14 to about 165 times faster and 6.5 to 38 times leaner on solid bodies. On thin parts LDLᵀ is about 10 times (plate) and about 550 times (strip: PCG hit its 20,000-iteration cap at 25 to 43 s, LDLᵀ took 69 ms) faster. LDLᵀ residuals on the thin cases are 1.0e-8 and 4.3e-7, no better than PCG's tolerance.
- **Licence.** Eigen 5.0.1 is MPL-2.0, on the allow-list; no Exhibit B notice; `SimplicialCholesky` adapted from Davis's LDL under a Google licence, distributed under MPL-2.0. The npm `eigen` 0.2.2 licence claim is unverified, and it stays rejected.
- **Not measured.** The WASM size and speed: no Emscripten and no Docker daemon on the machine. The npm `eigen` 0.2.2 figure (240,003 bytes gzipped) is a different component and an order-of-magnitude reference only. The machine was shared (load 14 to 19), so only ratios carry; the phone, and any preconditioner other than Jacobi, were not tried. Filed as OWNER.md M49, which asks whether the WASM route is still wanted.
- **Recommendation.** No direct solver for solid bodies; thin parts are where PCG stalls and a JavaScript LDLᵀ already fixes them; a WASM build's case rests on unmeasured speed.
- **Review note.** The Opus half reported memory as 8 to 38 times less; the table gives 6.5 (cube-16) to 38, and the record uses the table's figures.
- **No UI.** No acceptance scenario applies.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

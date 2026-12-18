---
title: 'Spike: is a WASM direct sparse solver worth its size and licence?'
category: build
kind: feature
priority: low
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [docs-047, core-121]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

## Goal

**In user terms:** nothing visible. If `core-121`'s iterative solver is too slow or stalls on thin parts, a direct solver compiled to WASM is the known cure. This measures whether it is needed and what it costs, and adopts nothing.

**Done** is a note in the decision record: solve time and memory against `core-121` on the validation cases, WASM size gzipped, the licence read from source, and a recommendation.

## Interaction model

Does not apply: a `build` spike with no UI surface.

## Documentation

Does not apply: no UI surface.

## Affected files

- `bench/analysis-direct-solver.mjs` (new, not shipped)
- `docs/decisions/3d-print-analysis.md` (a dated "Direct solver" section)

## Proposed fix

Candidates: Eigen's sparse Cholesky (reported MPL-2.0, on the allow-list) built with Emscripten; others only if their licence passes `docs-047`. The WASM must load in a worker under the production CSP and in Node. **This is a licence check and a measurement.** Adding the dependency is a separate task and the owner's decision.

## Effort

M (a few hours)

## Testing

No shipped code. The bench script runs in Node and prints its table.

- **Acceptance scenarios this could break:** none.
- **Closed findings re-run:** none.
- **Engines:** if adoption follows, all three, because WASM is on `CLAUDE.md`'s cross-engine list.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

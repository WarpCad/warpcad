---
title: Measure a body's mass properties and the section properties of a cut through it
category: core
kind: feature
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: []
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** before the Assistant can say where a hook breaks, it needs the numbers an engineer reads off a drawing: how much material there is, where its centre is, and how stiff a cross-section is against bending.

**Done** is a framework-free module that, for any watertight body, returns volume, centroid and inertia tensor, and for a plane through it returns the cut's area, centroid, second moments of area (I_xx, I_yy, I_xy), principal axes and the extreme-fibre distances. A 20 × 40 mm bar cut square reports I = 106,667 mm⁴ about its strong axis.

## Interaction model

Does not apply: a pure `core` change with no UI surface. Nothing a person can see or press is added; the first user-visible use is `ai-078`.

## Documentation

Does not apply: no UI surface. The page a person reads is written by `ai-078`.

## Affected files

- `src/core/analysis/massProperties.js` and `.spec.js` (new)
- `src/core/analysis/sectionProperties.js` and `.spec.js` (new)
- `src/core/kernel/measure.js` (read only, unchanged. `analyseGeometry` has no memo, so `massProperties.js` keeps its own `WeakMap` memo; its volume uses the same divergence integral, and a spec cross-checks it against `analyseGeometry`)

## Proposed fix

- Mass properties by the divergence theorem over the triangles the export would write (`exportSolidsOf`, `makeWatertight`), so a group and a hidden part behave as they do in `check_printability`.
- Section properties by slicing the mesh with a plane into closed loops (holes wound the other way), then Green's theorem per loop. Return loops in the plane's 2D frame and name the frame (`sectionToWorld`).
- Units: millimetres in, mm², mm⁴ out, stated in every JSDoc. Density is not applied here; mass is `core-136`'s job.
- Run through the kernel worker interface if a slice of a dense body exceeds the frame budget; measure first (`.claude/prompts/perf-benchmark.md`).

## Effort

M (a few hours)

## Testing

`massProperties.spec.js`, `sectionProperties.spec.js`, with `toBeCloseTo` at a stated relative tolerance of 1e-6 for polyhedra and 1 % for tessellated curves at the default resolution:

- Box, cylinder, sphere and hollow tube against closed forms; an L-section against a hand calculation; a body translated and rotated gives the same principal values.
- Degenerate: a plane that misses the body (empty section, not an error), a plane touching a face or an edge, a plane through a vertex, a section of two separate islands, a section with a hole, a zero-thickness sliver, a non-manifold or open body (refuse with a sentence, as `check_printability` reports open edges).

- **E2E spec:** none; this task adds no surface. The app-level spec is `e2e/ai-strength.e2e.js`, owned by `ai-078`.
- **Acceptance scenarios this could break:** none. No existing module changes behaviour; say so again after checking the import graph (`scripts/import-cycles.spec.js`).
- **Closed findings re-run:** `core-093` (the print check read a helical gear's tooth tips as thin walls): run the new section code on the same 24-tooth helical gear and confirm no spurious zero-area loops. `testing-004` (a measure spec that timed out under full-suite load): keep each case under the heavy-spec budget (`scripts/heavySpecTimeouts.spec.js`).
- **Engines:** unit tests run in Node only. Nothing here touches WebGL, WASM, canvas or persistence.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

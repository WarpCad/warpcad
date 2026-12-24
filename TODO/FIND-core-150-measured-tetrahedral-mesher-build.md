---
title: 'Measured tetrahedral-mesher build: a GMP-free fTetWild to WASM, timed on the spike''s inputs'
category: core
kind: feature
priority: low
model: opus
milestone: none — parked 2026-12-23 (owner-gated), split from `core-148`
depends: [core-148, core-149]
status: open
---

**Parked: waits on the owner (`TODO/OWNER.md`).** Not in the runner's queue, so `lane.mjs next` never picks it. It
runs after the owner approves downloading and running the Emscripten SDK and the mesher source (asked 2026-12-24: not
yet). The licence and CSP questions are answered at the end of this file: **fTetWild without GMP is the only mesher to
build.** `core-148` closed in its narrow form on 2026-12-23 because auto mode blocked
the build; this is the half it could not do. The research, the figures and the recommendation are in
`docs/decisions/3d-print-analysis.md`, "Tetrahedral meshing spike, 2026-12-23, narrow". Re-read it first.

## Goal

**In user terms:** nothing visible. Voxels overstate stress at curved surfaces; a tetrahedral mesh that follows the
surface would not. This task measures whether a mesher built to WASM is small, fast and robust enough to be worth
adopting. **Done** is a new dated section in the decision record with the measured figures below for each mesher
built, and a go or no-go recommendation. **Nothing is adopted** without the owner's answer to the licence questions,
and adoption is a further task.

## Interaction model

Does not apply: no UI surface.

## Documentation

Does not apply: no UI surface.

## Affected files

- `bench/analysis-tet-mesh.mjs` (extend: run the built meshers on its inputs)
- `docs/decisions/3d-print-analysis.md`
- A scratch folder outside the repository for the toolchain and sources (never committed)

## Proposed fix

1. **Owner approval first**: the Emscripten SDK (or Docker) and the GMP-free fTetWild source are
   downloaded into a scratch folder and built there; nothing is installed system-wide or added to the repository.
2. Build a **GMP-free fTetWild**, single-threaded (GitHub Pages cannot send the cross-origin-isolation headers threads
   need). TetGen and Gmsh are not built (owner, 2026-12-24).
3. On the bench's welded OFF inputs (bracket, wing-knife-edge, helical-gear, thin-wall-cup, two-islands,
   boolean-sliver-scoop, near-flush-0.001, near-flush-0.0101), measure per mesher: gzipped WASM size, cold-start
   time, mesh time, tetrahedron count, failure rate, peak memory, in the analysis worker on all three engines
   against the **production build** (`E2E_PREVIEW=1`), not the dev server, whose `'unsafe-eval'` hides the CSP.
4. Settle the CSP: `'wasm-unsafe-eval'` in `script-src` for the web and native policies, or proof on all three
   engines that the same-origin module worker loads WASM without it.
5. Latest-only queue and cancellation, as the analysis worker's solver already has.
6. Add a ten-node tetrahedron element to `core-141`'s assembly and pass the plate-with-a-hole within 5 % of
   K_t = 3.
7. Fix or state the `core-149` skin wedge first, so the near-flush input is the body the user drew.

## Effort

L (multi-session)

## Testing

No shipped code until adoption. Unit tests run in Node only; the WASM load and CSP checks run on all three engines
against the production build. Closed findings to re-run: `core-111` (near-flush cut fed to the mesher) and
`core-149` once fixed. **Acceptance scenarios this could break:** none.

**Decided 2026-12-24 (owner, /owner), Q275:** Keep TetGen off the list, and do not build it even to measure it; this task covers fTetWild only.

**Decided 2026-12-24 (owner, /owner), Q276:** Keep Gmsh off the list; it is looked at again only if fTetWild fails.

**Decided 2026-12-24 (owner, /owner), Q288:** Measure the GMP-free fTetWild build only.

**Decided 2026-12-24 (owner, /owner), Q289:** Decide on `'wasm-unsafe-eval'` at adoption; the policies stay as they are, and this task checks the worker route on all three engines first.

**Decided 2026-12-24 (owner, /owner), Q290:** Do not download the toolchain or mesher sources yet; this task stays parked until a curved-surface stress error matters.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

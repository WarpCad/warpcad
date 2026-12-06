---
title: Compute where two bodies overlap, part by part, off the main thread
category: core
kind: feature
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-05
depends: []
status: done
---

> **Shipped 2026-12-06.** The pairing and per-part engine is `src/core/kernel/overlap.js` (not `src/core/overlap.js`, which would have made an import cycle with the worker job); `src/core/overlap.js` holds the document-facing `overlapsOf` and a cancellable channel (`OverlapCancelledError`). The worker job kind is `overlaps` in `evaluationJob.js`. The report is `{ pairs, overlaps }`, and `ids` also accepts `{ id, pieces }` so `check_clearance` can compare two parts of one body. Clearance zones (`clearance-*`) count as space, not material: a hit is listed in `overlaps` but the pair is `overlapping` only when material meets material. Empty, flat and zero-volume parts are skipped (JSCAD treats an open sheet as a half-space). `FLUSH_TOLERANCE_MM` and `OVERLAP_EPSILON_MM3` live in `kernel/measure.js`, and `core-111` was told to share them. A 0.005 mm interpenetration now reports *touching* from `check_clearance`; `overlapVolumeMm3` stays the exact union volume. `mcp/tsconfig.json` now includes `src/shims.d.ts` because `check_clearance` reaches `export.js` through the worker transport. Two stale chromium inspector baselines from `ui-174` were refreshed.

## Goal

One framework-free function answers "where do these bodies hit each other, and which parts hit?"
It returns the overlap solids themselves (so the viewport can draw them), and each one's volume,
bounding box and the parts involved. The owner's case: the `picam-touch` Pi case overlaps the Pi 5's
`ethernet` part. Today `check_clearance` (`src/ai/tools/clearance.js`) returns one overlap volume for
the two whole bodies, and only to an agent. The user is not told which part is hit or where, and the
viewport cannot show it.

The Pi recipes also carry hidden clearance parts, such as `clearance-ethernet`
(`raspberrypi.bplus.js`, around line 394): the space a plug needs. With hidden parts included, the
same check answers "does the case block the plug?", which is the question a case designer actually
has.

**This is the primitive, not the whole answer to the owner's case.** The owner's follow-up
(2026-12-05): the case "extends below the board", so it has to be rotated in, "and the mount for the
screw on the case hits the Ethernet jack". Seated, the two may not overlap at all. The hit happens
on the way in, while the case is tilted about one edge. `core-114` (the Tilt test's engine) asks
this function the same question at each tilt angle, so it must take a temporary pose for a body
(item 5 below).

Done when `overlapsOf(document, ids, options)` runs in the kernel worker through `src/core/kernel/`.
It returns, for every pair among two or more bodies, the non-empty overlaps, broken down by part when
a body is a group: `{ a: { id, name, part? }, b: { id, name, part? }, volumeMm3, boundsMm, geometry }`.
When a pair does not overlap, it reports the closest gap. `check_clearance` reads the same function,
so the agent and the person get the same answer.

## Interaction model

None: a pure `core` change with no UI surface. `ui-176` adds the control and `ai-056` the agent's use.

## Documentation

None in this task (no user-visible surface). `ui-176` documents the control.

## Affected files

- `src/core/overlap.js` (new): pairing, per-part breakdown, result shape
- `src/core/kernel/measure.js` (reuse `overlapVolume` and `minimumDistance`; add an intersection that
  returns geometry, not only its volume, if none exists)
- `src/core/kernel/` worker RPC (a cancellable `overlaps` request)
- `src/ai/tools/clearance.js` (read `overlapsOf`; add `parts` and `boundsMm` to its result)

## Proposed fix

1. **Pairs.** Overlaps are computed for each unordered pair among the given bodies (2 bodies: 1 pair;
   5 bodies: 10 pairs). Cap the input at 8 bodies (28 pairs), refuse more with a clear message, and
   prune with an axis-aligned bounding-box test before any boolean.
2. **Per part.** A group operand is broken into its parts (by default the parts that draw on screen;
   with `includeHidden: true`, its hidden parts too, labelled as clearance zones when the name starts
   with `clearance-`). Each part is bounding-box pruned against the other side before intersecting.
   A plain solid is one "part" with no name.
3. **Noise.** Treat an overlap below `OVERLAP_EPSILON_MM3` (1e-6 mm³, the constant `clearance.js`
   uses) as touching, reported as `touching: true` with no geometry. Faces that are flush under the
   0.01 mm rule from `core-111` (open in the same queue) must not count as overlap. If `core-111` has
   landed, use its tolerance constant; if it has not, use the same 0.01 mm and add a note to
   `core-111` so the two share one constant.
4. **Worker.** The request runs in the kernel worker, carries a request id, and is cancelled when a
   newer one supersedes it (the same rule rebuilds follow). Result geometry comes back as
   transferable typed arrays, and the main thread keeps it in plain, non-reactive variables.
5. **Poses.** `options.poses` maps a body id to a 4×4 transform applied before intersecting,
   **without touching the document**. This is how `core-114`'s tilt check asks "do they hit
   with the case turned 12° about this edge?" The function always intersects in the fixed body's
   frame, so a pose on one side moves only that side. A pose must be a rigid transform (rotation
   and translation only); a scale or shear is refused.
6. **check_clearance.** Its existing fields stay (agents rely on them). It gains
   `overlaps: [{ aPart?, bPart?, volumeMm3, boundsMm }]` and passes `includeHidden` through.

## Effort

L

## Testing

- **Unit** — `src/core/overlap.spec.js`, plain Node, with explicit tolerances (`toBeCloseTo`, 1e-6 mm³
  for volumes, 1e-6 mm for bounds):
  - two 10 mm cubes offset 5 mm on X: one overlap of 500 mm³, bounds 5 × 10 × 10;
  - cubes flush on a face, cubes 0.005 mm apart, and cubes interpenetrating by 0.005 mm: all
    touching, not overlapping (the 0.01 mm rule);
  - separated cubes: no overlap, gap reported;
  - a Pi 5 group and a box built over its ethernet jack: one overlap naming `ethernet`, and with
    `includeHidden` a second naming `clearance-ethernet`;
  - three bodies: three pairs, pruned pairs never call the kernel (spy);
  - degenerate inputs: an empty body, a zero-volume body, the same id twice (refused), and 9 bodies
    (refused);
  - a superseded request rejects as cancelled and does not resolve late;
  - `poses`: the offset cubes, with the second posed back by 5 mm, no longer overlap, and the
    document's geometry is unchanged afterwards (deep-equal before and after); a 90° pose about an
    edge matches the same rotation applied with `transform.rotate`; a scaling matrix is refused.
- **`clearance.spec.js`** — the old fields are unchanged, and the new `overlaps` field matches
  `overlapsOf`.
- **Engines** — runs in the worker only: Chromium for the unit specs; `ui-176`'s E2E covers all three
  engines.
- **Acceptance** — 3 (Snap-placement of a kit assembly) and 33 (Calculate a size from two parts),
  because both read kit parts by name; neither should change.
- **Closed findings re-run** — `ai-041`'s gap 4 reproduction (measuring between parts of one group),
  because this changes how `check_clearance` reads parts.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

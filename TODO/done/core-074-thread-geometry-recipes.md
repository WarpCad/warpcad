---
title: Real helical threads — an external/internal thread generator any threaded part can use
category: core
kind: feature
priority: medium
model: opus
milestone: deferred 2026-11-07 (all screw, thread and gear work), was M5
depends: []
status: done
---

> **Retirement note (2026-11-28):** shipped, with these differences from the file below. Run by id, which un-parked it.
>
> **Construction.** Not a sweep along a helix. Each thread is its cross-section twisted once per lead, `gear.worm`'s
> method (`core-047` measured a swept profile unioned onto a core as open). The end chamfer is clamped into the slices and
> a nut's bore is the hole in its slices, so no 3D boolean is used. `src/core/kernel/thread.js` builds the walls itself so
> a nut's bore uses the cutter's diagonals, and refuses a thread that is not closed (`ThreadManifoldError`). One native op,
> `profile.thread`, with three composites: `thread.rod`, `thread.hole`, `thread.nut`. None has `ui`, so neither the
> Library nor the Assistant offers them.
>
> **Pitches.** The fastener tables hold no pitch, so `tables/thread-pitches.js` is new, keyed by the same size names and
> checked against Wikipedia, not against ISO 261/262 or ASME B1.1.
>
> **Choices the file did not make** (`TODO/OWNER.md` Q150): `clearanceMm` defaults to 0.15 mm, measured normal to the
> flank; the square and buttress forms are this project's own proportions; `chamferMm` defaults to 0;
> `segmentsPerTurn` defaults to 48 and ignores the document resolution. `thread.hole`'s `hole` part is a drill part
> (core-064's rule).
>
> **The fit proof** asserts rod minus hole under 0.1 % of the rod, a control with the rod shifted half a pitch that must
> interfere, and rod ∩ hole equal to the rod at zero clearance. The file's wording asked for two things that contradict
> each other.
>
> **Cost** (Node, 48 per turn): M6 × 10 rod 46,172 triangles, 16 ms; M20 × 40 nut 104,584 triangles, 38 ms.
>
> **The limit.** Each thread is closed on its own, but a block minus a thread stays open after the export repair in 21 of
> 80 swept settings (3-94 edges), and the app exports it without a warning. Filed as `core-091`, which `ui-080` waits on.

## Goal

Today a screw or bolt is a placeholder: a cylinder with a `tap` clearance solid and a
cutout size (`hardware.bolt`, `hardware.screw`, `hardware.nut`). That is right most of the
time. Sometimes the thread itself has to print — a jar lid, a threaded standoff, a knob on a
rod, a leadscrew. "Done": a thread generator in `src/core/` produces a true helical thread
solid, **external** (a threaded rod / stud / boss) and **internal** (a tapped hole cutter, or
a nut), which any recipe can use, not only bolts and screws.

## Design

- **Primitives** (new kernel recipes under `src/core/kernel/recipes/`):
  `thread.rod` (external thread on a cylinder of a given length), `thread.hole` (an
  *internal*-thread cutter, meant to be subtracted from a body), and `thread.nut` (a
  threaded hex/round collar). A **mating pair** (`thread.rod` + `thread.hole`) shares one
  parameter record so the clearance is applied in one place.
- **Parameters**: `majorDiameterMm`, `pitchMm`, `lengthMm`, `starts` (1 default; multi-start
  for fast-travel lids), `hand` (`right` | `left`), `profile` (`iso` 60°, `acme` 29°,
  `square`, `buttress`), `clearanceMm` (the print tolerance between mating parts, applied to
  the internal side only), `chamferMm` (lead-in at the ends), and `segmentsPerTurn` (the
  tessellation budget, with a documented default).
- **Standard sizes**: metric coarse/fine and the imperial UNC/UNF pitches come from the same
  table the fastener Library uses (`core-065`'s data), so `M5` pitch is not retyped. Custom
  pitch stays editable.
- **Construction**: sweep the 2D thread profile along a helix — in JSCAD V3 that is
  `extrudeFromSlices` with a per-slice rotate/translate (or a union of rotated `extrudeLinear`
  twist segments); pick whichever the kernel doc (`docs/decisions/geometry-kernel.md`) shows
  to be manifold at the ends. The kernel stays in the worker; nothing here touches the main
  thread. A thread that fails the manifold check returns a structured error, not a bad mesh.
- **Cost**: thread geometry is many triangles. State the facet count at the default
  `segmentsPerTurn` for M6×10 and M20×40, and keep an eval budget (name it in Testing).
- Out of scope: tapered pipe threads (NPT/BSP), thread rolling relief on bolts, cosmetic
  threads (the placeholder cylinders stay as they are), and retrofitting `hardware.bolt` to
  grow a real thread (a separate task once this lands).

## Interaction model

n/a — core only; the Library rows, Inspector fields and drag-to-place are `ui-080`.

## Documentation

n/a — no user-visible control in this task; `ui-080` owns `docs/threads.md`.

## Affected files

- `src/core/thread/profile.js` + spec (profile polygons, pitch/start/hand maths)
- `src/core/thread/helix.js` + spec (the sweep, framework-free)
- `src/core/kernel/recipes/thread.rod.js`, `thread.hole.js`, `thread.nut.js` + specs
- `src/core/kernel/registry.js` (register with `operandCount: 0` for the creations; the
  internal cutter is a tool part for subtract, as `hardware.bolt`'s `tap` is)
- `src/core/library.js` (rows are added by `ui-080`, not here)

## Effort

L.

## Testing

- **Numerics** (explicit tolerance, `toBeCloseTo`): axial advance per turn equals
  `pitch × starts`; a right-hand thread's helix handedness is the opposite of a left-hand
  one; major/minor diameters match the profile's depth; bounding box length equals
  `lengthMm`.
- **Fit proof**: boolean-intersect volume of a `thread.rod` with a `thread.hole` of the same
  record at `clearanceMm: 0` is ≈ the thread overlap, and with the default clearance it is ≈ 0.
- **Degenerate cases**: pitch larger than the length, a length shorter than one turn, zero
  `clearance`, `starts` of 1 and 3, a minor diameter that would go non-positive (rejected with
  a message), `segmentsPerTurn` too low to be manifold.
- Manifold check on every profile × hand × internal/external combination.
- **Eval-time benchmark** (`.claude/prompts/perf-benchmark.md`): M6×10 under 150 ms and M20×40
  under 1 s on the reference machine, worker-side; the main thread unblocked while it runs.
- Engines: Chromium only for the unit/kernel specs (pure JS, no WebGL); the e2e coverage is in
  `ui-080`.
- **Acceptance scenarios**: 2 (union/subtract result) and 10 (save and reload) could be touched
  by a new record kind — re-drive them with a thread rod subtracted from a block.
- **Closed finding re-run**: `core-064` (a subtract's tool part survives) against a
  `thread.hole` tool part.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

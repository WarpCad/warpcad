---
title: Tilt a body about one of its edges, check it fast at any angle, and find where it hits
category: core
kind: feature
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-05
depends: [core-113]
status: open
---

## Goal

The engine under the Tilt test (`ui-177`). The owner's case (2026-12-05, the `picam-touch` project):
"you have to rotate it in (the case extends below the board) and the mount for the screw on the case
hits the Ethernet jack." Seated, the case may not overlap the Pi at all. The hit happens while the
case is tilted about one edge on the way in. The owner asked for something simple (2026-12-05: "I'd
like something easier to use"), so this is one tilt about one edge, not a multi-step path.

Done when framework-free code in the kernel worker can:

1. **Prepare a tilt**: given a moving body, one of its straight edges (`src/core/hinge/edges.js`) and
   an angle range (default ±45°), find the other visible bodies its tilt could reach, and clip the
   moving body once to the region that could meet them, so that each angle afterwards is cheap.
2. **Check one angle**: the overlaps at angle θ, part by part, through `core-113` with a temporary
   pose. There are two speeds: **quick** (which parts are hit, for while a slider is dragged) and
   **exact** (the overlap solids and volumes, for when it is released).
3. **Sweep the range**: the angle intervals where each part is hit, with ends bisected to 0.01°, for
   the slider's tick marks.

Nothing touches the document.

## Interaction model

None: a pure `core` change. `ui-177` is the control and `ai-057` the agent's use.

## Documentation

None in this task (no user-visible surface). `ui-177` documents the Tilt test, including the
sampling limit in item 4 below in plain words.

## Affected files

- `src/core/tilt.js` (new): `prepareTilt`, `tiltPose`, `checkTiltAngle`, `sweepTilt`
- `src/core/overlap.js` (from `core-113`, called with `poses`)
- `src/core/hinge/edges.js` (read: the edge list; no change expected)
- `src/core/kernel/` worker RPC (prepare, check, sweep; each cancellable, sweep with progress)

## Proposed fix

1. **The pose.** An edge is a line through `fromMm` with unit direction `toMm − fromMm`. A positive
   angle turns anticlockwise looking from `toMm` towards `fromMm`. `tiltPose(edge, θ)` writes into a
   caller-owned 4×4 matrix (no allocation; `ui-177` calls it per slider event).
2. **The fixed side.** By default, every visible body other than the moving one. Hidden parts are
   included when `includeHidden` is set (the Pi's `clearance-ethernet` is where a plug goes). A body
   is pruned when its bounding box misses the moving body's bounding box swept over the range (the
   volume of revolution of the box about the edge, bounded by a box). If more than 8 bodies remain,
   keep the 8 nearest and report the rest as not checked.
3. **Clip once.** In `prepareTilt`, clip the moving body to the union of the fixed parts' boxes,
   swept into the moving body's frame over the range and padded by 0.5 mm. For the owner's case this
   leaves the screw mount and the wall near the jacks, not the whole case. Keep the clipped geometry
   in the worker under a preparation id that later calls name. Targets on the fixture below, in
   Chromium on the reference laptop: quick check under 30 ms, exact check under 150 ms.
4. **Quick vs exact.** Quick: per part, a bounding-box test, then a boolean intersection volume only
   if the boxes meet. It returns names and no geometry. Exact: `core-113`'s result with geometry.
5. **Sweep.** The step is chosen so no point of the clipped body moves more than 0.2 mm between
   samples (Δθ = 0.2 mm ÷ the distance from the edge to the clipped body's farthest point). A feature
   thicker than 0.2 mm cannot pass between two samples unseen. Interval ends are bisected to 0.01°.
   A touch below `OVERLAP_EPSILON_MM3`, or within `core-111`'s 0.01 mm flush rule, is not a hit.
6. **Already overlapping at 0°** is reported as its own result ("overlaps where it sits"), so a
   seated clash is never mistaken for a tilt hit.

## Effort

M

## Testing

- **Unit** — `src/core/tilt.spec.js`, plain Node, with tolerances (0.01° for angles, 1e-6 mm³ for
  volumes, 1e-9 mm for poses). The owner's case as a fixture: a Raspberry Pi 5 body and a case
  shell whose walls reach below the board, with a screw post near the ethernet jack, placed so that
  **at 0° `core-113` reports no overlap**. Tilting 25° about the case's far bottom edge sweeps the
  post through `ethernet`.
  - `tiltPose` at 0° is the identity; at 90° about a +X edge through the origin it maps +Y to +Z;
    an edge given end-to-start turns the other way; a zero-length edge is refused;
  - quick and exact checks agree on which parts are hit at 0°, at 12° (a hit, `ethernet`) and at 30°;
  - the sweep reports one `ethernet` interval whose ends match angles worked out by hand in the
    spec's comment, and with `includeHidden` a `clearance-ethernet` interval too;
  - **no tunnelling**: a 0.5 mm fin crossing a 0.5 mm wall, which a fixed 1° step would skip, is caught;
  - pruning: a body far away is never passed to the kernel (spy); 9 nearby bodies check 8 and report
    1 as not checked;
  - a seated overlap is reported as seated; a cancelled sweep rejects and stops calling the kernel;
    an unknown preparation id is refused.
- **Perf** — `.claude/prompts/perf-benchmark.md`: quick and exact check times on the fixture with and
  without the clip in item 3, recorded in this file when it closes.
- **Engines** — worker only; unit specs in Node. `ui-177`'s E2E covers all three engines.
- **Acceptance** — 3 (Snap-placement of a kit assembly) and 33 (Calculate a size from two parts):
  both read kit parts by name, and neither should change.
- **Closed findings re-run** — `core-098`'s edge reproduction (feature edges on a mesh with
  T-junctions), because the tilt edges come from the same code.
- **The owner's own project** — with the `run` skill, open `~/src/jscad/picam-touch/picam-touch.warpcad`
  locally (never copied into the repository), tilt the Pi case about the edge the owner rocks it on,
  and confirm that the sweep reports the screw mount's hit on the Pi 5's `ethernet`. Record the
  angles in this file.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Cut the live viewport with a section plane, with filled cut faces
category: render
kind: feature
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-05
depends: []
status: done
---

> **What shipped (2026-12-09):** as specified, with these differences. The plane keeps `capture_view`'s direction (normal −axis, constant = offset, so the half below the offset is kept; `flipped` negates both). A clipped mesh gets its own clipped copy of the shared material, updated in place each paint pass, so `mesh.js` and the shared palette are untouched. A see-through body is clipped but its cap is hidden. Hover has no raycast of its own, so only `picking.js` needed the filter. The test hook is `window.__e2eSection` (`set`, `plane`). **Not done here:** the 9-body orbit benchmark from `.claude/prompts/perf-benchmark.md` (the unit spec proves caps and the plane are reused across 100 offset changes, so no allocation on a drag); `ui-175` is the first real drive and carries it.

## Goal

The renderer can slice the scene with a plane, so the inside of a case and the board it holds can be
seen in cross-section: the second of the two ways the owner checks fit in JSCAD v1 ("have a cutting
plane slice the model so I can see the insides"). The case is the `picam-touch` Pi case, which hits
the Pi 5's ethernet jack.

This is view state, not document state. Nothing is written to the project, nothing enters Undo, and
export is unaffected.

The offscreen capture behind the agent's `capture_view` already does this
(`src/render/offscreenCapture.js`, around lines 266–300): a three.js `Plane` on each front material,
and a back-face twin in the theme's `section` colour, so a cut wall reads as solid. This task moves
that into a shared module and uses it in the live scene, where it has to meet the frame budget and
work with picking.

Done when a `sectionView` state object (axis `x | y | z`, `offsetMm`, `flipped`, scope
`all | selected`) clips the live scene the same way the capture does, and `capture_view` uses the
same module. Clicking on a clipped-away region must not pick the part that is no longer drawn there.
A frame with the section on must not allocate.

## Interaction model

No user-visible control in this task; `ui-175` owns the control. Precondition, trigger and feedback
are n/a here. This task exposes a framework-free API (`setSection(state | null)`) on the scene and a
test hook reporting the active plane.

## Documentation

None in this task. `ui-175` documents the control that uses it.

## Affected files

- `src/render/sectionPlane.js` (new): build or update one shared `Plane`; attach and detach it on body
  materials; build and reuse the back-face cap twins; a `isClippedAway(pointWorld)` test for picking
- `src/render/offscreenCapture.js` (use the new module instead of its own plane and twin code)
- `src/render/bodyMeshes.js` (attach and detach caps as bodies come and go; scope `selected` clips
  only selected bodies; the colour material cache must not share one material between a clipped and
  an unclipped body)
- `src/render/scene.js` (`renderer.localClippingEnabled` while a section is on)
- `src/render/picking.js` or wherever the raycast resolves (skip hits on the clipped side)

## Proposed fix

1. Extract `sectionPlane.js` from `offscreenCapture.js`. The plane normal points away from the kept
   half; `flipped` negates it. Offset is document millimetres along the axis (Z-up, so `z` is height).
2. In the live scene, keep **one** `Plane` instance and write into it on change. Cap twins are created
   when a body mesh is built with a section on, and when the section turns on. They are reused and
   only removed when the section turns off or the body goes away. A slider drag only moves the plane
   (no material rebuild, no allocation).
3. Caps: back faces in the section colour are the capture's approach and stay the first step. They
   read correctly for closed solids. Two overlapping bodies show the farther one's inside in the
   overlap, which is acceptable here because `ui-176` draws overlaps on purpose. If an imported
   non-manifold mesh shows holes, note it in the docs rather than adding stencil caps in this task.
4. Picking: raycast hits are sorted by distance; drop each hit whose point is on the clipped side of
   the plane (`plane.distanceToPoint(point) < 0`) for a clipped body, so a click on a cut-away case
   goes through to the board behind it. Hover highlight uses the same filter.
5. The x-ray selection twins and hover twins must clip too, or a selected cut-away body draws its
   whole outline through the cut.
6. Translucent materials from `ui-174` take the same plane.

## Effort

M (L if the material cache needs splitting by clip state)

## Testing

- **Unit** — `src/render/sectionPlane.spec.js` with a mocked three.js scene: the plane's normal and
  constant for each axis and `flipped`; `isClippedAway` at a point on the plane (kept, by a tolerance
  of 1e-9 mm), just past it, and with a degenerate zero offset; caps added once and reused across 100
  offset changes (no new objects); scope `selected` leaves unselected materials unclipped.
  `offscreenCapture.spec.js` (or its existing spec) still passes unchanged.
- **E2E** — no user control yet, so drive it through the test hook from `e2e/section-view.e2e.js`,
  navigating to `/`: place a cube, turn on a `z` section at half its height, and assert by pixel that
  the top half is gone and the cut face shows the section colour from above. Click where the top
  half was and assert nothing is picked. `ui-175` extends this spec with the real control.
- **Perf** — `.claude/prompts/perf-benchmark.md`: orbit with a section on in a 9-body project such as
  the `picam-touch` project (mesh counts like its 206-variable scene), and compare frame time and
  allocations to the same orbit without a section. Target: no per-frame allocation, frame time within
  10 % of the run without a section.
- **Engines** — Chromium, Firefox and WebKit: clipping planes and back-face rendering are WebGL paths.
- **Acceptance** — re-drive 1 (Two independent primitives: both still render with no section), 6
  (Group vs. sub-part selection: picking with a section on) and 7 (Touch-only viewport navigation).
- **Closed findings re-run** — `ui-041` (select an unpickable body) and `render-004` (bolt
  tap-clearance visibility), because both change what a click can reach.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

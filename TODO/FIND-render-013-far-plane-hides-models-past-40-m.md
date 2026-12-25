---
title: Nothing is drawn more than 40 m from the camera, though the camera goes to 100 m
category: render
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by step2warpcad's wcad-002)
depends: []
status: open
---

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ui: nothing is drawn more than 40 m from the camera, though the camera goes to 100 m"):

> Found by step2warpcad's `wcad-002`, WarpCad 1.36.0, Chromium at 1440 x 900. `createSceneGraph` (`src/render/scene.js`) makes the camera with a far plane of 40000, and `MAX_DISTANCE_MM` (`src/render/camera.js`) is 100000.
> Repro 1: open a project with one 5000 mm cube and scroll out: it is there at a `data-camera-distance` of 34788 and gone at 46959. Repro 2: open one with a 20000 mm cube: the view frames it from 56576 mm and shows
> only the tip of its nearest corner. A 14000 mm cube loses its far corners. Fix idea: set the far plane from the camera's distance and the model's size, as `src/render/offscreenCapture.js` already does.

## Affected files

- `src/render/scene.js` (`createSceneGraph`, `applyCamera`) and `scene.spec.js`
- `src/render/camera.js` (`MAX_DISTANCE_MM`), read, probably not changed
- `src/render/offscreenCapture.js` is the pattern: near is `distance / 1000`, far is `distance * 20 + 2000`

## Proposed fix

Set the far plane from the camera's distance and the model's size whenever the camera changes. Distance alone may not be
enough: the camera can be close to one end of a long model.

Watch for:

- **Depth precision.** Near is fixed at 1 mm. A far plane of 100 m or more over a near plane of 1 mm makes surfaces that are
  close together flicker, so near probably has to move with distance too. It must stay small enough that zooming in close
  (`MIN_DISTANCE_MM` is 5) does not cut into the part. Not measured.
- **The frame budget.** This runs on the camera path: no allocation, and update the projection matrix only when near or far
  changes.
- **Everything else that uses this camera:** picking, the gizmo, the section plane, the grid. The grid has its own extent,
  and whether it should reach further is not part of this task.

A model framed from more than 100 m away hits `MAX_DISTANCE_MM` and is still cut off by the view. That limit is separate.

## Interaction model

Does not apply: no control changes. Zooming and Home work as they do now, and the model stays drawn.

## Documentation

None needed, unless a size limit remains that a person would meet; then say it in `docs/viewport-navigation.md`.

## Effort

S to M, depending on the near plane.

## Testing

- **Unit:** `scene.spec.js`: at distances of 5, 1000, 46959 and 100000 mm, the far corners of a 14000 and a 20000 mm cube are
  inside near and far; near stays in front of a surface at the closest zoom.
- **E2E spec:** a new `e2e/large-model.e2e.js`, navigating to `/`: a 5000 mm cube is still drawn (pixels, not only the store) at a
  `data-camera-distance` past 46959, and a 20000 mm cube is drawn whole when it opens.
- **Viewports and engines:** laptop and phone (the framing distance depends on the aspect); all three engines (depth
  buffers differ).
- **By eye:** a small part close up, and two faces 0.1 mm apart at normal zoom, for flicker.
- **Acceptance scenarios this could break:** 1, 7.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

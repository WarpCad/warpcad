# `TODO/ui-178`: frame cost of Show collisions

**Machine**: Apple M4 Pro, 24 GB, macOS 27.2. Headless browsers on the real GPU (Chromium 156 with ANGLE
Metal; WebKit 27.2; Firefox 157), 1440x900, 60 Hz frame clock.

**Build**: the production build of the working tree with `ui-178`, with `VITE_E2E_HOOKS=1` (so the script
can reach the stores). The check is switched on and off in the same build.

**Command**: `node bench/show-collisions-frame.mjs --url http://localhost:4173 --engine <engine>`; five
runs of 5 s per cell, frames pooled.

**Fixture**: nine bodies, a Pi 5 and eight primitives round it (`RECORDS` in the script). The gizmo drag
sweeps an 8 mm cube along X through them; the placement drag sweeps a new cube from the Library over them.

Frame time in ms (p50 / p95 / p99 / worst), then main-thread task time per frame (Chromium only):

| engine | drag | off | on | main thread off | main thread on | long tasks |
|---|---|---|---|---|---|---|
| Chromium | gizmo | 16.7 / 18.2 / 18.7 / 19.3 | 16.7 / 17.9 / 18.6 / 19.0 | 2.2 | 2.1 | 0 |
| Chromium | placement | 16.6 / 18.3 / 18.7 / 19.2 | 16.7 / 17.5 / 18.4 / 19.0 | 1.5 | 1.2 | 0 |
| WebKit | gizmo | 17.0 / 18.0 / 19.0 / 19.0 | 17.0 / 18.0 / 19.0 / 20.0 | n/a | n/a | 0 |
| WebKit | placement | 17.0 / 18.0 / 19.0 / 20.0 | 17.0 / 18.0 / 19.0 / 19.0 | n/a | n/a | 0 |
| Firefox | gizmo | 17.0 / 18.0 / 19.0 / 27.0 | 17.0 / 18.0 / 20.0 / 26.0 | n/a | n/a | 0 |
| Firefox | placement | 17.0 / 18.0 / 19.0 / 25.0 | 17.0 / 18.0 / 19.0 / 31.0 | n/a | n/a | 0 |

The WebKit and Firefox rows were measured before the last change to the store (one check out at a time),
which only lowers the number of requests.

**Reading it.** With the check on, the frame distribution and main-thread time are the same as with it off,
within run-to-run spread: the box test and the pose message cost too little to see, and the geometry work
is in the kernel worker. The check was answering in every "on" cell (the tinted parts changed 130 to 220
times).

## A real project (Chromium)

The same script with `--file` on a scratch copy of a project of 466 records (a Pi 5, its touchscreen and
camera, and the cases and hinge cut round them; nine bodies on screen). The project is not in the
repository.

| dragged body | drag | off | on | main thread off | main thread on | long tasks |
|---|---|---|---|---|---|---|
| the camera module (4 parts) | gizmo | 16.7 / 19.8 / 20.5 / 21.3 | 16.7 / 19.5 / 20.2 / 20.8 | 3.0 | 3.0 | 0 |
| the camera module (4 parts) | placement | 16.7 / 18.3 / 18.8 / 21.2 | 16.7 / 18.0 / 18.6 / 18.9 | 1.7 | 1.3 | 0 |
| the Pi case (a boolean result), 3 runs | gizmo | 16.7 / 17.8 / 18.4 / 19.0 | 16.7 / 18.4 / 18.7 / 19.1 | 2.6 | 2.0 | 0 |
| the Pi case, 3 runs | placement | 16.7 / 18.0 / 18.6 / 19.2 | 16.7 / 18.1 / 18.6 / 19.2 | 1.7 | 1.4 | 0 |

The tinted parts changed 21 times while dragging the camera module and 140 times while dragging the case, so
a slow pair only makes the tint trail the pointer; it costs no frame.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# `bench/` — reproducible performance measurements

Written for `TODO/perf-001` and meant to be re-run, not read once. Everything here
follows `.claude/prompts/perf-benchmark.md`: fixtures are generated from parameters
recorded in code (there are no binary fixture files to go stale), every run reports a
distribution rather than a mean, and results live in `bench/results/<ISO-date>-<id>.md`
with the machine, engine and build mode at the top.

## What is here

| file | what it measures | how to run |
|---|---|---|
| `fixtures/export-scenes.js` | the scenes themselves, built through the real `evaluate()` | imported by the others |
| `export-benchmark.mjs` | the **work**: repair, STL/OBJ/glTF serialization, and the structured-clone cost of a worker boundary, in Node | `node bench/export-benchmark.mjs` |
| `export-mainthread.mjs` | the **freeze**: the worst animation-frame gap during a real export, driven through the real UI in Chromium, with CPU throttling | `node bench/export-mainthread.mjs` (needs a server — see below) |
| `fold-benchmark.mjs` | where the main thread's **kernel** time goes per mutation (drag-place, boolean, move, Undo, row edit): the fold, the store's per-body summary, what the evaluation worker takes over, and transport — plus each op's cost alone (`TODO/core-029`), and how a root edit and a cold Open scale with one lineage's length (`TODO/core-032`); with `--ai-turns`, how one AI turn of 200 / 1,000 / 5,000 records scales on the live (WebMCP, bridge) and chat paths, and its Undo AI turn (`TODO/ai-033`) | `node bench/fold-benchmark.mjs --runs 11`; `node bench/fold-benchmark.mjs --ai-turns --runs 5` |
| `evaluation-mainthread.mjs` | the **freeze** per mutation: worst animation-frame gap for a real drag-place, Undo, Union and Inspector edit, History row select/action (`TODO/core-031`), and **Open itself** with its trigger→first-feedback time (`TODO/core-032`; `--only open` for Open alone, on `chain-40` too), **production build**, scenes loaded through File ▾ → Open…, CPU throttled 1/4/6× (`TODO/core-029`) | `node bench/evaluation-mainthread.mjs --url http://localhost:4173` (needs `vite preview`) |
| `hover-sweep.mjs` | the Inspector object list's **hover highlight**: animation-frame deltas while a real mouse sweeps down and up a fully expanded Pi's 23 part rows, against a control sweep over the Library column; hover changes per sweep, change-to-frame latency, heap across repeated sweeps. **Production build**, CPU throttled 1/4/6× (`TODO/ui-049`) | `node bench/hover-sweep.mjs --url http://localhost:4173 --runs 5` (needs `vite preview`) |
| `prompts-hover.mjs` | **hover-to-painted** in the Prompts view on a project file you pass with `--file` (`TODO/ui-092`, `TODO/testing-018`): `pointerover` delivery to the frame that drew the highlight and to the next vsync, per request row and per part row, plus frame deltas against a control. Production build, CPU throttled 1/4x. The file is read, never written, so a person's own project can be used and is never committed | `node bench/prompts-hover.mjs --url http://127.0.0.1:4173 --file /path/to/project.ndjson --runs 5 --rates 1,4` (needs `vite preview`) |
| `resolution-benchmark.mjs` | the **design / export resolution** (`TODO/core-035`): a design-resolution STL export, the Normal and Print overrides (the worker's fold + repair + serialize), the main-thread `setResolution` re-fold, and a cached row re-fold, on the 24-body scene and a Ø100 sphere. Runs unchanged against an extracted older `src/` for a before/after | `node bench/resolution-benchmark.mjs --runs 10` |
| `show-collisions-frame.mjs` | **Show collisions** (`TODO/ui-178`): frame deltas and main-thread time per frame for a gizmo drag and a Library drag in a nine-body project (a Pi 5 and eight primitives), with the check on and off in turn; `--file` runs it on a project of your own, read and never written. Build with `VITE_E2E_HOOKS=1` | `node bench/show-collisions-frame.mjs --url http://localhost:4173 --engine chromium` (needs `vite preview`) |
| `tilt-latency.mjs` | the **Tilt test**'s kernel round trips (`TODO/perf-009`): prepare, quick and exact checks with nothing else running, quick checks while the sweep runs, and the sweep, through the real kernel worker in Chromium, about a body's longest bottom edges. `--fixed` adds a run against those bodies alone; `--file` runs it on a project of your own, read and never written. Build with `VITE_E2E_HOOKS=1` | `node bench/tilt-latency.mjs --url http://localhost:4173 [--file project.warpcad --moving "Pi case" --fixed Pi]` (needs `vite preview`) |
| `snap-search.mjs` | the sketch editor's **snap search** (`TODO/sketch-007`): per-search time and heap growth on a 400-point traced outline, against a no-search baseline and an allocating control. Plain Node | `node --expose-gc --max-semi-space-size=256 bench/snap-search.mjs` |
| `ai/` | the **assistant's choices** (`TODO/ai-011`): a fixed set of prompts run several times against a real model, scored on the resulting geometry (body count, size, volume, watertight, fits the bed, named parts), with pass rate, tool calls, tokens and cost. **Never in CI**: costs money | `ANTHROPIC_API_KEY=… npm run eval:ai` (see [`ai/README.md`](ai/README.md)) |
| `bundle-load.mjs` | **startup** (`TODO/perf-002`): time to a usable app (viewport's first frame + the Library's Cube enabled, then a painted frame), cold and service-worker repeat, page requests and JS bytes on the wire, and the worker's precache; **production builds** served by `vite preview` (started by the script, one port per build), laptop viewport, Chromium/Firefox/WebKit, throttled in the server (`slow4g`: 150 ms + 1.6 Mbit/s, same on every engine; `slow4g-cpu4` Chromium only). `--check` instead proves each build whole: no errors, Assistant/Help open, every chunk precached, offline reload. `--url <origin>` (`TODO/perf-005`) measures a deployed build instead (no local build or server; Chromium only; throttling through the DevTools Protocol, so the profile's 150 ms adds to the real round trip) | `node bench/bundle-load.mjs --runs 7 --build baseline=dist --build other=/path/dist` |
| `bundle-modules.mjs` | **what the initial JavaScript is made of** (`TODO/perf-002`): bytes per module/package from a source-mapped production build, initial set or every chunk. Plain Node, no dependency | `npx vite build --sourcemap --outDir /tmp/maps --emptyOutDir && node bench/bundle-modules.mjs --dist /tmp/maps` |
| `watertight-equivalence.mjs` | not a benchmark: proves an optimised repair produces **identical output**, vertex for vertex and byte for byte | `node bench/watertight-equivalence.mjs --out after.json --compare before.json` |
| `analysis-validation.mjs` | not a benchmark: the **validation corpus** (`TODO/testing-075`) as a table of each analysis result against its hand-worked reference (case, expected, actual, error, tolerance, source); exits 1 when a case is outside its tolerance. Plain Node | `node bench/analysis-validation.mjs` |
| `analysis-solve.mjs` | the **sparse solver** (`TODO/core-139`) and the **modal solver's** first frequency on a small cantilever (`TODO/core-142`) and on the docs' thin bracket (`TODO/perf-011`; `fem-modal-bracket-cg` is it without the factored stiffness, several minutes, run only when named) and thin-walled boxes, open at the top and at both ends (`TODO/perf-012`; `fem-modal-box`, `fem-modal-tube`): Jacobi-preconditioned conjugate gradient at about 100,000 unknowns on a 3D Laplacian, a hex8 voxel cube and a beam, assembled (CSR) and matrix-free: iterations, seconds, peak memory. Node only; the phone figure is an OWNER.md item | `node bench/analysis-solve.mjs [--case …] [--runs N] [--write]` |
| `analysis-direct-solver.mjs` | the **direct sparse solver spike** (`TODO/build-049`): `core-139`'s Jacobi conjugate gradient against a JavaScript simplicial LDLᵀ (nested-dissection ordering) on the frame, cube, beam, 3D Laplacian, thin plate and thin strip cases: ordering, factor and solve time, fill, memory counted from typed arrays, residuals, and the gap between the two answers. Not shipped, no dependency; it does not measure a WASM build. Node only | `node bench/analysis-direct-solver.mjs` |
| `lighten-as-features.mjs` | not a benchmark: the **editable lightened part** prototype (`TODO/done/core-152-lightened-part-as-editable-features.md`): `lighten_part`'s mesh against the same part re-expressed as sketched pockets subtracted from the original, at equal mass: feature count, mass, peak stress from `solveStatic` on one shared lattice, overhang, kept-face area. Cases `block`, `block-long`, `bracket`, and the degenerate `thin-web`, `through-kept`, `askew`, `corner`. Not shipped. Plain Node; on a busy laptop the default three cases took under 8 minutes, and a block with `--routes slab --cells 1` under 2; `--cache <dir>` keeps the optimisers' output, so a refit skips them | `node bench/lighten-as-features.mjs [--case block-long --routes slab] [--build 0,0,1] [--cells 1,0.625]` |

## Running them

```sh
# The work, all four scenes, 20 runs each (the huge scene takes a few minutes to build)
node bench/export-benchmark.mjs --runs 20

# One scene, with a JSON record to diff against later
node bench/export-benchmark.mjs --scene large-solid --runs 20 --json /tmp/after.json --label after

# The freeze. Start a server first, then point the script at it.
npm run dev                       # or: npm run build && npm run preview
node bench/export-mainthread.mjs --runs 5 --scene 24-bodies --rates 1,4,6 --formats stl,obj,glb
node bench/export-mainthread.mjs --url http://localhost:4173     # against the production build

# Output equivalence, the check that stops a faster repair from being a worse one
node bench/watertight-equivalence.mjs --out /tmp/before.json     # BEFORE changing anything
# …make the change…
node bench/watertight-equivalence.mjs --out /tmp/after.json --compare /tmp/before.json
```

## Two numbers, on purpose

`export-benchmark.mjs` measures in Node and `export-mainthread.mjs` in a browser, and
they answer different questions. The first is comparable with the "before `io-004`" and
"before `io-005`" columns recorded in `TODO/perf-001`, which were taken the same way, and
it can break a cost into its parts. The second is the only one that says what a *user*
experiences, because it measures the gap between animation frames — the thing
`CLAUDE.md`'s 16 ms frame budget is written against — while driving the real controls.

CPU throttling (CDP `Emulation.setCPUThrottlingRate`) stands in for a phone. It is
Chromium-only; whether a feature *works* on the other engines is the e2e matrix's job,
which is a different question from how fast it is.

## Load times from real visits

The hosted app sends its own load stages to Sentry as metrics (`docs/decisions/load-statistics.md`).
`load.frame` is the same moment as `bundle-load.mjs`'s **frame**, so field and lab compare there.
`load.shown` is not that bench's **usable**, which also needs the Library's Cube.

To read them, in the Sentry project:

1. Open **Explore → Metrics** and choose `load.frame`.
2. Show **p50**, **p75** and **p95**, and the **count** beside them. Change a **sum** if one is
   shown: adding up load times means nothing.
3. Group by `release` (the built commit's SHA) to compare releases, and by `visit` (`first` or
   `repeat`). `form` splits phone, tablet and laptop widths, and `browser` splits the engines
   (`chromium`, `firefox`, `webkit`; releases up to v1.29.0 send none). Sentry adds no browser name of
   its own. `load.no_frame` counts loads that never drew.

The first real loads arrived on 2026-12-04, from v1.29.0. Neither the Issues pages nor the release's
own page shows them.

- Always show the number of loads beside a percentile. Under about 50 loads, quote the median only: the
  audience is small.
- People who leave before the SDK arrives are not counted, so the slowest loads are under-counted.
- Compare first visits with first visits. Mixing in repeats hides changes.

## Caveats worth repeating

- **Headless, software-rasterised Chromium.** Every number here is CPU-bound
  serialization with no GPU work, which is why that is acceptable for *this* benchmark;
  it would not be for anything that measures rendering.
- **A throttling multiplier is not a phone.** 4× and 6× bracket the range a modern
  phone sits in relative to this laptop; they are not a measurement of any real device.
  `TODO/VERIFY.md` carries the real-hardware check.
- **Build mode is recorded per run, and the browser timings are dev-server timings.**
  `perf-benchmark.md` requires the production build for anything render-related. These
  measurements are not render measurements — they are CPU-bound serialization, most of
  it inside `@jscad/modeling` and the serializers, which dev and production share — and
  the browser benchmark has to use the dev server because it seeds documents through
  `/src/stores/…`, which the built bundle does not expose. What *was* checked against
  the production build, in both Chromium and WebKit, is that the export worker chunk is
  emitted, loads, answers, and downloads a real file with no console errors; the Node
  benchmark corroborates the magnitudes independently. A production *timing* run on a
  seeded multi-body scene is not claimed and would need a seam the bundle does not have.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

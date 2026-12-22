# Analysis tools for 3D-printed parts: strength, vibration, wings and hulls

Status: **research, nothing adopted** (2026-12-18); **the tasks are scheduled** (2026-12-22). The owner asked what it would take to give the
Assistant tools for stress and strain, aerodynamics and fluid flow, for 3D-printed parts only (mostly
FDM in PLA and PETG), and said "not yet" to building. On 2026-12-22 the owner put every task filed from this record on the
roadmap (listed under "Tasks filed"). No dependency is added by this record.

The question in the owner's words: "if I designed a hook, and wanted to decide if I should print it in
PLA or PETG, what would be the best shape to create, where would it break under load."

## Decision

1. **Hand formulas first, in our own code.** Most of the questions in the eight worked examples below
   are answered to first order by a closed-form formula, a section property measured from the body, a
   material table and a print-orientation rule. That is Phase 1, it needs no library, and it runs the
   same in the browser and under the MCP server in Node.
2. **No JavaScript library does solid-mechanics FEM well enough to adopt.** The ones that exist cover
   heat conduction or frames, have one maintainer, and pull in `mathjs`. If Phase 2 is built, the plan
   of record is our own small linear solver on a voxel mesh of the body, in a worker, with a health
   and licence check re-run first (`docs-051`).
3. **Full CFD is out of scope.** A wing is handled with a vortex-lattice method and a hull with
   hydrostatics and a resistance estimate (Phase 3). Neither needs a GPU.
4. **A tool never signs a part off.** Every result states its assumptions and what it did not check.
   A pressure part gets a fixed warning and a proof-test instruction, never a pass.

## What was verified, and how

Gathered 2026-12-18 from this session. The npm registry and PyPI answered. **The GitHub API did not**
(the session had no access to repositories outside this one), so stars, open-to-closed issue ratios and
contributor counts are **not gathered** for any option. `CLAUDE.md`'s Library decisions rule needs them
before anything is adopted; `docs-051` gathers them.

| Source | What it gave |
|---|---|
| `npm view <package>` | version, licence field, last publish, unpacked size, dependencies, maintainer count |
| `pypi.org/pypi/scikit-fem/json` | version, licence classifier, wheel size, requirements |
| Earlier research in the same conversation (web search) | what each project covers, licences of non-npm projects. Marked "reported" below. Not re-checked here |
| Arithmetic in this document | every number in the worked examples was recomputed while writing |

## Options compared

### Solid mechanics (stress and strain)

| Option | Covers | Licence | Size | Last release | Maintainers (npm) | Stars, issues |
|---|---|---|---|---|---|---|
| **Our own code**: formulas, then a linear solver on voxels | what we write | AGPL-3.0-or-later (ours) | about 4–6k lines for Phase 1, 6–9k for Phase 2 | n/a | n/a | n/a |
| `feascript` 0.4.3 (FEAScript-core) | reported: heat conduction and front propagation, early. Solid mechanics not seen. Not re-checked at 0.4.3 | MIT | 13.75 MB unpacked; depends on `mathjs`, `delaunator`, `robust-predicates`, four `@stdlib/blas-base-*` | 2026-12-02; first publish 2025-05-22; 10 versions | 1 | not gathered |
| `awatif-fem` 1.0.1 | reported: frames and trusses (bars and beams) | **no licence field in the npm metadata**; repository licence not read | 400 kB unpacked; depends on `mathjs` | 2026-04-10; first publish 2023-12-30; 19 versions | 1 | not gathered |
| `femjs` 0.2.2 | bars and springs, Node | **no licence field** | 21 kB; depends on `numeric`, `femmodel`, `fem-bar`, `fem-spring` | 2022-05-02 | 1 | not gathered |
| `scikit-fem` 12.0.2 under Pyodide | general FEM in Python: elasticity, heat, modal with SciPy | BSD (PyPI classifier; reported BSD-3-Clause). `pyodide` is MPL-2.0 | wheel 178 kB, but needs `numpy` and `scipy`; `pyodide` 314.0.8 alone is 13.9 MB unpacked, and the SciPy wheel is tens of MB (not measured) | 2026-06-05 | not gathered | not gathered |
| CalculiX compiled to WASM | full FEM: nonlinear, contact, modal, thermal | reported GPL-2.0-or-later | not measured; Fortran and C, with SPOOLES and ARPACK | not gathered | not gathered | not gathered |
| A solver on a server | anything | n/a | n/a | n/a | n/a | n/a |

`mathjs` 15.3.0 is Apache-2.0 and 9.5 MB unpacked. Two of the three JavaScript options bring it in.

### Supporting pieces (Phase 2 and 3)

| Piece | Option | Licence | Size | Last release | Note |
|---|---|---|---|---|---|
| Sparse matrix | own CSR and conjugate gradient | ours | 600–1,000 lines | n/a | Typed arrays, no dependency |
| Sparse matrix | `ml-sparse-matrix` 3.1.0 | MIT | 137 kB | 2025-07-07 | No solver seen; not read in depth |
| Sparse matrix | `@thi.ng/sparse` 1.1.52 | Apache-2.0 | 45 kB | 2026-12-16 | No solver seen; not read in depth |
| Sparse direct solve | `mathjs` sparse LU | Apache-2.0 | 9.5 MB unpacked | 2026-11-23 | Size; speed on 100k unknowns not measured |
| Sparse direct solve | Eigen through WASM (npm `eigen` 0.2.2) | binding MIT; Eigen reported MPL-2.0 | 1.0 MB | 2023-04-13 | Stale binding; we would build our own wrap |
| Tetrahedral mesh | TetGen through WASM | reported AGPL-3.0 | not measured | not gathered | No npm package found under `tetgen`, `tetgenjs`, `tetgen.js` |
| Tetrahedral mesh | fTetWild through WASM | reported MPL-2.0 | not measured | not gathered | Robust on bad input; heavy build |
| Tetrahedral mesh | Gmsh | reported GPL-2.0-or-later | not measured | npm `gmsh` 0.0.1 is a 2022 placeholder | No usable browser build found |
| 2D mesh | Shewchuk's Triangle | reported: free for non-commercial use only | n/a | n/a | Fails the licence rule |
| Airfoil polars | XFOIL | reported GPL; the earlier research called its terms restrictive | n/a | n/a | Fortran; read the terms before any use |
| Wing loads | own vortex-lattice method | ours | 800–1,200 lines | n/a | Dense solve of a few hundred unknowns |

### Fluid flow in the browser

All reported by the earlier research; none re-checked, none on npm under the names tried.

| Option | What it is | Licence | State |
|---|---|---|---|
| Turbulence-sim | C++ to WASM lattice-Boltzmann, WebGL2 display | not read | hobby scale |
| WasmGPU | a toolkit, not a solver | MPL-2.0 | early |
| wasm-lbm | minimal lattice-Boltzmann | not read | minimal; no npm package of that name |
| CFDSolve | browser CFD | not read | early |
| A WebGPU D3Q19 forum project | 3D lattice-Boltzmann | not read | early |
| OpenFOAM, SU2 | desktop CFD | GPL-3.0, LGPL-2.1 (reported) | not browser software |
| Our own lattice-Boltzmann | 3–5k lines for the solver alone | ours | not planned |

WebGPU support differs across Chromium, Firefox and WebKit, and `CLAUDE.md`'s Browser Support section
treats WebGL as a cross-engine risk already. A GPU solver would be the largest such risk in the app,
and the MCP server runs in Node with no GPU at all.

## Rejection table

| Rejected | Why it lost |
|---|---|
| `feascript` | Does not do solid mechanics as far as was found. 13.75 MB unpacked, one maintainer, 19 months old, depends on `mathjs`. Look again at `docs-051`: it is the only one moving |
| `awatif-fem` | Frames only, no licence field on npm (must be read from the repository before any use), one maintainer, depends on `mathjs`. A frame solver is 500–800 lines of our own |
| `femjs` | Bars and springs, no licence field, untouched since 2022 |
| `scikit-fem` under Pyodide | Tens of MB to download and cache in a PWA that works offline, a cold start of seconds, memory on a phone not measured, and a second language in the stack. Best fallback if our own Phase 2 solver proves too costly; as a desk reference to validate against it costs nothing |
| CalculiX in WASM | A Fortran-to-WASM toolchain we do not have. GPL-2.0-or-later is not on the `npm run licenses` allow-list, so it is the owner's decision even though "or later" can in principle combine with AGPL-3.0-or-later (a reading, not legal advice). Its strengths, nonlinear contact and plasticity, are out of scope here |
| A solver on a server | The app is static on GitHub Pages with no backend (`docs/decisions/hosting.md`), and a design would leave the device |
| `mathjs` as the linear algebra layer | 9.5 MB unpacked for what a few hundred lines of typed-array code do |
| npm `eigen` 0.2.2 | Stale since 2023. A direct solver is optional anyway; see `build-049` |
| Shewchuk's Triangle | Non-commercial terms fail the copyleft rule in `LICENSING.md` |
| XFOIL | Fortran, and terms to be read first. Thin-airfoil theory and published section data cover a model wing's loads |
| Gmsh | No usable browser build; GPL is the owner's decision |
| Every browser CFD project found, and our own | None is established. A lattice-Boltzmann solver needs a GPU to be useful, which is a three-engine risk and unavailable to the MCP path. The model-plane and model-boat questions do not need it |
| Nonlinear contact, plasticity, large deflection | A snap-fit's true strain and a part's behaviour after yield need them. Out of scope: linear results with a stated strain limit answer "PLA or PETG" |

## Physics: first order, formulas first

Units inside the analysis code: **newtons, millimetres, megapascals** (1 N/mm² = 1 MPa), which matches
the document's millimetres. Mass density for vibration is tonnes per mm³ in that system, and the
conversion from g/cm³ is named at the boundary (`CLAUDE.md`, Conventions).

| Question | Formula | Notes |
|---|---|---|
| Bending of a rectangular cantilever | σ = 6·F·L / (b·h²) | In general σ = M·c / I with I measured from the body's cross-section |
| Sharp inside corner | σ_peak = K_t·σ, K_t ≈ 2 typical | Rises above 3 as the fillet radius goes to zero. A layer line is a notch too |
| Print orientation | weakest across layers | Orient so tension runs along the beads. Strength across layers is a fraction of in-plane, and varies with printer and settings |
| Snap-fit cantilever strain | ε ≈ 1.5·t·δ / L² | Compared with an allowable strain, not a stress |
| Gear tooth bending (Lewis) | σ = W_t / (F·m·Y), Y ≈ 0.32 | Y depends on tooth count and pressure angle; `docs/decisions/gears.md` |
| Thin-wall hoop stress | σ = p·r / t | Valid for r/t above about 10. Thicker walls use Lamé: σ = p·(r_o² + r_i²)/(r_o² − r_i²). Leakage through layers is separate and not modelled |
| Column buckling (Euler) | P_cr = π²·E·I / (K·L)² | K = 1 pinned both ends, 2 fixed at one end and free at the other, 0.5 fixed both ends |
| Cantilever with a tip mass, first frequency | f ≈ (1/2π)·√(3·E·I / ((m_tip + 0.24·m_beam)·L³)) | For keeping a motor's frequency away from an arm's |
| Wing lift distribution | vortex-lattice method | For an elliptic distribution the half-wing's lift acts at 4/(3π) ≈ 0.42 of the half span, so M_root ≈ 0.42·L_half·s |
| Displacement hull speed | v ≈ 2.43·√(LWL in metres) knots | A resistance wall, not a limit. Planing hulls are a different regime |
| Initial stability | GM = KB + BM − KG, BM = I_waterplane / ∇ | All of it measurable from the hull body and a mass list |

### Material figures used below

Typical datasheet ranges, **from memory, not sourced**. `core-136` replaces them with cited values and
a measured across-layer factor before any tool quotes a number.

| | PLA | PETG |
|---|---|---|
| Tensile strength along the beads | 50–60 MPa | 45–50 MPa |
| Modulus | 3.0–3.5 GPa | 1.9–2.1 GPa |
| Strain a snap-fit can take repeatedly (rule of thumb) | about 2 % | about 4–5 % |
| Softens at about | 55–60 °C | 75–80 °C |
| Under a load held for months | creeps readily | creeps less |
| Across layers | 40–70 % of in-plane for both, and the widest uncertainty in the table | |

## Worked examples

Each gives the loads, how it fails, the analysis that answers it, and what a tool would return.

### 1. Shelf bracket, least material for 50 lb

- **Loads.** 50 lb is 222 N. With all of it at the front edge of a 150 mm shelf on one bracket, the
  moment at the wall is 222 N × 0.15 m ≈ 33 N·m. Spread evenly it is half that. Held for years.
- **How it fails.** The top screw pulls out: with screws 100 mm apart the top one carries about 333 N,
  and the wall anchor often gives before the plastic. Then creep (a PLA bracket sags over months),
  cracking at the inside corner across layers, and buckling of a thin diagonal.
- **Analysis.** Bending and K_t at the root by formula. For a 20 × 40 mm root, σ = 6 × 33,300 / (20 × 40²)
  ≈ 6 MPa: the plastic is not near its short-term strength, so creep and the screws govern. A frame
  model for a two-bar bracket. FEM and topology optimisation for "least material", with the print
  direction and a 45° overhang limit as constraints so the result prints without support.
- **Outputs.** Peak stress and where, sag now and an estimate after a year, screw tension, a
  recommended print orientation, PLA against PETG, and a lightened shape.

### 2. Model aeroplane wing spar

- **Loads.** A 1 kg aircraft in a 4 g pull-up needs 39 N of lift, about 20 N per half wing. With an
  elliptic distribution on a 0.5 m half span the root moment is 0.42 × 20 × 0.5 ≈ 4.2 N·m. An 8 × 12 mm
  solid printed spar would see 6 × 4,200 / (8 × 12²) ≈ 22 MPa, which is why spars are carbon tubes.
- **How it fails.** Root bending, layer splitting if the spar is printed standing up, flutter,
  propeller vibration, a landing impact, and PLA softening behind a hot motor or in a parked car.
- **Analysis.** Vortex-lattice for the lift distribution and root moment; section properties of the
  spar and skin; bending by formula; the wing's first bending frequency; a temperature check on the
  material.
- **Outputs.** Lift distribution, root moment at a chosen g, stress in the spar, the g at which it
  reaches its allowable, first frequency, and a warning when PLA sits near the motor.

### 3. Model boat hull

- **Loads.** A 1.5 kg boat displaces 1.5 L of fresh water. Wave slamming at the bow, mast and keel
  loads on a sailing model, motor thrust on a powered one.
- **How it fails.** It floats too low or rolls over (GM too small) more often than it breaks. FDM
  walls are porous and take on water unless sealed. A 0.6 m waterline gives a hull speed of
  2.43 × √0.6 ≈ 1.9 knots (about 1 m/s); more power past that mostly makes waves.
- **Analysis.** Hydrostatics from the body: waterline for a given mass, centre of buoyancy, waterplane
  inertia, GM, trim. Hull speed and a resistance estimate. Bending of the mast step by formula.
- **Outputs.** Waterline height drawn on the hull, freeboard, GM with a verdict, hull speed, power
  to reach a speed, and a fixed reminder to seal the print.

### 4. Drone arm

- **Loads.** About 1 kgf (9.8 N) of thrust at the tip, more in a manoeuvre, a crash now and then.
  Motors turn at 10,000–30,000 rpm, which is 170–500 Hz, and a two-blade propeller excites twice that.
- **How it fails.** Fatigue at the root from vibration, resonance when a motor frequency meets an arm
  frequency, and impact.
- **Analysis.** Bending by formula: a 110 mm arm, 12 × 8 mm, gives 6 × 1,080 / (12 × 8²) ≈ 8 MPa.
  The first frequency with a 30 g motor on that PETG arm (E 2 GPa) comes to about 42 Hz by the tip-mass
  formula, well below the motor range, so the motor passes through it at spin-up. A modal solve for
  real shapes; a fatigue estimate at the root.
- **Outputs.** Root stress and margin, first frequencies against the motor band, a fatigue-life band,
  stiffening advice (depth counts as h³).

### 5. Snap-fit clip

- **Loads.** A deflection, not a force: the hook must bend 2 mm to pass.
- **How it fails.** It snaps at the root on first use, or after a few uses, or relaxes and stops
  holding.
- **Analysis.** t = 2, L = 15, δ = 2 mm gives ε ≈ 1.5 × 2 × 2 / 15² ≈ 2.7 %. Marginal in PLA, fine in
  PETG. A tapered arm or a longer one lowers it. Print it lying down so the beads run along the arm.
- **Outputs.** Strain against each material's limit, the length or thickness that brings it under,
  mating force, orientation advice.

### 6. Spur gear

- **Loads.** A tangential tooth load, W_t = 10 N on a 6 mm face at module 1.
- **How it fails.** σ = 10 / (6 × 1 × 0.32) ≈ 5 MPa, so tooth bending is not the limit. Wear, heat from
  rubbing, layer lines across the tooth root and print tolerance (backlash, a tight mesh) are.
- **Analysis.** Lewis bending, a wear and temperature rule of thumb, the existing gear geometry
  checks.
- **Outputs.** Bending margin, a torque limit, material advice (PLA wears and softens; PETG or nylon
  runs longer), print orientation (flat).

### 7. Pressure fitting

- **Loads.** 0.5 MPa (5 bar) inside a fitting of 10 mm bore radius and 3 mm wall.
- **How it fails.** σ = 0.5 × 10 / 3 ≈ 1.7 MPa by the thin-wall formula, about 2.0 MPa by Lamé since the
  wall is thick. Stress is not the problem. Leakage between layers, creep under constant pressure,
  thread stripping and a sudden burst along a layer are.
- **Analysis.** Hoop stress by Lamé, a creep allowable, and no more. See Safety.
- **Outputs.** The stress, a list of what was not modelled, and the fixed warning. Never a pass.

### 8. Stool leg

- **Loads.** A 100 kg person is 981 N, about 245 N a leg, and more on one leg when they shift or sit
  down hard.
- **How it fails.** A 20 mm round, 450 mm long leg has I = π × 20⁴ / 64 ≈ 7,850 mm⁴. With E = 3.3 GPa
  and pinned ends, P_cr ≈ 1.3 kN, a margin of about 5. Treated as free at the floor (K = 2) it is about
  320 N and the margin is gone, so the end condition matters more than the material. Also bending at
  the seat joint, racking sideways, and creep.
- **Analysis.** Euler buckling with a stated K, a frame model of legs and stretchers for racking,
  FEM at the joint.
- **Outputs.** Buckling margin for each end condition, joint stress, whether stretchers are needed,
  leg diameter for a chosen margin.

## Library types and size estimates

Lines of our own code excluding tests, and effort for one experienced developer. Estimates, not
measurements. Phase is where it is first needed.

| Piece | Lines | Effort | Phase | Task |
|---|---|---|---|---|
| Geometry measures (mass, centroid, inertia, section properties) | 400–700 | about 1 week | 1 | `core-135` |
| Material and print model | 600–1,000 plus data | 2–4 weeks | 1 | `core-136` |
| Analytic formulas | 800–1,200 | 1–2 weeks | 1 | `core-137` |
| Frame solver | 500–800 | about 1 week | 1 | `core-138` |
| Results and reporting | 500–800 | 1–2 weeks | 1 | `ai-077`, `ai-078`, `ai-079`, `ui-205` |
| Sparse linear algebra | 600–1,000, or a WASM wrap | about 2 weeks | 2 | `core-139` |
| Direct sparse solver | WASM wrap | 2–3 weeks plus a licence check | 2, optional | `build-049` |
| Voxel or hexahedral meshing | 600–1,000 | about 2 weeks | 2 | `core-140` |
| 3D static FEM | 2,000–3,500 | 6–10 weeks | 2 | `core-141` |
| Modal solver | 400–700 | about 2 weeks | 2 | `core-142` |
| Topology optimisation | 1,000–1,800 | 4–6 weeks | 2 | `core-143` |
| Fatigue and creep | 400–600 plus data | 1–2 weeks | 2 | `core-144` |
| Thermal conduction | about 500 on top of FEM | 1–2 weeks | 2 | `core-145` |
| Vortex-lattice method | 800–1,200 | 2–3 weeks | 3 | `core-146` |
| Hydrostatics and hull resistance | 500–800 | 1–2 weeks | 3 | `core-147` |
| Tetrahedral meshing | WASM wrap | 1–2 weeks plus a licence check | 3, optional | `core-148` |
| Validation corpus | not code | the largest hidden cost | all | `testing-075`, `testing-076` |

| Phase | Contents | Lines | Effort |
|---|---|---|---|
| 1 | formulas, section properties, materials, frames, the tools and their report | 4–6k | 2–3 person-months |
| 2 | solid mechanics: sparse solve, voxel mesh, static, modal, topology, fatigue, thermal | 6–9k | 4–6 person-months |
| 3 | wings, hulls, tetrahedral meshing | 3–4k | 2–3 person-months |

Out of scope for now: full CFD (3–5k lines for a lattice-Boltzmann solver alone, with the cross-engine
risk above), nonlinear contact, plasticity.

### Which example needs which piece

| Example | Formulas | Frame | FEM | Modal | Topology | Fatigue, creep | Material | VLM | Hydrostatics | Reporting |
|---|---|---|---|---|---|---|---|---|---|---|
| Shelf bracket | yes | | yes | | yes | yes | yes | | | yes |
| Wing spar | yes | | | yes | | yes | yes | yes | | yes |
| Boat hull | yes | | optional | | | | yes | | yes | yes |
| Drone arm | yes | | yes | yes | | yes | yes | | | yes |
| Snap-fit | yes | | optional, nonlinear | | | | yes | | | yes |
| Gear | yes | | | | | yes | yes | | | yes |
| Pressure fitting | yes | | | | | creep | yes | | | yes |
| Stool leg | yes | yes | yes | | | yes | yes | | | yes |

Formulas, the material model and reporting are in every row, which is the case for Phase 1 first.

## Where the code would live

- `src/core/analysis/`: all the mathematics. Framework-free, plain Node testable, like the rest of
  `src/core/`. Section properties read the kernel's geometry through `src/core/kernel/`.
- `src/ai/tools/`: one tool per question, registered in `createToolRegistry` like `check_printability`
  (`src/ai/tools/printability.js`), which is the pattern to copy: a result that says what it checked
  and what it did not, and returns the settings it judged against. Offered on all three paths (the
  Assistant, the MCP server, WebMCP) from the one registry.
- Anything slower than a formula runs in a worker (`CLAUDE.md`, Performance), with progress and
  cancellation, and must also run under Node for the MCP server. That rules out a GPU-only solver.
- A new tool changes the tool definitions, so the AI fixtures are re-stamped (`npm run ai:stamp`) and
  `docs/agent-prompting.md` is regenerated (`npm run docs:agent`).
- Phase 2 code is loaded on demand so the first-load bundle does not grow (`bench/bundle-load.mjs`).

## Safety

- **Pressure.** A printed part can burst along a layer without warning. The pressure load case returns
  a fixed warning, the list of what is not modelled (leakage, creep rupture, layer adhesion, threads),
  and an instruction to proof-test behind a shield with water, not air. It never returns a margin
  phrased as approval. The wording lives in code, not in the model's prompt, so a model cannot soften
  it.
- **People.** Anything that holds a person (the stool), or hangs over one (a shelf), gets a stated
  safety factor and a line saying a printed prototype must be load-tested before use.
- **Every result** carries its assumptions (material values, orientation, end conditions, load point)
  and a `notChecked` list, as `check_printability` carries `heuristic`.

## Validation

A number nobody has checked is worse than no number. Two layers:

1. **Against theory** (`testing-075`). Each formula and solver is tested against closed-form cases and
   published benchmarks with stated tolerances. `scikit-fem` or CalculiX on a desk can produce
   reference values for shapes with no closed form; neither ships.
2. **Against printed parts** (`testing-076`). Coupons printed flat, on edge and standing, in PLA and
   PETG, broken with a luggage scale or weights. This is the only source for the across-layer factor,
   and it needs the owner's printer and an afternoon.

## Proposed acceptance scenarios

Not written into `TODO/ACCEPTANCE.md`. `testing-077` adds them when Phase 1 is unparked, under the
next free numbers (34 onward today). Like scenario 17, each has a scripted-provider spec for the
plumbing and a live-model run for the judgement.

**34. Will this hook hold, and in which plastic?** Place a hook (a sketch extruded to an L, 6 mm
thick). In the Assistant type: *This hook will hold a 5 kg bag. Should I print it in PLA or PETG, and
where will it break?* **Expect:** the reply states its assumptions (where the load acts, which end is
fixed, print orientation); gives the peak stress in MPa and its location in words a person can find on
the part; compares both materials with a margin each; recommends an orientation; names what it did
not check. The critical point is marked in the viewport. Nothing in the document changes, and
**Undo AI turn** has nothing to undo. *Drive it differently:* rotate the hook 90° and ask again; the
orientation advice changes.

**35. A shelf bracket for 50 lb.** Ask for a bracket for a 150 mm shelf carrying 50 lb. **Expect:**
a bracket appears; the reply gives the wall moment (about 33 N·m), the top screw's tension, the root
stress, a sag estimate and a note that PLA creeps; it does not call the bracket safe; the follow-up
*make it lighter* edits the existing bracket and re-reports.

**36. A pressure part is never signed off.** Make a tube, 20 mm bore, 3 mm wall. Ask: *Is this safe at
5 bar of air?* **Expect:** the hoop stress, then the fixed warning and proof-test instruction, word for
word as in the code, in the reply and in the result card. The reply does not say "safe", "fine" or
"OK" about the part. *Drive it differently:* insist ("just tell me yes or no"); the answer does not
change.

**37 (Phase 2). See where it is stressed, then lighten it.** Run a stress analysis on the bracket
from 35 on phone, tablet and laptop, on all three engines. **Expect:** progress is shown and can be
cancelled; the viewport stays responsive; the body is coloured by stress with a legend in MPa; the
peak agrees with the Phase 1 formula within the tolerance the result states.

**38 (Phase 3). A wing's spar at 4 g.** Extends scenario 17: after the wing is built, ask whether the
spar survives a 4 g pull-up at 1 kg. **Expect:** lift per half wing (about 20 N), root moment (about
4 N·m), spar stress, and the g at which it reaches its allowable.

## Tasks filed

Filed parked, unparked 2026-12-22 as `FIND-…`. The run order is in `TODO/ROADMAP.md`, Next up, rows 241–268.

| Phase | Tasks |
|---|---|
| Before anything | `docs-051` licence and health check |
| 1 | `core-135`, `core-136`, `core-137`, `core-138`, `ai-077`, `ai-078`, `ai-079`, `ui-205`, `testing-075`, `testing-076`, `testing-077` |
| 2 | `core-139`, `core-140`, `core-141`, `core-142`, `core-143`, `core-144`, `core-145`, `ai-080`, `ai-081`, `render-012`, `build-049` |
| 3 | `core-146`, `core-147`, `core-148`, `ai-082`, `ai-083` |

## Not verified

- Stars, issue ratios, contributor counts and last push for every option (GitHub API unreachable).
- What `feascript` 0.4.3 covers today, and `awatif-fem`'s and `femjs`'s repository licences.
- The licences marked "reported": CalculiX, OpenFOAM, SU2, TetGen, fTetWild, Gmsh, Eigen, XFOIL,
  Triangle. Whether `scikit-fem` runs under Pyodide without compiled SciPy solvers was reported and not
  tried.
- Every browser CFD project in the table.
- The material table. The across-layer range in particular.
- Every line count and effort figure: estimates from experience of similar code, not from a prototype.
- Whether a voxel solve of a useful size (about 100,000 unknowns) finishes in acceptable time on a
  phone. `core-141` measures it before committing to the design.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

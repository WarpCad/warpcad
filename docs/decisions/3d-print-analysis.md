# Analysis tools for 3D-printed parts: strength, vibration, wings and hulls

Status: **research, nothing adopted** (2026-12-18); **the tasks are scheduled** (2026-12-22); **licence and health check done** (`docs-051`, 2026-12-22). **Tetrahedral meshing spike done, narrow and unmeasured** (`core-148`, 2026-12-23). The owner asked what it would take to give the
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
   heat conduction, flow or frames, have one maintainer, and pull in `mathjs`; `feascript` 0.4.3 still has no 3D
   elasticity, and `awatif-fem` is now under a paid per-seat licence. If Phase 2 is built, the plan
   of record is our own small linear solver on a voxel mesh of the body, in a worker. The health and licence
   check was re-run on 2026-12-22 (`docs-051`). It found one new candidate, `axia-fem` (MIT, Rust compiled to
   WebAssembly, 3D solids, three months old, one author), which `core-141` reads before writing our own.
3. **Full CFD is out of scope.** A wing is handled with a vortex-lattice method and a hull with
   hydrostatics and a resistance estimate (Phase 3). Neither needs a GPU.
4. **A tool never signs a part off.** Every result states its assumptions and what it did not check.
   A pressure part gets a fixed warning and a proof-test instruction, never a pass.

## What was verified, and how

First pass 2026-12-18 (npm and PyPI only; the GitHub API was unreachable). **Second pass 2026-12-22 (`docs-051`)**
with `gh api` and `npm` from the lane: every figure below carries that date unless it says otherwise. Stars, issues and
contributors are as of 2026-12-22. "Issues" counts issues only, pull requests excluded (GitHub search
`is:issue`; GitLab `issues_statistics`). "Contributors" is the hosting site's API count, which counts commit authors
and is only a rough guide to how many people maintain a project.

| Source | What it gave |
|---|---|
| `npm view`, `npm pack` | version, licence field, last publish, unpacked size, dependencies, tarball (gzip) size, and the licence file inside the tarball |
| `gh api repos/<repo>` and `search/issues` | stars, push date, licence detection, open and closed issues, contributors, latest release |
| `gitlab.com` and `gitlab.onelab.info` APIs | the same for Eigen and Gmsh, whose home is not GitHub |
| The project's own licence file, read | every licence in the tables below, unless the cell says "not read" |
| `cdn.jsdelivr.net/pyodide/v314.0.8` | the real byte sizes of the SciPy, NumPy and OpenBLAS wheels |
| Arithmetic in this document | every number in the worked examples was recomputed while writing |

**Figures that could not be got** are marked "n/a" with the reason in the row: a project with no repository
(XFOIL, Triangle), a GitHub mirror whose issue tracker is switched off (TetGen, OpenFOAM), and a project that
publishes no GitHub release (tags only). Nothing was estimated.

## Licence classes

Each licence is marked with one of three classes, judged against `LICENSING.md` and the `npm run licenses`
allow-list in `package.json` (`MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `0BSD`, `BlueOak-1.0.0`,
`MIT-0`, `CC0-1.0`, `MPL-2.0`, `CC-BY-4.0`, `OFL-1.1`). The compatibility readings are mine, not legal advice.

- **On the allow-list.** Could be a production dependency today.
- **Compatible but the owner's decision.** A GPL, LGPL or AGPL licence that can combine with the app's
  AGPL-3.0-or-later (GPL-2.0-or-later and GPL-3.0 code may be combined with AGPL-3.0 work under each licence's own
  section 13; AGPL-3.0-or-later is the same licence family). Not on the list, so adding one is the owner's call, and
  `docs-051` adds no entry. One question per library is in `TODO/OWNER.md` (see "Owner questions" below).
- **Incompatible.** Terms the copyleft rule cannot accept: a non-commercial or field-of-use restriction, a fee, or no
  licence at all.

## Options compared

### Solid mechanics (stress and strain)

Health, 2026-12-22.

| Option | Stars | Issues open / closed | Last release | Last push | Contributors | Size (unpacked; gzip) |
|---|---|---|---|---|---|---|
| **Our own code**: formulas, then a linear solver on voxels | n/a | n/a | n/a | n/a | n/a | about 4–6k lines for Phase 1, 6–9k for Phase 2 |
| `feascript` 0.4.3 ([FEAScript-core](https://github.com/FEAScript/FEAScript-core)) | 81 | 14 / 104 | 0.4.3, 2026-12-02 (first publish 2025-05-22, 10 versions) | 2026-12-22 | 7 (`CONTRIBUTORS.md` lists 6); 1 npm maintainer | 13.75 MB unpacked, 3.35 MB tarball. The `dist/feascript.esm.js` alone is 369 kB (108 kB gzip); the lite build is 147 kB (45 kB gzip) |
| `awatif-fem` 1.0.1 ([madil4/awatif](https://github.com/madil4/awatif)) | 196 | 0 / 189 | repo v4.0.0, 2026-12-01; the npm `latest` tag still points at 1.0.1, 2026-04-10 | 2026-12-19 | 5; 1 npm maintainer | 400 kB unpacked, 128 kB gzip |
| `femjs` 0.2.2 (no repository field; [cocoon-yang/femjs](https://github.com/cocoon-yang/femjs) matched by author name) | 7 | 0 / 0 | 2022-05-02 (npm) | 2020-03-20 | not gathered | 21 kB unpacked, 4.7 kB gzip |
| `scikit-fem` 12.0.2 ([kinnala/scikit-fem](https://github.com/kinnala/scikit-fem)) under Pyodide | 694 | 1 / 432 | 2026-06-05 | 2026-12-22 | 32 | wheel 178 kB. Needs NumPy (2.96 MB wheel), SciPy (14.03 MB wheel) and OpenBLAS (2.15 MB), about 19.3 MB to download with the wheel, before Pyodide itself |
| Pyodide 314.0.8 ([pyodide/pyodide](https://github.com/pyodide/pyodide)) | 14,993 | 337 / 1,532 | 2026-11-13 (npm 2026-12-02) | 2026-12-22 | 328 | 13.88 MB unpacked, 6.49 MB gzip |
| CalculiX 2.24 (GitHub mirror [Dhondtguido/CalculiX](https://github.com/Dhondtguido/CalculiX); home `dhondt.de`) | 269 (mirror) | 170 / 80 (mirror; may not be where issues are tracked) | v2.24, 2026-11-25 | 2026-12-18 | 5 (mirror) | not measured. A WASM build exists elsewhere (see below) |
| `axia-fem` 1.31.10 ([larsmei/axia-fem](https://github.com/larsmei/axia-fem)), **new** | 0 | 0 / 0 | v1.31.10, 2026-09-26 (created 2026-09-12; its latest 30 commits are all by the one author) | 2026-09-26 | 1 | CLI archives 1.4–2.1 MB; the browser WASM build was not found in the release assets, so its size is n/a |
| A solver on a server | n/a | n/a | n/a | n/a | n/a | n/a |

Licences, as read.

| Option | Licence as shipped | Class |
|---|---|---|
| `feascript` | `LICENSE` read: MIT, "Copyright (c) 2023-2026 FEAScript". Depends on `mathjs` ^11.12, `delaunator`, `robust-predicates`, `@kninnug/constrainautor` and four `@stdlib/blas-base-*` | On the allow-list |
| `awatif-fem` | The repository `LICENSE` is now **"Awatif License 4.0"**, read in full: source-available; free only for individuals, up to 3 employees, non-profits and schools, and 30-day evaluations; a paid per-engineer licence for larger for-profit organisations; no redistribution "as a structural analysis or design product or service" without permission; contributions relicensable by the author. "Awatif 3.1.0 and earlier remain under the MIT License." The npm 1.0.1 tarball has **no licence file and no licence field** | **Incompatible.** The 4.0 terms are a field-of-use and per-seat licence, and the npm release carries no licence at all, so no right to use it is granted |
| `femjs` | No licence field, no licence file in the tarball, no licence on the matched repository | **Incompatible** (no licence is all rights reserved) |
| `scikit-fem` | `LICENSE` read: BSD three-clause ("Copyright 2018-26 scikit-fem developers"); GitHub detects BSD-3-Clause. NumPy and SciPy were not read here | On the allow-list. It is a desk reference, and nothing is adopted |
| Pyodide | MPL-2.0 (npm field and GitHub detection) | On the allow-list |
| CalculiX | The mirror's `LICENSE` is the GPL version 2 text; `dhondt.de` says GNU General Public License. Whether every source file says "or later" was not confirmed (a code search of the mirror found the wording in 1 file); the FreeCAD web build's `NOTICE` calls it GPL-2.0-or-later | **Compatible but the owner's decision**, if "or later" holds (GPL-2.0-or-later may be taken as GPL-3.0 and combined with AGPL-3.0). If it is GPL-2.0-only it cannot combine with AGPL-3.0 inside one program, and could only run as a separate program or module |
| `axia-fem` | `LICENSE` read: MIT, "Copyright (c) 2026 Lars Meindl". `Cargo.toml`: `license = "MIT"`; the WASM target depends on `serde_json` and `wasm-bindgen` only (native builds add `faer`, `rivrs-sparse`, `pardiso-wrapper`) | On the allow-list |

**Does `feascript` now cover 3D elasticity? No.** Read at 0.4.3 (its README, `CHANGELOG.md` and `src/`): the
physics models are creeping (Stokes) flow, Euler–Bernoulli beam bending, front propagation, heat conduction and a
general-form PDE. `src/physics/` has no elasticity model, and the changelog shows the mesher rejects "a mesh dimension
other than 1D or 2D". The project is moving (pushed today, 81 stars, a new release every few weeks) but nothing for
solid mechanics in 3D. **The "our own solver" decision stands on this evidence.**

**A JavaScript or WebAssembly solid-mechanics solver that did not exist on 2026-12-18: one found, `axia-fem`.** One
search of GitHub (`calculix wasm`, `linear elasticity`, `topology optimization wasm` and similar) and of npm for
`calculix`, `finite element elasticity` and `tetgen`. It is a Rust finite element solver compiled to WebAssembly
that runs in the browser with an in-page 3D preview. It reads CalculiX and Abaqus input, solves 3D solid elements
(8-node bricks, 20-node bricks, 4- and 10-node tetrahedra, prisms), plus shells, beams, modal, buckling, contact and
plasticity, and its README says it was checked against MYSTRAN and CalculiX reference cases (the author's claim; none
reproduced here). It is MIT, so on the allow-list. Against it: created 2026-09-12 (three and a half months old), one
author, no stars, no issues filed, not on npm (the browser build is part of a Vite app, so we would extract the
`solver/` crate), and most of the README is German. **It is not adopted, and the plan of record is unchanged.** What
changes: `core-141` should build `axia-fem`'s solver and run its examples before writing ours, because it is the
first MIT 3D solid solver found that already runs in a browser, and a wrap of it would be a Phase 2 shortcut worth a
look. Also found: `Virtastic/freecad-web` (LGPL-2.1-or-later, 66 stars, v1.0.9 2026-10-26) ships Gmsh and CalculiX as
standalone WASM modules (`gmsh.wasm`, `ccx.wasm`) inside FreeCAD in the browser, "within 1% of beam theory", with
CalculiX single-threaded. So the toolchain exists for both GPL tools. It is a reference, not a candidate: it is an
application.

`mathjs` 15.3.0 (`josdejong/mathjs`): Apache-2.0 (npm field, matched by GitHub), 15,118 stars, 161 open and 1,713
closed issues, last push 2026-12-10, 281 contributors, 9.55 MB unpacked and 1.74 MB gzip. Two of the three
JavaScript options bring it in.

### Supporting pieces (Phase 2 and 3)

| Piece | Option | Licence as read, and class | Stars; issues open / closed; contributors | Last release; last push | Size (unpacked; gzip) | Note |
|---|---|---|---|---|---|---|
| Sparse matrix | own CSR and conjugate gradient | ours | n/a | n/a | 600–1,000 lines | Typed arrays, no dependency |
| Sparse matrix | `ml-sparse-matrix` 3.1.0 ([mljs/sparse-matrix](https://github.com/mljs/sparse-matrix)) | `LICENSE` read: MIT, "Copyright (c) 2017 mljs". On the allow-list | 5; 0 / 5; 7 | 2025-07-07; 2026-07-09 | 137 kB; 18 kB | No solver; not read in depth |
| Sparse matrix | `@thi.ng/sparse` 1.1.52 (home Codeberg; GitHub mirror [thi-ng/umbrella](https://github.com/thi-ng/umbrella)) | Apache-2.0 (npm field; the tarball has no licence file; GitHub detects Apache-2.0 on the mirror). On the allow-list | 3,845; 56 / 272 (whole mirror); 52 | npm 2026-12-16; 2026-12-16 | 45 kB; 10 kB | No solver; not read in depth. No GitHub releases (tags only) |
| Sparse direct solve | `mathjs` sparse LU | Apache-2.0. On the allow-list | see above | 2026-11-23; 2026-12-10 | 9.55 MB; 1.74 MB | Speed on 100k unknowns not measured |
| Sparse direct solve | Eigen 5.0.1 ([GitLab libeigen/eigen](https://gitlab.com/libeigen/eigen)) through WASM | `COPYING.MPL2` read: MPL-2.0. On the allow-list | 1,209; 274 / 3,138; 107 | tag 5.0.1, 2025-11-08; activity 2026-12-22 | n/a (header-only C++) | We would build our own WASM wrap |
| Sparse direct solve | npm `eigen` 0.2.2 ([BertrandBev/eigen-js](https://github.com/BertrandBev/eigen-js)) | npm field and README badge say MIT, but **the repository has no licence file** and GitHub detects none. Treat as on the allow-list by its npm field only, with that gap noted | 108; 2 / 12; 4 | 2023-04-13; 2023-10-27 | 1.03 MB; 365 kB | Stale binding; no GitHub releases |
| Tetrahedral mesh | TetGen (GitHub mirror [ufz/tetgen](https://github.com/ufz/tetgen); home `wias-berlin.de`) through WASM | `LICENSE` read: **AGPL-3.0-or-later** ("version 3 … or (at your option) any later version"), dual-licensed with a paid commercial licence from WIAS. **Compatible but the owner's decision**: it is the same licence family as the app | 213; issues off (0 / 0); 2 (mirror) | 1.5.1, 2023-10-27; 2025-01-02 (mirror) | not measured | No npm package under `tetgen`, `tetgenjs`, `tetgen.js`; npm search for `tetgen` returned nothing |
| Tetrahedral mesh | fTetWild ([wildmeshing/fTetWild](https://github.com/wildmeshing/fTetWild)) through WASM | MPL-2.0 (GitHub detection; the file itself was not read). On the allow-list. Its own dependencies' licences were not checked | 623; 31 / 42; 10 | no releases; 2026-09-23 | not measured | Robust on bad input; heavy build; no WASM build found |
| Tetrahedral mesh | Gmsh 5.0.0 ([GitLab gmsh/gmsh](https://gitlab.onelab.info/gmsh/gmsh); GitHub mirror `live-clones/gmsh`) | `LICENSE.txt` read: **GPL version 2 or later, with an exception** that lets Gmsh combine with Netgen, METIS, OpenCASCADE and ParaView (not relevant to us). **Compatible but the owner's decision** | 125 (GitLab); 138 / 3,303; 24 (GitLab; 172 on the mirror) | tag `gmsh_5_0_0`, 2026-12-18; 2026-12-22 | not measured | A browser build exists inside `freecad-web` as `gmsh.wasm`; npm `gmsh` 0.0.1 is a 2022 placeholder |
| 2D mesh | Shewchuk's Triangle ([netlib](https://www.netlib.org/voronoi/triangle.zip)) | `README` read: "Private, research, and institutional use is free … Distribution of this code as part of a commercial system is permissible ONLY BY DIRECT ARRANGEMENT WITH THE AUTHOR." **Incompatible** | n/a (no repository) | n/a | n/a | Fails the licence rule |
| Airfoil polars | XFOIL (`web.mit.edu/drela/Public/web/xfoil/`) | The release-conditions page read: "released under the GNU General Public License … redistributions must be done under the terms of the GPL", no version stated. **Compatible but the owner's decision** (with no version stated a recipient may choose any, GPL-3.0 included) | n/a (no repository) | 6.99 and 6.996 listed on the page, no date; n/a | n/a | Fortran |
| Wing loads | own vortex-lattice method | ours | n/a | n/a | 800–1,200 lines | Dense solve of a few hundred unknowns |

### Fluid flow in the browser

Searched by the names the earlier research gave, once each, 2026-12-22.

| Option | What it is | Licence as read, and class | Stars; issues open / closed; contributors | Last release; last push | State |
|---|---|---|---|---|---|
| Turbulence-sim | C++ to WASM lattice-Boltzmann, WebGL2 display | **not found**: no repository of that name | n/a | n/a | not identified |
| WasmGPU ([Zushah/WasmGPU](https://github.com/Zushah/WasmGPU)) | a toolkit, not a solver | MPL-2.0 (GitHub detection). On the allow-list | 46; 0 / 1; 3 | v0.11.0, 2026-11-30; 2026-12-22 | early, active |
| wasm-lbm ([csnje/wasm-lbm](https://github.com/csnje/wasm-lbm)) | minimal lattice-Boltzmann (a second repository of the name, `djbarker/wasm-lbm`, has no licence) | MIT (GitHub detection). On the allow-list | 0; 0 / 0; n/a | none; 2026-06-11 | minimal; no npm package |
| CFDSolve | browser CFD | **not found** by that name (nearest hits are a Python and a native solver) | n/a | n/a | not identified |
| A WebGPU D3Q19 forum project | 3D lattice-Boltzmann | not searched (no name to search) | n/a | n/a | not identified |
| OpenFOAM ([OpenFOAM/OpenFOAM-dev](https://github.com/OpenFOAM/OpenFOAM-dev)) | desktop CFD | `COPYING` read: GNU GPL (the GitHub mirror shows 3.0; version not checked). **Compatible but the owner's decision** if wanted | 2,394; issues off; 9 | n/a; 2026-12-22 | not browser software; not a candidate |
| SU2 ([su2code/SU2](https://github.com/su2code/SU2)) | desktop CFD | `COPYING` read: GNU LGPL version 2.1. **Compatible but the owner's decision** if wanted ("or later" not checked) | 1,903; 85 / 869; 256 | v8.6.0, 2026-10-30; 2026-12-22 | not browser software; not a candidate |
| Our own lattice-Boltzmann | 3–5k lines for the solver alone | ours | n/a | n/a | not planned |

WebGPU support differs across Chromium, Firefox and WebKit, and `CLAUDE.md`'s Browser Support section
treats WebGL as a cross-engine risk already. A GPU solver would be the largest such risk in the app,
and the MCP server runs in Node with no GPU at all.

### Owner questions

Four libraries are GPL, LGPL-family or AGPL and still a candidate for a later task (`build-049`, `core-148`, or a
dependency of either). Each has one question in `TODO/OWNER.md`: CalculiX, TetGen, Gmsh and XFOIL. OpenFOAM and SU2
are not browser software and have none. **Decided 2026-12-24 (owner, Q274 to Q277):** all four stay off the list. No allow-list entry was added.

## Rejection table

Corrected 2026-12-22 against the figures above.

| Rejected | Why it lost |
|---|---|
| `feascript` | Does not do solid mechanics: 0.4.3 has no elasticity model and refuses a mesh that is not 1D or 2D. 13.75 MB unpacked, one npm maintainer, 19 months old, depends on `mathjs`. Still the only JavaScript FEM moving; look again if it adds 3D elasticity |
| `awatif-fem` | **Licence, not only scope.** The repository is now under "Awatif License 4.0" (per-seat fees and a field-of-use ban, incompatible), and the published npm 1.0.1 has no licence at all. Frames only, one npm maintainer, depends on `mathjs`. A frame solver is 500–800 lines of our own |
| `femjs` | Bars and springs, no licence anywhere, untouched since 2022 |
| `scikit-fem` under Pyodide | About 19 MB of wheels plus Pyodide's 6.5 MB to download and cache in a PWA that works offline, a cold start of seconds, memory on a phone not measured, and a second language in the stack. Best fallback if our own Phase 2 solver proves too costly; as a desk reference to validate against it costs nothing. BSD-3-Clause, so licence is not the reason |
| CalculiX in WASM | Not buildable by us today, but it is built by others: `freecad-web` ships `ccx.wasm`. GPL (2.0, "or later" unconfirmed for every file) is not on the `npm run licenses` allow-list, so it is the owner's decision. Single-threaded in that build. Its strengths, nonlinear contact and plasticity, are out of scope here |
| A solver on a server | The app is static on GitHub Pages with no backend (`docs/decisions/hosting.md`), and a design would leave the device |
| `mathjs` as the linear algebra layer | 9.55 MB unpacked for what a few hundred lines of typed-array code do |
| npm `eigen` 0.2.2 | Stale since 2023, and its repository has no licence file. A direct solver is optional anyway; see `build-049`. Eigen 5.0.1 itself (MPL-2.0, on the allow-list) is a fair basis for our own wrap |
| TetGen | AGPL-3.0-or-later fits the app's own licence but is not on the allow-list, and the mirror is two contributors and untouched since early 2025. Owner's decision; fTetWild (MPL-2.0) is on the list |
| Shewchuk's Triangle | Non-commercial terms ("commercial system … only by direct arrangement") fail the copyleft rule in `LICENSING.md` |
| XFOIL | GPL with no version stated, Fortran, no repository. Thin-airfoil theory and published section data cover a model wing's loads |
| Gmsh | GPL-2.0-or-later is the owner's decision. A browser build exists (`gmsh.wasm` in `freecad-web`) but not as a package we can take |
| Every browser CFD project found, and our own | None is established: the three found are a toolkit, a 0-star minimal demo and a repository with no licence; three of the names were not found at all. A lattice-Boltzmann solver needs a GPU to be useful, which is a three-engine risk and unavailable to the MCP path. The model-plane and model-boat questions do not need it |
| Nonlinear contact, plasticity, large deflection | A snap-fit's true strain and a part's behaviour after yield need them. Out of scope: linear results with a stated strain limit answer "PLA or PETG" |
| `axia-fem` (not adopted, to read at `core-141`) | MIT and in the right language, but three and a half months old, one author, no stars, not published as a package, and its README makes claims not reproduced here. Not a rejection on licence; a "read first, then decide build or wrap" at `core-141` |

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
| Wing lift distribution | vortex-lattice method | For an elliptic distribution the half-wing's lift acts at 4/(3π) ≈ 0.42 of the half span, so M_root ≈ 0.42·L_half·s; the solver's reference for a rectangular wing is Tuck (1993), *Lifting surface theory for thin wings*, J. Austral. Math. Soc. Ser. B 35:127–144, within 0.9 % at aspect ratios 4 to 8 (`core-146`) |
| Displacement hull speed | v ≈ 2.43·√(LWL in metres) knots | A resistance wall, not a limit. Planing hulls are a different regime |
| Initial stability | GM = KB + BM − KG, BM = I_waterplane / ∇ | All of it measurable from the hull body and a mass list |

### Material figures

Sourced 2026-12-22 (`core-136`). The table in code is `src/core/analysis/materialData.js`, where every
figure carries its value, its range and a `source` string with the URL and retrieval date. The model
that reads it is `src/core/analysis/materials.js`. The worked examples below were written before this
table and still use round figures; a tool reads the code, not them.

Each cell is **value (range)**.

| | PLA | PETG | How the value and range were made |
|---|---|---|---|
| Tensile strength in the layer plane | 52.3 MPa (48–54) | 47 MPa (45–51.7) | Printed specimens on three datasheets [1–3], [5–7]. Median of the means; range from the lowest mean − sd to the highest mean + sd |
| Tensile modulus in the layer plane | 3,250 MPa (2,200–3,492) | 1,939 MPa (1,400–2,185) | Same three sheets, same rule. Prusament's printed modulus is well below the other two for both plastics |
| Across-layer strength factor (Z ÷ in-plane) | 0.70 (0.52–0.90) | 0.676 (0.411–0.843) | Median of the cited ratios; range lowest to highest. PLA: [10] 0.52, [11] 0.63, [3] 0.63, [2] 0.77, [12] 0.86, [4] 0.90. PETG: [7] 0.41, [12] 0.50, [9] 0.68, [8] 0.81, [6] 0.84 |
| Across-layer modulus factor | 0.894 (0.806–0.945) | 0.867 (0.767–0.897) | From the datasheets that print a true Z bar ([2], [3], [4]; [6], [7], [8], [9]) |
| Elongation at break, in-plane | 7.05 % (5.7–9.0) | 8.0 % (6.7–10.1) | [2], [3]; [6], [7]. Prusament gives elongation at yield only |
| Heat-deflection temperature, 0.45 MPa | 58.8 °C (55–60) | 76.2 °C (68–78) | ISO 75 B on three sheets each. This is the softening point the model uses |
| Density | 1.24 g/cm³ (1.17–1.24) | 1.27 g/cm³ (1.25–1.27) | Three sheets each |
| Creep knock-down, load held for months | 0.143 (0.119–0.191) | 0.143 (0.119–0.5), **borrowed** | PLA [13]: 10 MPa survived 723 h at 30 °C (0.191, about one month). A power-law fit to the 10 and 20 MPa rupture points (t ∝ σ^−3.77) gives 0.143 at three months and 0.119 at six. PETG: no creep test longer than 20 h was found [14]; the upper end 0.5 is that short-term result, and the value and low end are PLA's, stated as an assumption |
| Fatigue knock-down, peak stress at 10⁶–10⁷ cycles | 0.10 (0.09–0.29) | 0.10 (0.09–0.17), **extrapolated** | PLA: the design curve σ_max = 0.1·UTS at 2·10⁶ [15], 0.09 at 99 % survival [16], and the highest median, 0.29 (0° raster, R = 0) [15]. PETG: no data past about 2·10⁵ cycles; a Basquin fit to [17] gives 0.17 at 10⁶ and 0.09 at 10⁷ |

Derived in `materials.js`, not stored:

- **Allowable stress** is the oriented short-term strength of a solid printed part, with **no safety factor**.
  The sustained and fatigue allowables are that times the two knock-downs.
- **Allowable strain** is the oriented strength over the oriented modulus, the linear strain at the strength.
  Along the beads that is about 1.6 % for PLA (52.3 / 3,250) and 2.4 % for PETG (47 / 1,939). Both are below
  the datasheets' elongation, and below the 2 % and 4–5 % rules of thumb this section quoted before it was
  sourced.
- **Orientation.** The in-plane figure is multiplied by 1 / ((1 − c²) + c²/k), with c the cosine between the
  stress and the build direction and k the across-layer factor. That is 1 along the beads, k across the
  layers and 2k/(1 + k) at 45°. It is the off-axis modulus of a transversely isotropic solid with a chosen
  shear term, so it needs no shear data. It falls below the straight line in c², which leans cautious. It is
  first order and uniaxial; shear between layers can make a 15–45° coupon weaker still.
- **Infill and walls** scale stiffness only. Walls are solid, and the infill core's modulus is ρⁿ of the
  solid's, n = 2 (range 1 to 2.2). n = 1 is the rule of mixtures, an upper bound. The range 1.7–2.2 is
  fitted here to the gyroid PLA moduli in [18], Table 1: 191, 520, 1,420 and 2,300 MPa at 25, 51, 75 and
  94 % density. A section bends as a sandwich: × (1 − (1 − ρⁿ)·s³), s = the core's share of the depth.
- **Temperature.** At or above the heat-deflection value, every allowable is zero with a reason. Inside its
  range, the low end of each allowable is zero. Below that, no derating is modelled.

**Left out, and why.** ABS, ASA, TPU and PA (nylon) have printed-specimen datasheets with true Z values:
UltiMaker ABS v5.00 and Polymaker PolyLite ABS V5.6; Polymaker ASA V6.0 and Prusament ASA (2024); UltiMaker
TPU 95A v2.01; Polymaker PolyMide CoPA V5.5 (dry and wet) and UltiMaker Nylon. But no creep or fatigue
knock-down was found for any of them, and every row needs both. So they are not in the table rather than
filled in from memory. A follow-up adds a row when a creep and a fatigue source is found.

**Left out of the ratios.** Prusament's "Interlayer Adhesion" (PLA 17, PETG 18 MPa) is an in-house test, not
a Z tensile bar, so its ratios of 0.33 and 0.38 are not used. Prusament's "Vertical xz" bars are printed on
edge and loaded in the layer plane, so they are not across-layer results. Heat-treated HT-PLA (0.17 in [11])
is a different material.

**What the datasheets themselves say.** Each sheet disclaims its figures as design values. Polymaker:
"should not be used for design specifications". Prusa: "just for your information and comparison". The
ranges exist for that reason, and `testing-076` replaces the across-layer range with one measured on the
owner's printer.

Sources, all retrieved 2026-12-22. Numbers were taken from each one; none is reproduced wholesale.

1. Prusament PLA technical datasheet v1.1 (27-07-2022). <https://www.prusa3d.com/file/808277/prusament-pla-technical-data-sheet.pdf>
2. Polymaker PolyLite PLA TDS V5.4. <https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_PLA_TDS_EN_V5.4.pdf>
3. UltiMaker PLA TDS v2.00 (2022-04-20). <https://um-support-files.ultimaker.com/materials/2.85mm/tds/PLA/Ultimaker-PLA-TDS-v5.00.pdf>
4. Bambu Lab PLA Basic TDS V2.0 (annealed specimens). <https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PLA_Basic_Technical_Data_Sheet.pdf>
5. Prusament PETG technical datasheet v1.1 (16-02-2022). <https://prusament.com/wp-content/uploads/2022/10/PETG_Prusament_TDS_2021_10_EN.pdf>
6. Polymaker PolyLite PETG TDS V5.4. <https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_PETG_TDS_EN_V5.4.pdf>
7. UltiMaker PETG TDS v1.00 (2022-04-29). <https://um-support-files.ultimaker.com/materials/2.85mm/tds/PETG/Ultimaker-PETG-TDS-v1.00.pdf>
8. Bambu Lab PETG Basic TDS V2.0. <https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PETG_Basic_Technical_Data_Sheet.pdf>
9. Bambu Lab PETG HF TDS V1.0. <https://cdn.shopify.com/s/files/1/0584/7236/6216/files/Bambu_PETG_HF_Technical_Data_Sheet.pdf>
10. Laureto & Pearce 2018, Polymer Testing 68:294–301, doi:10.1016/j.polymertesting.2018.04.029. <https://acris.aalto.fi/ws/portalfiles/portal/21399702/ELEC_Laureto_et_al_Anisotropic_Mechanical_Polymer_testing.pdf>
11. Hanon, Marczis & Zsidai 2021, Periodica Polytechnica Mech. Eng. 65(1):38–46, doi:10.3311/PPme.13683. <https://pp.bme.hu/me/article/download/13683/8951>
12. Schulze, Goutier & Vietor 2026, Polymers 18(23):2949, doi:10.3390/polym18232949. <https://pmc.ncbi.nlm.nih.gov/articles/PMC13861602>
13. Molina, Pender, Moro & Piovan 2018, Matéria (Rio J.) 23(2) e-12076, doi:10.1590/S1517-707620180002.0412. <https://www.scielo.br/j/rmat/a/k7YbRX5pcCNTvLYVJyPnMFt/>
14. Stankevics et al. 2025, Polymers 17(15):2075, doi:10.3390/polym17152075. <https://pmc.ncbi.nlm.nih.gov/articles/PMC12349189>
15. Ezeh & Susmel 2019, Int. J. Fatigue 126:319–326, doi:10.1016/j.ijfatigue.2019.05.014. <https://eprints.whiterose.ac.uk/146276/1/3D-printed%20PLA_plain%20Fatigue_IJFatigue.pdf>
16. Ezeh & Susmel 2018, Procedia Structural Integrity 9:29–36, doi:10.1016/j.prostr.2018.06.007. <https://eprints.whiterose.ac.uk/133457/1/1-s2.0-S2452321618300076-main.pdf>
17. Martins et al. 2024, Polymers 16(13):1868, doi:10.3390/polym16131868. <https://pmc.ncbi.nlm.nih.gov/articles/PMC11243948/>
18. Bean, Lopez-Anido & Vel 2022, Applied Sciences 12(4):2180, doi:10.3390/app12042180. <https://www.mdpi.com/2076-3417/12/4/2180/htm>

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
- **People.** Anything that holds a person (the stool), or hangs over one (a shelf), gets a line
  saying a printed prototype must be load-tested before use. No safety factor is applied: the tool says so and asks the
  person to state theirs, because no sourced figure is on record (decided 2026-12-24 by the owner, Q278; this bullet
  first asked for a stated factor).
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

## Direct solver (2026-12-23, `build-049`)

**Question.** Is a direct sparse solver, built from Eigen and compiled to WASM, worth its size and its licence,
against `core-139`'s Jacobi-preconditioned conjugate gradient (`solvePcg`)? Nothing is adopted. The script is
`bench/analysis-direct-solver.mjs` (not shipped, no dependency).

**Method.** The comparison is `solvePcg` (tolerance 1e-8 relative, at most 20,000 iterations) against a
simplicial up-looking LDLᵀ written in JavaScript, with nested-dissection ordering on the 3D cases and natural
order on the frame cases. It is **not** Eigen's `SimplicialLDLT`: it stands in for the algorithm, so the times
below are a JavaScript direct solver's, and a WASM build would differ by an amount nobody has measured. Each
case ran 3 times (once above 50,000 unknowns), median reported. Memory is counted from typed-array byte
lengths, not sampled. The machine was an Apple M4 Pro, 14 cores, 24 GB, Node v24.22.2, **shared** (load average
14 to 19 at the start), so absolute times are inflated and **the ratios are the signal**. "LDLᵀ total" is
ordering and symbolic phase plus factor plus one solve; "÷ PCG" is that total over PCG's solve time.

| case | unknowns | PCG iterations | PCG solve | LDLᵀ total ÷ PCG | PCG memory | LDLᵀ peak memory | peak ÷ PCG |
|---|---|---|---|---|---|---|---|
| cube-16 | 13,872 | 111 | 73.7 ms | 16× | 12.1 MiB | 78.9 MiB | 6.5× |
| cube-24 | 45,000 | 167 | 409.9 ms | 32× | 40.7 MiB | 389.0 MiB | 9.6× |
| beam-99x17x17 | 96,228 | 504 | 2.58 s | 14× | 86.9 MiB | 822.8 MiB | 9.5× |
| cube-32 | 104,544 | 224 | 1.79 s | 58× | 96.3 MiB | 1,224.2 MiB | 12.7× |
| laplace-47 | 103,823 | 117 | 135.4 ms | about 165× (printed 1.7e+2) | 13.3 MiB | 505.7 MiB | 38× |
| plate-100x100x1 | 60,600 | 6,154 | 14.47 s | 0.10× | 40.0 MiB | 182.8 MiB | 4.6× |
| strip-400x4x2 | 18,000 | 20,000 (cap, not converged) | 37.78 s [25.46–42.70 s] | 0.0018× | 12.1 MiB | 34.8 MiB | 2.9× |

The ten frame cases (2 to 6 unknowns) solve in microseconds either way; the ratios 0.9× to 4.6× there are timer
noise and mean nothing. Fill (nnz(L) over lower A) was 3.1 on the strip, 6.8 on the plate, 10.9 to 24.1 on the
solid cubes and beam, and 139.8 on the 3D Laplacian. LDLᵀ factor times: strip 59.7 ms, plate 1.40 s, cube-16
1.15 s, cube-24 12.93 s, beam 36.03 s, cube-32 102.60 s, laplace-47 21.70 s. A further load on a factored matrix
costs 2.2 ms (strip) to 530 ms (laplace-47) per solve.

**Residuals (relative, as printed).** PCG reached 7.7e-9 to 9.8e-9 on every converged case and stopped at 7.7e-6
on the strip, where it hit the cap. LDLᵀ reached 7.2e-14 to 3.1e-13 on the solid cubes, 1.8e-10 on the beam
(3.8e-11 after one refinement step), but **1.7e-8 on the plate (1.0e-8 refined) and 6.7e-7 on the strip (4.3e-7
refined)**: on the thin cases the direct solve is no more accurate than PCG's tolerance, because those matrices
are badly conditioned and one refinement step barely helps. The two solvers' answers agree to 9.4e-12 to 7.3e-10
on the well-conditioned cases and to 4.5e-8 on the strip. On the frame cases LDLᵀ matched `solveFrame` exactly
(0).

**Reading.**

- **Solid bodies: PCG wins on both axes.** It was 14 to about 165 times faster and used 6.5 to 38 times less
  memory. cube-32 as LDLᵀ keeps a 1.06 GiB factor and peaks at 1.2 GiB; a phone would not survive that.
- **Thin parts: the direct solver wins by a wide margin.** On the plate it was about 10 times faster; on the strip
  PCG ran into its 20,000-iteration cap at 25 to 43 s while LDLᵀ factored in 69 ms in total, about 550 times
  faster. This is the failure the `core-139` note anticipated.
- **A JavaScript LDLᵀ already fixes the thin-part failure.** No WASM is needed for that.

**Licence, read from source.** Eigen 5.0.1 is MPL-2.0 (`COPYING.MPL2` in the repository), on the `npm run
licenses` allow-list. The files read carry no MPL "Exhibit B, Incompatible With Secondary Licenses" notice.
`SimplicialCholesky` is adapted from Timothy Davis's LDL code and carries its own header under a Google licence;
Eigen distributes it under MPL-2.0, so no separate licence entry is needed for it. The npm `eigen` 0.2.2 package's
licence claim was **not verified** (its repository has no licence file; see the rejection table), so it stays
rejected. Those are the only licence conclusions drawn here.

**WASM size: NOT MEASURED.** Building Eigen's `SimplicialLDLT` to WASM needs Emscripten (`emsdk`) or a working
Docker daemon; neither was available on the machine used, so no `.wasm` file exists and no gzipped size or WASM
speed was taken. The npm `eigen` 0.2.2 build is 240,003 bytes gzipped, but it is a different component (a general
matrix and decomposition library, not a trimmed sparse LDLᵀ wrap), so it is an order-of-magnitude reference only,
not an estimate for this wrap. Measuring it is an owner step: install `emsdk` or start Docker, then build the wrap.
It is filed in `TODO/OWNER.md`.

**Recommendation (2026-12-23).**

1. **Do not adopt a direct solver for solid bodies.** PCG is faster and leaner there, and `core-139` already meets
   its 10 s target.
2. **Thin parts are where PCG stalls**, and a JavaScript LDLᵀ already fixes them (strip 69 ms against a failed 25 to
   43 s). If thin-part analysis ships, route plates and strips to a direct solver, chosen by a conditioning or
   aspect-ratio test. That is a new task, and not filed here because no thin-part analysis exists yet.
3. **The case for a WASM build rests on speed alone**, and that number is unmeasured: the JavaScript factor times
   are already seconds on the largest solid bodies, where PCG is the better tool anyway, and milliseconds on thin
   ones. Until the WASM speed and size are measured, there is no evidence it buys anything the JavaScript
   version lacks. The owner decides whether the WASM route is still wanted.

**2026-12-24 (`perf-011`): a JavaScript LDLᵀ now ships, for modal solves.** The modal solver factors K + s·M
once (`linalg/ldl.js`, ordered by nested dissection on the voxel lattice in `fem/factorStiffness.js`) and uses the
factor as `solvePcg`'s preconditioner, so every answer is still checked against the true residual. No dependency
was added. It is chosen by memory, not by the conditioning or aspect-ratio test recommended above: any body whose
factor fits in 512 MiB is factored, and a larger one falls back to Jacobi. The docs' L-shaped bracket (18,900 cells,
64,170 unknowns) went from 79,828 conjugate-gradient iterations to 84, and in Node from 482 s (one run) to 12.3 s
(median of 3), on a shared M4 Pro; its factor held 293 MiB as first written. A thin 60 × 40 × 30 mm box needed 585 MiB,
so it was not factored (`perf-012`, below). Static solves were unchanged then (`perf-013` changed them: "A faster
static solve", below). Phone memory and speed are unmeasured. This
does not change whether the WASM route is wanted: that is still a question of speed alone (`TODO/OWNER.md` M49).

**2026-12-26 (`perf-015`):** the factor takes a node's three rows together, so a vibration solve is also faster, with
identical results. The figures are in "The pocket layout's factor", below, which also weakens the speed case for WASM.

**2026-12-24 (`perf-012`): the factor keeps each shared row list once.** The columns of a separator fill in
completely, so each one's rows are the previous one's without its first. `ldl.js` now stores such a run's row list
once, as a supernodal code does, and an entry of L costs about 8 bytes instead of 12. The values stay 64-bit, and the
frequencies and iteration counts are unchanged. The part `perf-012` measured, then called an open box, is open at both
ends: a 60 × 40 × 30 mm tube with 2 mm walls and no floor (38,880 cells, 150,558 unknowns, 50.8 million entries of L).
The same box with a 2 mm floor cuts to 15,744 cells and already fitted. Node, median of 3 on a shared M4 Pro
(`bench/analysis-solve.mjs`, cases `fem-modal-tube`, `fem-modal-bracket`, `fem-modal-box`):

| Part | Factor before | Factor now | Time now |
|---|---|---|---|
| Tube, 38,880 cells | 585 MiB (refused) | 398 MiB | 25.9 s |
| L-shaped bracket, 18,900 cells | 293 MiB | 199 MiB | 12.5 s |
| Box with a floor, 15,744 cells | 216 MiB | 148 MiB | 9.6 s |

Before the change the tube, on Jacobi, had not completed its first subspace step at 90 s (one run). In the browser,
from **Run** to the frequency at laptop size, one run each: 28.2 s Chromium, 43.5 s Firefox, 23.7 s WebKit. Not used:
a better ordering (about 5 % less fill, estimated, which would not have fitted); 32-bit values for L, which halve the
value memory and were tried (tube 204 MiB, but about 10 to 75 % slower depending on the shape); incomplete Cholesky and
coarser refinement were not tried. The byte count leaves out the reordered copy of the matrix (about 58 MiB for the
tube). A factor over 512 MiB still falls back to Jacobi: the floored box cut to 52,488 cells would need about 690 MiB
(counted from the symbolic pass, not allocated).

**Not verified here.** The WASM size and speed (above); behaviour on a phone; the strip and plate under incomplete
Cholesky or block Jacobi (neither was tried; multigrid since solved a plate, in "A faster static solve" below);
and the 530 ms further-load solve on laplace-47 against 136 ms on the larger cube-32, which looks like
single-run noise on a shared machine and was not repeated.

## Tetrahedral meshing spike, 2026-12-23, narrow (`core-148`)

**Question.** Which boundary-fitted tetrahedral mesher, built to WASM, should replace voxels where voxels overstate
stress at a curved surface? Nothing is adopted.

**Scope, and what was NOT measured.** Auto mode blocked the full spike, which would download and build the
Emscripten SDK and the mesher sources and run third-party code. The owner chose the narrow spike. Nothing was
cloned, built, downloaded as a binary or run. **WASM size, mesh time and failure rate were not measured for any
mesher.** Every statement below about how a mesher would behave is read from its source or documentation, or
predicted from the input figures, and is marked as such. Measuring is a later task that needs the owner's approval.

**Method.** Licences were read from each project's own files with `gh api repos/<o>/<r>/contents/<path>`, or from
the project's web page where it has no repository. Health came from `gh api` (stars, issues excluding pull requests
via `search/issues`, releases, contributors by the last page of `contributors?per_page=1&anon=1`, which also counts
anonymous commit emails) and `npm view` metadata. WASM ports were found by GitHub and npm search and inspected by
file listing only (unpkg `?meta`, release asset names). Figures are as of 2026-12-22/23. `gitlab.onelab.info`
refused every automated request with a bot-protection page, so Gmsh's figures come from its GitHub mirror
`live-clones/gmsh` and from `gmsh.info`.

### The input meshes

`bench/analysis-tet-mesh.mjs` (not shipped) builds each body through the app's own evaluation path and writes three
files to a scratch folder outside the repository: the STL that File → Export writes (`exportBodies`), an OFF of the
analysis triangles (`closedShellsOf`, then `triangleSoup`, as `core-140` voxelises them), and a three-line Gmsh
`.geo`. It runs no mesher; it prints the commands a later task would run. Run 2026-12-23, Node v24.22.2:

| input | solids / shells | triangles | corners (exact) | zero-area dropped | open edges raw → repaired | volume mm³, kernel → export | smallest edge mm | smallest angle ° | tris < 1° / < 5° | thinnest wall mm | near-flush gap mm |
|---|---|---|---|---|---|---|---|---|---|---|---|
| bracket | 1 / 1 | 21 | 14 (14) | 3 | 12 → 0 | 5600.00 → 5600.00 | 4 | 3.225 | 0 / 1 | 4 | none under 1 |
| wing-knife-edge | 1 / 1 | 468 | 236 (236) | 0 | 0 → 0 | 151030.31 → 151030.31 | 0.05371 | 0.04885 | 216 / 250 | 0.01465 | none under 1 |
| helical-gear | 1 / 1 | 2876 | 1440 (1440) | 0 | 0 → 0 | 21694.32 → 21694.32 | 0.1534 | 0.7708 | 192 / 1248 | 2.424 | none under 1 |
| thin-wall-cup | 1 / 1 | 34 | 20 (20) | 2 | 16 → 0 | 2514.05 → 2514.05 | 0.8 | 0.04183 | 3 / 13 | 0.8 | 0.8 (skin) |
| two-islands | 1 / 2 | 24 | 16 (16) | 0 | 0 → 0 | 2000.00 → 2000.00 | 10 | 45 | 0 / 0 | 10 | none under 1 |
| boolean-sliver-scoop | 1 / 1 | 27 | 16 (26) | 1 | 6 → 0 | 31999.92 → 31999.92 | 0.204 | 0.0573 | 8 / 8 | 20 | none under 1 |
| near-flush-0.001 | 1 / 1 | 12 | 8 (8) | 0 | 0 → 0 | 32000.00 → 32000.00 | 20 | 26.57 | 0 / 0 | 20 | none under 1 |
| near-flush-0.0101 | 1 / 1 | 16 | 10 (10) | 0 | 12 → 0 | 32008.08 → 32004.04 | 20 | 0.02893 | 2 / 2 | 0.0101 | 0.003367 (skin) |

The inputs: the bracket fixture (`e2e/fixtures/bracket.warpcad`); scenario 17's wing panel (NACA 2412, 120 to 70 mm
chord over 200 mm, closed trailing edge); `core-140`'s 24-tooth helical gear; a 30 × 30 × 20 open box with 0.8 mm
walls; one union of two cubes 10 mm apart; a block minus a cylinder whose side reaches 0.02 mm into one face; and
closed finding `core-111`'s cubes missed by 0.001 mm (under the 0.01 mm rule) and by 0.0101 mm (just over it).

What the figures say, read only:

- **Every input is closed after the export's repair, and most were not before it.** The bracket, the cup, the scoop
  and the 0.0101 mm cut have 6 to 16 open edges in the kernel's own surface (T-junctions); the repair closes them
  all and leaves zero-area triangles behind on three inputs. A mesher must be fed the repaired surface.
- **Corners are shared by identity, not bit for bit.** The scoop's 16 corners are 26 distinct coordinate triples
  (`39.98` against `39.980000000000004`). A file written without the export's weld would reach a mesher cracked.
  The bench's OFF is welded with the export's own `CornerIdentity`; binary STL's single precision hides the
  difference.
- **Slivers are normal, not rare.** The wing has 216 of 468 triangles under 1° and a 0.015 mm knife edge; the gear
  192 under 1°; the cup, the scoop and the near-flush cut have triangles of 0.03° to 0.06°. A constrained mesher
  (TetGen with `-p`) must keep every one of those faces, so it is predicted, not measured, to need many small
  tetrahedra along them. An envelope mesher (fTetWild) may move the surface within its tolerance and would not.
- **Two islands are one body with two shells.** A mesher must mesh both, or the analysis must refuse, as
  `voxelize` reports islands today.
- **A finding, outside this spike.** The 0.0101 mm skin that `core-111` keeps on purpose reaches the export as a
  wedge of half its volume (32,008.08 mm³ in the kernel, 32,004.04 after `makeWatertight`): the repair's corner
  fuse collapses one edge of the skin. Probed at other misses in the same cubes, skins of 0.0101 to 0.03 mm come out
  halved and 0.035 mm and thicker are exact. It affects the exported STL, `massPropertiesOf` and `voxelize` alike.
  Filed separately as a finding; not fixed here.

### Candidates, read from source

| Mesher | Licence as read, and class | Stars; issues open / closed; contributors | Last release; last push | WASM build route (read, not built) | Existing WASM port (read, not run) | 10-node tets |
|---|---|---|---|---|---|---|
| TetGen 1.6.3 ([codeberg TetGen/TetGen](https://codeberg.org/TetGen/TetGen), GitHub mirror `TetGen/TetGen`; old mirror `ufz/tetgen` is 1.5.1) | 1.6.3 `LICENSE` is the bare AGPL-3.0 text, with no "or later" statement. `README.md` lists v1.5.0 to v1.6.3 as "AGPLv3 license" and says (heading "Commercial licensing") "TetGen versions up to v1.6.x are distributed under a dual licensing scheme … a commercial license for a fee … (WIAS)", and "Details about the extension of this dual licensing scheme for future versions … will be announced in due time." The 1.5.1 mirror's `LICENSE` lines 4–7 say "version 3 of the License, or (at your option) any later version". **But `tetgen.h` (1.6.3 line 42; 1.5.1 line 13) still says "It may be copied, modified, and redistributed for non-commercial use."** **Compatible but the owner's decision**, with that contradiction to resolve | GitHub mirror 77, issues off, 7 (about 5 people); Codeberg 2 open / 2 closed; old mirror 213, 2 | v1.6.3, 2026-12-17; 2026-12-18 | Three files, no dependency: `add_library(tet STATIC tetgen.cxx predicates.cxx)` with `TETLIBRARY`; `predicates.cxx` is public domain (line 9). No Emscripten mention. The simplest build of the three | **None.** No npm package (`tetgen`, `tetgen-wasm`, `tetgen-js`) and no GitHub repository found | Yes: `-o2` (`tetgen.cxx` lines 3647–3650; `highorder()` line 35640, "quadratic subparametric elements"). Not in the help text |
| fTetWild ([wildmeshing/fTetWild](https://github.com/wildmeshing/fTetWild)) | `LICENSE.MPL2`: stock MPL-2.0. Source headers carry Exhibit A only (`src/main.cpp` lines 4–6: "This Source Code Form is subject to the terms of the Mozilla Public License v. 2.0"); **no Exhibit B "Incompatible With Secondary Licenses" notice**. On the allow-list. **Its build needs GMP** (`CMakeLists.txt` lines 84–87: `message(FATAL_ERROR "Cannot find GMP")`), which gmplib.org gives as "GNU LGPL v3 and GNU GPL v2" (read from the page, not the COPYING files): not on the allow-list. Other dependencies, each `LICENSE` read: CLI11 (BSD-3, binary only), fmt (MIT), spdlog (MIT), libigl 2.6.0 (MPL-2.0; its GPL `copyleft` modules are off as a subproject), Eigen (MPL-2.0, per Gmsh's `contrib/README.txt`, not read directly), geogram 1.9.6 (BSD-3; its bundled TetGen is left out under `GEOGRAM_SUB_BUILD`, read from the CMake files, not confirmed by a build), oneTBB (Apache-2.0, on by default), nlohmann json (MIT) | 623; 31 / 42; 10 | no releases or tags; 2026-09-23 | No Emscripten support upstream: GMP mandatory, TBB on by default, OpenMP on Linux | **`float-tetwild-wasm` 0.2.0** on npm (MPL-2.0, from the fork `loumalouomega/fTetWild`, 0 stars, one publisher, npm 2026-08-28): ships `floattetwild.serial.wasm` (2,113,560 bytes) and `floattetwild.threaded.wasm` (2,239,076 bytes). **The fork drops GMP** for "a long double fallback" (its `CMakeLists.txt` line 50, forced off under Emscripten at 56–58), which changes the numerics fTetWild's robustness rests on | **No**: linear tets only (`main.cpp` line 185, output `.msh`; no order option found). Mid-edge nodes would be ours to add |
| Gmsh 5.0.0 ([GitLab gmsh/gmsh](https://gitlab.onelab.info/gmsh/gmsh), mirror `live-clones/gmsh`) | `LICENSE.txt` lines 1–2: "Gmsh is provided under the terms of the GNU General Public License (GPL), Version 2 or later, with the following exception". `contrib/webapp/README.txt` lines 3–4: the web app is "provided under the GNU Affero General Public License, Version 3 or later". The bundled TetGen (`src/mesh/tetgenBR.cxx` lines 6–8) is "relicensed under the terms of LICENSE.txt for use in Gmsh thanks to a Software License Agreement" with WIAS. `contrib/blossom` is usable "only within the Gmsh system". **Compatible but the owner's decision** | GitLab figures not gathered (bot protection); GitHub mirror 138, issues off, 172 (anonymous count, may overcount) | 5.0.0, 2026-12-18 (`gmsh.info`); 2026-12-22 | **Upstream has its own Emscripten build** since 2026-11: `contrib/webapp/build.sh` (`--no-occ --no-getdp` "builds Gmsh alone", README lines 17–18), writing `libgmsh.wasm` and a JavaScript API; `CMakeLists.txt` line 2012 links with `-sENVIRONMENT=web,worker,node`. The default 3D mesher in 5.0.0 is Gmsh's own `pdel3d` | `freecad-web` (Virtastic, LGPL-2.1-or-later shell; its `NOTICE` lines 66–73 keep `gmsh.wasm` a separate GPL module): `gmsh.wasm` 28,544,766 bytes, Gmsh 4.13.1 with OpenCASCADE, wasm64 + JSPI (no Safari). `@loumalouomega/gmsh-wasm` 0.4.0 (GPL-2.0-or-later): `gmsh-core.wasm` 41,465,841 bytes, OpenCASCADE linked, OpenMP threads | Yes: `-order 2` (`CommandLine.cpp` line 133) |
| CGAL Mesh_3 ([CGAL/cgal](https://github.com/CGAL/cgal)) | `make_mesh_3.h` line 8: `SPDX-License-Identifier: GPL-3.0-or-later OR LicenseRef-Commercial`; `Installation/LICENSE` lines 4–6: commercial licences from GeometryFactory. **Compatible but the owner's decision** | 6,169; 488 / 3,014; 366 | v6.2.1, 2026-09-04; 2026-12-22 | Header-only; Boost needed; GMP/MPFR optional (`CGAL_SetupGMP.cmake` lines 31–35). No Emscripten mention in the repository | `zalo/cgal-ct3-wasm`: a 1,252,017-byte `ct3.wasm` (a triangulation, not Mesh_3), **no licence file** | Not read |
| Netgen ([NGSolve/netgen](https://github.com/NGSolve/netgen)) | `LICENSE`: GNU LGPL 2.1, no "or later" statement of its own; `README.md` line 3 "open source based on the LGPL license". **Compatible but the owner's decision** | 410; 80 / 87; 46 | v6.2.2604, 2026-04-30 (tags to v6.2.2608); 2026-12-23 | Emscripten hooks in the CMake files and `delaunay.cpp`, no documented build | `mhochsteger/ngsolve_pyodide`: Pyodide packages (`netgen.zip` 15.9 MB), not a standalone module | Not read |
| TetWild ([Yixin-Hu/TetWild](https://github.com/Yixin-Hu/TetWild)) | `README.md` lines 229–232: "TetWild is MPL2 licensed. But it contains CGAL code under GPL license." Effectively GPL | 727; 31 / 43; 10 | none; 2023-04-27 | Needs CGAL, GMP, MPFR | none found | Not read |
| Quartet ([crawforddoran/quartet](https://github.com/crawforddoran/quartet)) | `LICENSE` lines 1–5: ISC. On the allow-list | 174; 2 / 0; 1 | none; commits 2014-10-18 only | Small C++, OBJ in | none found | Not read |

Also seen and set aside: mmg (LGPL-3.0-or-later, a remesher that needs a tet mesh to start from), Cleaver2 (MIT,
meshes labelled volumes, not a surface) and `@itk-wasm/cleaver` (Apache-2.0, image-based, 2023).

### The production CSP

Read from `index.html` (the production policy, a `<meta>` tag because GitHub Pages sets no headers,
`docs/decisions/hosting.md`), `vite.config.js` and `warpcad-native/src-tauri/tauri.conf.json`:

- **`script-src 'self'` has no `'wasm-unsafe-eval'`**, on the web and in the native shell alike. Under CSP Level 3,
  compiling WebAssembly needs `'wasm-unsafe-eval'` (or `'unsafe-eval'`) in `script-src`, so **WASM would not load
  as-is on the main thread.** No module in `src/` loads WASM today.
- **In the analysis worker it may load as-is on the web, by the specification, unverified.** The analysis worker is a
  same-origin module worker (`src/core/analysis/analysisClient.js` line 103). CSP Level 3 gives a worker served over
  HTTP(S) the policy of its own response, not its document's, and a `<meta>` tag does not reach a worker; GitHub
  Pages sends no CSP header. This is a reading of the specification and was not checked on any engine. The native
  shell sends its CSP as a header; whether that header reaches the worker's script was not checked.
- **The dev server hides the problem.** `vite dev` adds `'unsafe-eval'` to `script-src` (`vite.config.js`), which
  also allows WASM. Only a run against the production build (`E2E_PREVIEW=1`, `e2e/csp.e2e.js`) proves it.
- **Threaded builds are out.** `float-tetwild-wasm`'s threaded build and `@loumalouomega/gmsh-wasm`'s OpenMP need
  `SharedArrayBuffer`, so cross-origin isolation headers, which GitHub Pages cannot send. A serial build is the only
  candidate. `freecad-web`'s Gmsh is wasm64 with JSPI, which Safari lacks.
- **The clean route** is `'wasm-unsafe-eval'` in `script-src` in both policies. That is a security-policy change,
  so it is the owner's decision.

### Rejection table

| Rejected | Why it lost |
|---|---|
| Shewchuk's Triangle | Unchanged: non-commercial terms, and 2D only |
| TetWild | Superseded by fTetWild by the same group; GPL through CGAL; untouched since 2023-04 |
| Quartet | ISC, but one 2014 commit by one author, and isosurface stuffing approximates the surface from a distance field rather than keeping its faces, so the knife edge and the gear's tooth tips would be rounded (read from its README, not run) |
| CGAL Mesh_3 | GPL-3.0-or-later, Boost, no upstream WASM route, and the one browser build found is a different CGAL package with no licence file. Credible desktop quality; not worth a first build here |
| Netgen | LGPL-2.1, but the only browser build is inside Pyodide (15.9 MB for Netgen alone); no standalone module route documented |
| mmg, Cleaver2, `@itk-wasm/cleaver` | Not surface-to-tetrahedra meshers |
| `float-tetwild-wasm` as a package | One publisher, 0 stars, and it swaps fTetWild's exact GMP arithmetic for a long-double fallback. Its CMake changes are a reference for our own build, not a dependency |
| The existing Gmsh WASM builds | 28.5 MB and 41.5 MB with OpenCASCADE; wasm64 + JSPI (no Safari) or OpenMP threads (no cross-origin isolation on GitHub Pages) |

### Recommendation (2026-12-23), NOT MEASURED

**No mesher is adopted, and nothing here is a measurement.** Voxels stay the plan of record. If the owner wants
boundary-fitted meshing measured, the candidates to take to a measured, owner-approved build task are:

1. **TetGen 1.6.3, first.** The smallest build route by far (three files, no dependency), it reads OFF and binary
   STL, and `-o2` gives the ten-node tetrahedra `core-141` would need. Against it: it is a constrained mesher, so
   the slivers above (down to 0.03°) and the 0.015 mm knife edge stay in the boundary it must respect, and how
   many tetrahedra that costs, or how often it fails, is unknown. Its licence is AGPL-3.0, with a source header that
   still says "non-commercial use", which the owner must accept or resolve with WIAS first.
2. **fTetWild, as the robustness comparison.** MPL-2.0 and built for bad input, but only through a GMP-free build
   (the `float-tetwild-wasm` fork shows one exists) whose numerics differ from the published method, and it outputs
   four-node tetrahedra, so the ten-node element needs mid-edge nodes added by us. With GMP kept, its licence leaves
   the allow-list.
3. **Gmsh, only if the size budget allows.** It is now the one candidate with an upstream-maintained Emscripten
   build, and it does `-order 2`, but both builds found are tens of megabytes with OpenCASCADE; a tet-only build
   without it has not been sized. GPL-2.0-or-later is the owner's decision.

**Decided 2026-12-24 (owner):** TetGen and Gmsh are not built, even to measure them. The parked `core-150` would measure
only the GMP-free fTetWild, and its downloads are not approved yet (Q275, Q276, Q288, Q290). The CSP is decided at
adoption (Q289).

What that measured task needs:

- **The owner's approval to download and run toolchains and third-party code** (the Emscripten SDK, or Docker), in a
  scratch folder, which auto mode blocked for this spike.
- **The licence decision per candidate** (`TODO/OWNER.md` already holds the TetGen and Gmsh questions; the TetGen
  header contradiction and GMP for fTetWild are new to them).
- **The measurements this spike could not take:** gzipped WASM size, cold-start time, mesh time and tetrahedron
  count per input above, failure rate on the near-degenerate inputs, and peak memory, in a worker in all three
  engines, single-threaded.
- **The CSP:** `'wasm-unsafe-eval'` in `script-src` (web and native), or proof on all three engines that the worker
  loads WASM without it, against the production build.
- **A worker:** the mesher runs inside the analysis worker, with the latest-only queue and cancellation the solver
  already has.
- **A ten-node tetrahedron element in `core-141`'s assembly**, and the plate-with-a-hole check (K_t = 3 within 5 %)
  from the task file.
- **The input files:** this bench's welded OFF, never an unwelded copy, and the `core-111` skin wedge fixed or
  stated.

## A lightened part as editable features (2026-12-24, `core-152`)

> Pocket figures in this section are from the arithmetic before `core-169` (2026-12-26): see "How far the pocket layout
> moves on tiny differences" below.

The owner decided (Q291) that a lightened part should come back as features a person can edit. This is the research; the
prototype is `bench/lighten-as-features.mjs`, and nothing in the app changed.

**Recommendation: go, in stages, with the mesh kept as the fallback.** Fitted pockets beat today's mesh on a block in five of seven
runs, at equal mass and with the kept faces exact. They fail when the block prints as it sits, with the load pushing down
the build direction, and printing as it sits is what the Analyse panel assumes today. The docs' L-shaped bracket lands on the tolerance, not
inside it. So the optimiser has to pass those cases before the tool changes. **It now does on those rows, but fragilely:** a block outside
them still fails. See "Straight cuts that hold when the part prints as it sits" (`core-154`).

### The three routes

| Route | What it lands | Verdict |
|---|---|---|
| (a) Keep the original's features, subtract pockets fitted to today's 3D layout | A sketch and a Subtract on the original. Kept faces exact, because nothing touches them | **The landing is right, the source is wrong.** The free layout is not made of straight cuts. Averaged along one axis and cut at equal mass, it fell in two on the long block and on the bracket, and hinged on the turn's block (20.1 MPa against the mesh's 4.2) |
| (b) Fit ribs and webs to the layout's skeleton, union them with the kept faces | New sketches for every rib; the original's features are gone | **Not prototyped.** It starts from the same free layout as (a), needs a skeleton and a joint wherever ribs meet, and throws away the original's history, which is what the owner asked to keep |
| (c) Hold the optimiser to one extrusion direction, then trace the outline | One closed outline, extruded | **The source is right.** Landed as (a)'s pockets it needs no new feature type |

**Prototyped: (c)'s optimiser with (a)'s landing.** The optimiser gives every cell in a column one density. The empty part of
that outline is traced into pockets in one `primitive.sketch`, turned by a `transform.rotate` if it is not along Z, and taken
from the original by one `boolean.subtract`. A body that is already an extrusion along the cut is optimised as a slab one cell
thick, so its cells can be 1 mm where today's are 2.29 mm. The bracket is not one, so it is cut along two axes at once, with a
cell's density the product of its two columns'.

### How it was measured

- **Equal mass:** the level at which the outline is traced is bisected until the evaluated body's volume is the stored mesh's,
  within 0.2 %. The level the optimiser itself would use is 0.5; the blocks needed 0.51 to 0.56, the bracket 0.65.
- **Like with like:** both bodies are cut on the same lattice, with the same loads and supports on the same faces, and solved
  by the shipped `solveStatic`. The mesh is the decimated surface `lighten_part` stores, not the cells it reports on.
- **Three stresses:** the peak anywhere; the peak at least 5 mm clear of the held and loaded faces; and the stress that 0.1 % of the
  volume is above. A clamped face makes a peak that grows without bound as the cells shrink, so the first is reported and the
  second is the one to judge by. All are at cell centres on stair-stepped surfaces, and a sloping rib has more steps than the
  mesh's grid-aligned faces.
- **Tolerance proposed:** peak clear of the clamps within 10 % of the mesh's at equal mass.
- PLA, 80 iterations, 3,000 design cells asked for (the thin bracket needed 5,600), 45° overhang, 40 % of the volume kept.

### Results

**Measured 2026-12-24, against the mesh as it landed before `core-153`** (2.29 mm cells on the block, faces up to 0.3 mm off).
"Measured again against the shipped mesh", below, has the same runs against today's.

Each cell is the mesh's figure, then the fitted part's. MPa and mm on the finest lattice (0.625 mm; 0.33 mm for the bracket).

| Case | Features (added), pockets / points | Mass g | Peak anywhere | Peak clear of clamps | Fitted against mesh, clear, by lattice | Stress 0.1 % is above | Moves mm | Overhang past 46°, mm² | Kept faces mm² |
|---|---|---|---|---|---|---|---|---|---|
| Block, as `ai-081`’s turn asks: 20 mm deep, printed on its front | 4 (+3), 3 / 36 | 17.93 → 17.91 | 4.2 → 3.1 | 4.1 → 2.7 | -41 %, -32 % | 3.9 → 2.7 | 0.18 → 0.04 | 1211 → 1185 | 0 → 3000 |
| Block, the long way: 60 mm out, printed on the held face | 4 (+3), 6 / 153 | 17.80 → 17.78 | 19.0 → 12.6 | 10.2 → 6.3 | -32 %, -38 % | 10.7 → 9.9 | 0.36 → 0.35 | 499 → 489 | 0 → 600 |
| The same, printed on its side | 4 (+3), 6 / 153 | 17.80 → 17.81 | 21.4 → 12.4 | 10.7 → 6.7 | -37 %, -37 % | 12.6 → 9.7 | 0.40 → 0.35 | 166 → 0 | 0 → 600 |
| The same, printed as it sits (+Z) | 4 (+3), 8 / 128 | 17.83 → 17.80 | 14.6 → 15.1 | 12.0 → 15.1 | 9 %, 26 % | 10.5 → 13.0 | 0.37 → 0.55 | 289 → 184 | 0 → 600 |
| The same block pushed out and down, printed on the held face | 4 (+3), 6 / 157 | 17.83 → 17.86 | 20.4 → 14.3 | 10.7 → 7.6 | -15 %, -28 % | 11.9 → 11.0 | 0.34 → 0.39 | 478 → 543 | 0 → 600 |
| The same push, printed on its side | 4 (+3), 7 / 161 | 17.82 → 17.83 | 22.8 → 13.3 | 11.5 → 7.2 | -27 %, -38 % | 13.0 → 10.2 | 0.40 → 0.33 | 207 → 0 | 0 → 600 |
| The same push, printed as it sits (+Z) | 4 (+3), 8 / 133 | 17.88 → 17.87 | 16.4 → 24.9 | 9.8 → 24.9 | 115 %, 155 % | 9.7 → 23.6 | 0.34 → 1.22 | 273 → 329 | 0 → 600 |
| L-shaped bracket, 20 N, cut along Y and Z, printed as it sits | 8 (+5), 4 / 61 | 2.74 → 2.74 | 23.4 → 25.1 | 23.4 → 25.1 | 10 %, 11 %, 7 % | 19.7 → 20.2 | 1.97 → 2.16 | 33 → 0 | 653 → 680 |

Lattices are 1 and 0.625 mm for the blocks, and 0.5, 0.4 and 0.33 mm for the bracket. The drawn block is 44.6 g with kept faces of 3,000
or 600 mm²; the bracket is 6.94 g with 680 mm².

- **What a person gets.** On the bracket: a six-point outline trims the plate, and a tapered window and two side notches lighten
  the arm. On the blocks, three to eight pockets in one sketch. With the largest pocket moved 0.5 mm in its sketch, every
  part evaluated again to a closed body with its kept faces unchanged.
- **Kept faces.** The fitted part's are the original's own. The mesh's are not: on this block they stand 0.12 to 0.30 mm off, because
  2.29 mm cells do not divide the box. That is a defect in the shipped tool, filed on its own. `core-153` has since
  fixed it: the cells are fitted to the box where a size fits (this block now gets 2.5 mm cells and weighs 17.6 g), and
  flat faces square to the axes are moved into the original's planes. The figures in this section are from before.
- **Printed as it sits is the weak case.** The overhang rule, held along the load, leaves grey pillars in the outline and joints
  pinched to a point. Straight down it is 26 % over the mesh; pushed sideways too it is two and a half times it. Twice the
  iterations left four pieces, and a smaller member size was worse (106 MPa). With the same push and the part on its side or on its held
  face, it beats the mesh.
- **On its side there is no overhang at all**, because the pockets are upright walls.
- **The bracket needs both axes.** Along Z alone it peaked at 37 MPa against 23, and along Y alone it came out in three pieces. Along both,
  a 1.5 mm member size (instead of the default 2.5) cut the arm off its loaded end.
- **Coarse cells do not work.** With one density a column on today's own 2.29 mm grid, the long block hinged (36 MPa).
- **The overhang is no better than the mesh's** when the part prints on its held or loaded face. Nearly all of it, in both, is flat
  ceiling: the overhang rule exempts the underside of a kept or loaded layer.
- **How stable the comparison is.** The peak anywhere mostly rises with a finer lattice, as a clamp's does. Clear of the
  clamps, two cases passed on the coarse lattice and failed on the finer one (9 % then 26 %, and 5 % then 20 % for the blind pocket below), and
  the bracket crosses 10 % and back. The check must use the finer one.
- **Is the mesh handicapped by its cells?** Partly. With 12,348 design cells instead of 3,042 (157 s instead of 49 s), the long block's mesh
  peaks at 7.5 MPa clear of the clamps, not 10.2. The fitted part is still 16 % under it, but moves 11 % more.
- **Time** (Apple M4 Pro, Node 24, a shared machine at load 5 to 8): mesh 35 to 49 s, slab 7 to 37 s, fitting under a second. The bracket took 110 s
  and 98 s. Under load 30 or more the same runs took up to three times as long. Not measured in a browser.

### Degenerate cases

| Case | What happened |
|---|---|
| A web thinner than two design cells (20 % kept) | Refused, rightly: the slab came out in two pieces. On the 2.29 mm grid it stayed in one piece but hinged, at nearly 700 MPa. The mesh managed 25.5 MPa |
| A cut that would break through a kept face (along Z, top kept) | The pocket stops blind at the kept layer, and all 1,800 mm² of kept face stay. Its peak clear of the clamps is 20 % over the mesh's (17.5 against 14.5 MPa), so it fails the tolerance, though its peak anywhere is lower |
| A cut with kept faces at both ends | Refused: it would be a closed cavity |
| A layout with no symmetry | The "pushed out and down" rows: two pass, one fails |
| A load on one corner | Refused along Y and Z. No straight cut can follow the twist, and the mesh carries it |

### Measured again against the shipped mesh (2026-12-25 UTC, `core-157`)

The bench now cuts, moves and decimates the mesh as `lighten_part` does since `core-153`. On the turn's block its `mesh` row is
the tool's own answer: 17.58 g, 2,304 cells of 2.5 mm, 4.33 MPa on those cells, every named face 0 mm from the original's
(before: 17.93 g, 3,042 cells of 2.29 mm, 2.78 MPa, 0.30 mm). The bracket's cells did not move, and its figures are unchanged
(its finest lattice is 1/3 mm, given as `--cells 0.5,0.4,0.3333333333333333`). The fitted parts are cut on the block's new cells too. Every figure in this table and the list under it was run
again; the two tables above and below, and the other bullets, were not.

| Case | Features (added), pockets / points | Mass g | Peak anywhere | Peak clear of clamps | Fitted against mesh, clear, by lattice | Stress 0.1 % is above | Moves mm | Overhang past 46°, mm² | Kept faces mm² |
|---|---|---|---|---|---|---|---|---|---|
| Block, as `ai-081`’s turn asks | 4 (+3), 3 / 38 | 17.58 → 17.60 | 7.8 → 3.1 | 6.1 → 2.7 | -49 %, -56 % | 5.1 → 2.6 | 0.11 → 0.04 | 1198 → 1197 | 2791 → 3000 |
| Block, the long way, printed on the held face | 4 (+3), 6 / 157 | 17.49 → 17.47 | 19.4 → 12.9 | 12.7 → 6.3 | -48 %, -50 % | 11.0 → 10.1 | 0.36 → 0.36 | 519 → 607 | 539 → 600 |
| The same, printed on its side | 4 (+3), 6 / 159 | 17.52 → 17.49 | 20.5 → 12.6 | 14.3 → 6.6 | -38 %, -54 % | 13.5 → 9.9 | 0.44 → 0.36 | 172 → 0 | 539 → 600 |
| The same, printed as it sits (+Z) | 4 (+3), 8 / 139 | 17.53 → 17.56 | 13.8 → 15.2 | 10.6 → 15.2 | 54 %, 43 % | 10.5 → 13.0 | 0.39 → 0.55 | 244 → 369 | 539 → 600 |
| Pushed out and down, printed on the held face | 4 (+3), 6 / 154 | 17.52 → 17.54 | 21.1 → 14.5 | 11.6 → 7.4 | -21 %, -36 % | 11.9 → 11.2 | 0.34 → 0.40 | 470 → 437 | 539 → 600 |
| The same push, printed on its side | 4 (+3), 7 / 170 | 17.52 → 17.51 | 21.8 → 13.4 | 12.2 → 7.4 | in two pieces, -40 % | 13.9 → 10.3 | 0.44 → 0.34 | 165 → 0 | 539 → 600 |
| The same push, printed as it sits (+Z) | 4 (+3), 8 / 137 | 17.59 → 17.60 | 16.9 → 26.0 | 10.0 → 26.0 | 102 %, 159 % | 9.8 → 24.6 | 0.36 → 1.30 | 262 → 299 | 539 → 600 |
| L-shaped bracket | 8 (+5), 4 / 61 | 2.74 → 2.74 | 23.4 → 25.1 | 23.4 → 25.1 | 10 %, 11 %, 7 % | 19.7 → 20.2 | 1.97 → 2.16 | 33 → 0 | 653 → 680 |

- **The verdict is the same.** Five of the seven block runs beat the mesh; the same two, printed as they sit, fail. The straight-down
  one fails by more (43 % on the finer lattice, was 26 %).
- **The mesh's kept faces are on the original's planes**, so its kept area is above 0. It is short of the whole face, by what is most
  likely the chamfer the surface leaves at each edge.
- **A new failure on the coarser lattice.** The side-printed pushed block's fitted part is in two pieces at 1 mm, and whole at 0.625 mm.
- **One density a column on the block's own cells** (the `pockets` route, without the thin slab) is worse on the 2.5 mm cells: on the
  turn's block it is 37.5 MPa at 0.625 mm, was 4.6, and in four pieces at 1 mm; printed on its side, the long block is 41.5 MPa, was
  12.2, and in two pieces at 1 mm. `core-154` should not rely on a 3D grid of this coarseness.
- **A web thinner than two cells:** the slab is still in two pieces, the whole-grid route is now in two or three (it was one, hinged),
  and the mesh is 38.2 MPa, was 25.5.
- **The blind pocket under a kept top:** its peak clear of the clamps is 7 % under the mesh's at 0.625 mm and 36 % over it at 1 mm
  (was 20 % over at the finer). With its largest pocket moved 0.5 mm the part no longer evaluated to a closed body (one open edge).
- **Refused as before:** the corner load along Y, and a cut with kept faces at both ends.

### How the tool should check and report

1. Evaluate the fitted records in a scratch document and cut **that body** afresh, not on the optimiser's cells. Here
   that took 0.625 mm, about 58,000 cells; the stress tool's default is 30,000.
2. Put the same supports and loads on it and run `solveStatic`. The mass, stress, margin and movement in the answer all come from
   that solve, **never the mesh's**, and the accuracy sentence says so.
3. Solve the mesh on the same lattice at the same mass, and accept the features only when their peak clear of the clamps is within 10 %.
4. **When the fit fails** (no usable axis, not one closed piece, or over 10 %), land today's mesh and say in one sentence why it is
   not editable. Refuse only when the mesh fails too, as now. A hinged fit is one closed solid, so only the solve catches it.

An edit makes the reported stress out of date. The answer should say to run the stress analysis again.

### What would come next, in order

1. Put the mesh's kept faces where the original's are. It matters whatever happens to the rest.
2. Ask in the Analyse panel which way the part prints. The tool already takes it; the panel always sends "as it sits".
3. The optimiser held to one cut axis, with a stop: if printing as it sits still fails, the work ends there.
4. The outline to sketch step, then the tool and panel.
5. Cuts along two axes, for brackets. Built by `core-156`: "Cuts along two axes", below.

### Weakest evidence, and what was not done

- Two shapes, one block held two ways and one bracket; one plastic; one target (plus one run at 20 %). No body with screw holes, a curved
  outline or an existing sketch was tried.
- Stress is on stair-stepped cells, at cell centres. Neither part was printed or broken.
- Route (b) was judged by reading, not by building it.
- The cure for pinched joints most often used, optimising a slightly thinned and a slightly thickened outline together (Wang,
  Lazarov & Sigmund, Struct. Multidisc. Optim. 43 (2011) 767–784), was not tried.
- The boolean left open edges at some trace levels when two axes' outlines met inside the part. The prototype moves one axis's pockets an
  eighth of a cell and retries nearby levels.

## Straight cuts that hold when the part prints as it sits (2026-12-24, `core-154`)

> Pocket figures in this section are from the arithmetic before `core-169` (2026-12-26): see "How far the pocket layout
> moves on tiny differences" below.

**The gate is met on the seven agreed rows, and it is fragile.** All seven block rows are within 10 % of the mesh with one setting. Against
the mesh `lighten_part` lands now (`core-157`'s baseline), the two that failed, printed as they sit, are 0 % (load straight down) and +3 % (the
same load pushed sideways too), where the prototype was at +43 % and +159 %; the other five are 20 to 71 % under the mesh. Against the mesh as it
was when the gate was set, they went from +26 % to -11 % and from +155 % to +3 %, and the other five were 11 to 57 % under. The optimiser
ships as `optimiseTopology` with a `cutAxis` (`src/core/analysis/topopt/cuts.js`). Nothing in the app calls it. What stands against it:

- **The only clean held-out block fails.** 65 × 20 × 40 mm, defined after the setting was frozen: 31 % over today's mesh, and 61 to 63 % over
  at 180 or 220 iterations instead of 200 (against the earlier mesh, 15 %, and 42 to 44 %). The prototype gave +4 % on it at the same
  settings on the earlier mesh.
- The other two held-out blocks (-3 % and -1 %) were seen while tuning, so they are not independent.
- The setting was chosen on two of the seven rows, after about fifty settings.
- On the 1 mm lattice the straight-down row is still over 10 % (+37 %; on the earlier mesh both were, +41 % and +16 %).
- The stress that 0.1 % of the volume is above is worse than the mesh's on both (13.0 against 10.5 MPa, 13.1 against 9.8), and both parts move
  more.
- Blocks only, one plastic, one target share of the volume. A slab took 52 s against the mesh's 33 s on a loaded machine. Not measured in a
  browser.

So this is not something to rely on without the check on each part, with the mesh as the fallback (steps 3 and 4 of "How the tool
should check and report"). The owner decided on 2026-12-25 (Q307) to build the rest on it, with that check, for every print direction:
`core-155` (below), `ai-086` and `core-156`.

### The seven rows, and three checks

Peak von Mises 5 mm clear of the clamps, MPa, on the 0.625 mm lattice at equal mass. Before is `core-152`'s prototype, after is
the shipped code. The mesh is the bench's baseline, 3,042 design cells of 2.289 mm, which is what `lighten_part` landed before `core-153`.

| Row | Mesh | Before | After | Before → after, against the mesh | After, on the 1 mm lattice |
|---|---|---|---|---|---|
| Turn's block, printed on its front | 4.05 | 2.74 | 1.75 | -32 % → -57 % | -55 % |
| Long way, on the held face | 10.21 | 6.28 | 6.94 | -38 % → -32 % | -28 % |
| Long way, on its side | 10.75 | 6.75 | 6.87 | -37 % → -36 % | -35 % |
| **Long way, as it sits** | 12.02 | 15.14 | 10.66 | **+26 % → -11 %** | +41 % |
| Pushed out and down, on the held face | 10.66 | 7.64 | 9.49 | -28 % → -11 % | -8 % |
| Pushed out and down, on its side | 11.54 | 7.18 | 7.32 | -38 % → -37 % | -22 % |
| **Pushed out and down, as it sits** | 9.76 | 24.92 | 10.06 | **+155 % → +3 %** | +16 % |
| Check: 70 × 20 × 35 mm, 150 N down, as it sits (2.500 mm cells) | 5.68 | 9.67 | 5.50 | +70 % → -3 % | +8 % |
| Check: 50 × 20 × 30 mm, pushed in and down, as it sits (2.000 mm cells) | 5.55 | 12.96 | 5.47 | +134 % → -1 % | +23 % |
| Check, first run after the setting was fixed: 65 × 20 × 40 mm, pushed out and down, as it sits (2.588 mm cells) | 5.60 | not run | 6.45 | **+15 %** | +47 % |

`node bench/lighten-as-features.mjs --routes slab --case <case> --build <x,y,z>`, one row a run: `block 0,-1,0`; `block-long` and
`askew` with `1,0,0`, `0,1,0` and `0,0,1`; `held-out`, `held-out-push` and `held-out-tall` with `0,0,1`.

The first two checks were seen while tuning but not used to choose; only the third is a clean test.

### Against the mesh the tool lands now

`core-153` moved `lighten_part` to cells fitted to the box (2.5 mm on the 60 × 20 × 30 mm block) and put its mesh on the kept planes.
`core-157` taught the bench the same; the table above was measured before it. These are the same rows with that change, the optimiser
untouched. Both sides move: the mesh, and the equal mass each pocket layout is fitted to. **This is the baseline the bench measures now.**

| Row | Mesh | Pockets | Against the mesh | On the 1 mm lattice |
|---|---|---|---|---|
| Turn's block, printed on its front | 6.08 | 1.76 | -71 % | -67 % |
| Long way, on the held face | 12.69 | 6.83 | -46 % | -45 % |
| Long way, on its side | 14.32 | 6.88 | -52 % | -38 % |
| **Long way, as it sits** | 10.60 | 10.57 | **0 %** | +37 % |
| Pushed out and down, on the held face | 11.57 | 9.21 | -20 % | -14 % |
| Pushed out and down, on its side | 12.23 | 7.29 | -40 % | -31 % |
| **Pushed out and down, as it sits** | 10.02 | 10.33 | **+3 %** | +7 % |
| Check, 70 × 20 × 35 mm, as it sits | 5.68 | 5.50 | -3 % | +8 % |
| Check, 50 × 20 × 30 mm, as it sits | 5.55 | 5.47 | -1 % | +23 % |
| **Clean check, 65 × 20 × 40 mm, as it sits** | 4.94 | 6.45 | **+31 %** | +62 % |

The gate still holds on the seven, at 180 and 220 iterations too for the two as they sit (+6 % and -2 %; 0 % and 0 %). Most of the gain
in the percentages is the mesh getting worse, not the pockets getting better. The clean check gets worse (+61 % at 180, +63 % at 220), and at 220
its layout hinges on the 1 mm lattice (about eight times the mesh's peak), which the 0.625 mm figure alone does not show. Both rows as they sit
still have a worse figure above 0.1 % of the volume (13.0 against 10.5 MPa, 13.1 against 9.8) and move more (0.57 against 0.39 mm, 0.42 against 0.36).

### The fit as shipped (2026-12-25 UTC, `core-155`)

`fitPockets` and `pocketRecords` (`src/core/analysis/topopt/pockets.js`) replace the prototype's fit on the bench's slab route.
There is one difference: outline points are placed where the level falls between two samples, not half way between them. The
prototype moved a straight edge an eighth of a cell at a time, so on a layout with long straight edges the volume could step over the
0.2 % band, and the fit would have been refused. With that switched off, the shipped function gives the prototype's points exactly on the
three rows below. The tables above are the prototype's fit. Both parts of each row have the same optimised layout and four features.

| Row | Pockets / points | Mass g | Clear peak, 0.625 mm | Clear peak, 1 mm |
|---|---|---|---|---|
| Long way, as it sits | 9 / 162 → 9 / 154 | 17.52 → 17.52 | 10.57 → 10.63 | 12.54 → 11.80 |
| Pushed out and down, as it sits | 12 / 188 → 12 / 188 | 17.57 → 17.61 | 10.33 → 10.11 | 10.42 → 10.63 |
| Long way, on its side | 6 / 202 → 6 / 202 | 17.49 → 17.55 | 6.88 → 6.83 | 6.45 → 6.42 |

Against the mesh on the 0.625 mm lattice that is 0 %, +1 % and -52 %. The other rows were not run again.

### What was wrong

Mostly not the outline. **The optimiser never settled.** With the usual move limit of 0.2, the overhang filter made it swing: every
step still hit the limit at the last iteration and the stiffness was still changing by a tenth. Solving the same equations exactly
instead of to 1e-4 moved one case from +26 % to -8 % and the other from +155 % to 2,668 %, so a single good figure meant nothing.
Each change below was therefore judged with its neighbouring settings.

| Tried, on the two failing cases (straight / oblique push, against the mesh) | Result |
|---|---|
| Robust formulation, outlines at 0.5 ± 0.1 | +164 % / in two pieces |
| Robust, 0.5 ± 0.2 | +49 % / +187 % |
| Overhang filter before the projection | hinged (over 50 times) / in two pieces |
| Both, ± 0.1 | +38 % / +173 % |
| Robust, with the outside of the block counted as empty; radius 2.5, 3.5 and 4.5 mm, ± 0.2 and 0.3 | +48 % to over 10 times / over 100 % |
| The same with the overhang filter first, 3.5 and 4.5 mm | over 5 times / over 8 times: the top chord went |
| **Steps of 0.05, 200 iterations** | -11 % / +11 % |
| The same: 300 iterations; steps of 0.03 | in two pieces, -18 % / -1 %, +10 % |
| Small steps with the robust formulation, ± 0.1; ± 0.2 with the padded edge | +11 %, +30 % / +95 %, +63 % |
| Small steps with the overhang filter first | hinged / in three pieces |
| Small steps with the padded edge | -15 % / over 14 times |
| Small steps, sharpness 32; radius 3 mm; longer hold before sharpening | -12 %, two pieces, -21 % / +160 %, +15 %, +3 % |
| Final penalty 4 or 5, 1 mm cells (7 settings) | -5 % to -16 % / +11 % to +26 % |
| 0.625 mm cells, penalty 3, 4 and 5 | -15 % to -26 % / +73 %, a loose cell, +5 % |
| 0.833 mm cells, penalty 4 or 5 (8 settings) | -24 % to +12 % / +4 % to +22 % |
| The same layouts, corners smoothed over 1.5 or 2 mm | -15 % to -29 % / 0 % to +23 %, and thin struts broke in 5 of 14 |
| **Stress weighed in, 0.833 mm, penalty 4** (weights 0.5, 1 and 2; power 8 and 12) | -2 % to -8 % / +3 % to +10 % |
| The same with penalty 3 | -13 % / +81 % |
| **Weight 0.5, sharpness 16 or 32, radius 2.3 to 2.7 mm, 200 or 240 iterations** (8 settings) | -3 % to -19 % / +2 % to +6 % |

What ships is the last row's middle: steps of 0.05, 200 iterations, a penalty climbing from 1 to 4, sharpness doubling to 32, a
2.5 mm radius, and the logarithm of a p-norm of the von Mises stress (Le et al., Struct. Multidisc. Optim. 41 (2010) 605–620) at half
the weight of the compliance's. The robust formulation does not ship: it made every one of these cases worse.

### What it takes and refuses

The body is given in cells of about 0.83 mm, and one layer of them is solved with a direct factor. The solution carries the
outline: a density, a kept flag and an inside flag for each column. It refuses, each with its own sentence, a body that is not an extrusion
along the axis, a kept face across one end or both, a load or support that does not reach all the way along, a load that pushes along the axis,
and a target the kept layers already pass. Without `cutAxis` every result is bit-identical to before.

One kept end is refused too, though the prototype cut blind pockets there: that case was 20 % over the mesh, and a slab cannot hold one.

### How stable it is

Peak against the mesh, 0.625 mm lattice, shipped code, only the length of the run changed (`--slab-iterations`):

| Row | 180 | 200 (shipped) | 220 |
|---|---|---|---|
| Long way, as it sits | -7 % | -11 % | -13 % |
| Pushed out and down, as it sits | +1 % | +3 % | +2 % |
| Check, 70 × 20 × 35 mm | -1 % | -3 % | -2 % |
| Check, 50 × 20 × 30 mm | 0 % | -1 % | +7 % |
| **Check, 65 × 20 × 40 mm (the clean one)** | **+42 %** | **+15 %** | **+44 %** |

The prototype, with the same settings and only its rounding different, gave +4 % on that last block, so a layout can still jump between two
near-equal ones. Its peak sits by the top corner of the held face, 6 mm from the clamp, over the first pocket. It was not tuned
against: it is the only clean check there is.

### Weakest evidence

- **On the 1 mm lattice both failing rows are still over** (+41 % and +16 %). The finer lattice is the one this record chose to judge by, but
  a peak that depends that much on the lattice is partly stair steps.
- **The stress that 0.1 % of the volume is above is worse than the mesh's** in both rows printed as it sits (12.9 against 10.5 MPa, 12.4 against
  9.7), and both move more (0.56 against 0.37 mm, 0.41 against 0.34). Only the peak passes.
- **The baseline decides the figures.** The same layouts read 15 % or 31 % over on the clean check, depending on which mesh they are held to.
- The settings were chosen on two of the seven rows, after some fifty runs. Blocks only, one plastic, one target.
- **Time:** 52 s for a slab of 2,592 cells against 33 s for the mesh (Apple M4 Pro, load 9 to 15), so slower than the mesh. Factoring is
  the largest part. Not measured in a browser.

## Lighten lands pockets (2026-12-25 UTC, `ai-086`)

> Pocket figures in this section are from the arithmetic before `core-169` (2026-12-26): see "How far the pocket layout
> moves on tiny differences" below.

`lighten_part` and **Analyse → Lighten** make the mesh as before, then look for straight pockets in the same worker
(`core/analysis/topopt/asPockets.js`, the gate in `pocketsGate.js`): the layout on 0.83 mm cells, the pocket fit, then the
fitted part cut afresh into about 60,000 cells and solved, and the stored mesh solved on the same cells. The pockets land
when their peak, 5 mm clear of the held and loaded faces, is at most 10 % over the mesh's. Otherwise the mesh lands with
the reason. The limit for the whole run is 300 s.

Measured in Chromium, production build, one laptop, one run each, machine load 5 to 19 for the last column. "Mesh
only" is the wait before `ai-086`, when there was only the mesh stage; "`ai-086`" had Jacobi in every solve. The peaks
are those of the `perf-013` build ("A faster static solve", below), before `core-167`; what `core-167` changed follows the
table. Since `perf-014` the waits are shorter again: "The optimiser's own solves", below.

| Part, print direction | Lands | Peak MPa, pockets / mesh | Mesh only, s | `ai-086`, s | Now, s | Both checks now, s |
|---|---|---|---|---|---|---|
| block, as it sits | 3 pockets | 2.03 / 6.66 | 23-36 (three directions) | 129.5 | 45.9 (38.8 at load 3.4) | 6.0 |
| block-y | 3 pockets | 1.89 / 6.30 | same range | 131.8 | 44.2 | 5.1 |
| block-x | 3 pockets | 1.65 / 12.31 | same range | 142.2 | 52.5 | 5.4 |
| long-y | 6 pockets | 6.86 / 14.26 | 19-26 (three directions) | 181.4 | 103.6 | 4.2 |
| long-x | 6 pockets | 6.86 / 12.25 | same range | 191.9 | 93.0 | 4.5 |
| long-z, as it sits | mesh, 18 % over | 12.5 / 10.6 | same range | 178.3 | 94.5 | 5.1 |
| pull | 5 pockets | 12.78 / 19.15 | 32 | 190.1 | 131.1 | 4.6 |
| slab | mesh, layout in 2 pieces | - | 128 | 149.1 | 166.0 (load 14; no check runs) | - |
| slab-edge | 6 pockets (with `ai-086`: mesh, out of time) | 30.75 / 36.63 | 135 | 298.3 | 247.5 | 10.8 |
| bracket | mesh, layout in 2 pieces | - | 45 | 48.8 | 48.2 | - |

### The size of the load (`core-167`, 2026-12-25)

A linear analysis lays out the same shape at any load, and Lighten did not. The cause was rounding, not a fixed
constant: loads of 1, 2 and 1024 N matched bit for bit at every step once scaled, while 100 N and 1 N started about 1
part in 10¹² apart and ended about 1 in 100 apart in the pocket layout. The optimiser, the fit and the gate now run with
the loads divided by their largest component, each rounded to a multiple of 2⁻³² (`core/analysis/topopt/unitLoads.js`),
and every stress, movement and compliance is multiplied back. The 10 % gate and the optimiser's settings are unchanged.

The 60 × 20 × 30 mm block held at one end with that face kept, loaded down at the other, 40 %, PLA, as it sits, in the
built app on one laptop. Each cell is the result, the pockets' stress over the mesh's where pockets were judged:

| Browser | Build | 100 N | 222 N | 300 N |
|---|---|---|---|---|
| Chromium | before | mesh, 12 % over | 10 pockets, 3.1 % | mesh, 14 % over |
| Chromium | after | 10 pockets, 1.9 % | 10 pockets, 1.9 % | 10 pockets, 1.9 % |
| WebKit | before | mesh, 18 % over | 10 pockets | 10 pockets |
| WebKit | after | 10 pockets, 2.8 % | 10 pockets, 2.8 % | 10 pockets, 2.8 % |
| Firefox | after | 8 pockets, 8.3 % | 8 pockets, 8.3 % | 8 pockets, 8.3 % |

After the change the peak stress is in ratio to the load in each browser. Browsers still differ from one another, and
Firefox sits near the gate; the layout remains very sensitive to any small difference, and a finding is filed for that.

Cases of the table above, measured again in Chromium at 222 N: block and block-y 3 pockets, long-x and long-y 6, all with
the peaks above to within 1 % (long-x's mesh is 12.1 MPa for 12.25); **long-z, as it sits, now lands 10 pockets** (10.8
against 10.6 MPa) where it gave a mesh, 18 % over; the bracket still gets a mesh. block-x, pull, slab and slab-edge were
not measured again, because their definitions were in a session scratch folder.

**One part lost its pockets in Node, not in the app.** A held-out block (50 × 20 × 30 mm, 222 N pushed out and down) got
9 pockets before and now gets the mesh in Node: the fit's nearest volume is 0.25 % off where 0.2 % is allowed. In the
built app it still lands: 8 pockets in Chromium, 9 in WebKit and Firefox. Six other rounding steps would have landed it
in Node; the step was fixed before any result and was not changed to rescue one part. A finding is filed, and closed in
"The volume that steps past the target" below (`core-170`).

Features land in 7 of these 10 test cases (6 with `ai-086`), which are not a sample of real use. The Chromium tab used
392-626 MB across the runs of the current build (540-600 MB was recorded with `ai-086`). Full-size in Firefox and
WebKit only the block was timed (below). Not measured: any phone, any larger part.

### The volume that steps past the target (`core-170`, 2026-12-26)

**Cause.** A pocket is cut only once it reaches 5.76 mm² (`MIN_POCKET_MM2`), so it arrives all at once: 0.6-0.7 % of the
volume on 50-60 mm blocks and about 2 % on 30 × 15 × 15 mm, against a window of ±0.2 %. On the 16 layouts traced step
by step, every step wider than the window was a new pocket. With the code unchanged, 101 of 4,961 fits (133 optimiser
layouts, each at 41 targets within ±2 %) were refused for `volume`, 1 of the 133 at its own target.

**Rule, written before any candidate was run** (amended once, before candidates ran on the added parts, to take in
small parts): every fit that lands today is identical; `volume` refusals fall by three quarters or more, with at most 1
in 10 of the rescued moving to another refusal; the volume stays the body's own and within 0.2 % (a wider bound only if
it moves the judged stress under 0.5 %); under twice the slowest refusal's time; rescued bodies' peak at most 5 % over
neighbouring fits, at the median; then one confirmation on parts kept aside.

| Candidate | `volume` refusals rescued | Verdict |
|---|---|---|
| Accept the nearest within 0.25 / 0.3 / 0.5 / 1 % | 8 / 21 / 59 / 95 of 101 | Rejected. Stress goes about with volume squared, so only 0.25 % is fair to the gate, and it rescues 8 |
| Finer simplify tolerance | 19 of 39 mid-size, 18 of 49 small | Rejected |
| Hold the number of pockets | 26 of 39 mid-size | Rejected: when two pockets merge, the new one gets in |
| **Leave out any pocket that was not there at the held level** | **95 of 101** | **Kept** |

The search runs only where the fit used to refuse: it raises the level from the last one that left too much, so the
pockets there were widen slightly. The other 6 become `pieces`, all one part that is in pieces at nearly every target.
No constant changed.

**Measured.** 4,787 fits that landed before are identical. 13 rescued fits solved: peak stress +1.4 % over their
neighbours at the median (-1.6 to +8.8 %). The slowest affected fit went from 1,013 to 1,280 ms. On the parts kept
aside, run once, 1,656 of 1,681 fits are identical and 2 of 2 refusals were rescued, both from one layout, so that
confirmation is thin.

**It rarely changes the final answer.** A rescued fit still meets the 10 % stress gate. The reproducer (30 × 15 × 15 mm
PLA, held and kept at -X, (-60, 0, 180) N on +X, 50 %, as it sits: 3,334 mm³ wanted, 3,316 nearest, 0.54 % off) now
passes the fit and is refused by the gate, 15.6 % over the mesh, so it still gets the mesh, with a truer reason and
about 4 s later (12.3 to 16.8 s in Node). Of rescued cases held to their meshes (targets moved up to 2 % off the part's
own), all 7 distinct larger layouts pass the gate (-25 to +5.8 %) and all 4 small ones fail it (+15 to +276 %).
`held-out-push`, the part that started this, is the same before and after (8 pockets, 2.47 % under the mesh).

### The landed mesh's stress (`core-175`, 2026-12-26)

The mesh that landed showed the peak, margin and movement solved on the optimiser's own cells (1.0 to 2.5 mm on the
cases below), which reads low. The search for pockets already solved the same mesh on about 60,000 cells to judge the
pockets, and did not show it. Measured in Node, one run each, on a shared laptop. "Coarse" is what was shown, "fine" the
same stored mesh cut afresh; moves are the largest movement. Margin is PLA's strength across the layers over the peak.

| Case | Coarse: cell mm, MPa, margin, moves mm | Fine: cell mm (cells), MPa, margin, moves mm | Fine / coarse | Solve, s |
|---|---|---|---|---|
| block † | 2.5, 3.66, 9.99, 0.071 | 0.625 (58,445), 7.14, 5.13, 0.072 | 1.95 | 1.8 |
| block-y | 2.5, 4.31, 8.50, 0.101 | 0.625 (58,492), 7.79, 4.70, 0.107 | 1.81 | 2.9 |
| block-x | 2.5, 4.78, 7.65, 0.067 | 0.625 (58,453), 14.96, 2.45, 0.076 | 3.13 | 2.6 |
| long-z † | 2.5, 8.06, 4.54, 0.351 | 0.625 (57,935), 14.24, 2.57, 0.380 | 1.77 | 2.1 |
| long-y | 2.5, 9.60, 3.82, 0.382 | 0.625 (57,755), 20.45, 1.79, 0.433 | 2.13 | 3.3 |
| long-x | 2.5, 7.62, 4.80, 0.323 | 0.556 (82,307), 21.82, 1.68, 0.355 | 2.86 | 5.1 |
| slab | 2.5, 13.37, 2.74, 6.37 | 0.833 (49,077), 20.39, 1.80, 6.70 | 1.53 | 1.8 |
| slab-edge † | 2.5, 36.41, 1.01, 2.75 | 0.714 (77,079), 81.33, 0.45, 2.87 | 2.23 | 3.2 |
| pull † | 2.0, 10.44, 3.51, 0.261 | 0.5 (75,871), 17.57, 2.08, 0.272 | 1.68 | 2.2 |
| bracket (`gallows`) | 2.22, 17.23, 2.12, 3.40 | 0.588 (61,731), 31.60, 1.16, 3.83 | 1.83 | 3.3 |
| docs' bracket, -Z on the bed † | 1.0, 15.73, 2.33, 1.88 | 0.333 (59,772), 23.3, 1.57, 1.97 | 1.48 | 2.2 |
| docs' bracket, -X on the bed † | 1.0, 10.55, 3.47, 1.51 | 0.333 (60,084), 17.11, 2.14, 1.57 | 1.62 | 2.6 |

Rows marked † are as measured after `core-185` (below), which moved the fine figures; the others are from before it. The
docs' bracket rows were read again in the built app (Chromium and WebKit), the other four marked rows in Node.

**Chosen.** The search does the mesh's solve first (the worker's phase `mesh`, cancellable and inside the 300 s), reuses
it when the pockets are judged on the same cells, and the landed mesh shows its peak, margin, place and movement,
however the search ends. **Use the mesh now** is offered once the figure is known, about 2 to 6 s later than before, and
then answers at once with the number that waiting would give. When the fine solve cannot be made, or time ends during
it, the coarse figure stands with a caution (in `stress.caution`, the summary, the accuracy statement and the panel's
note) that it reads low and the margin too high.

| Rejected | Why |
|---|---|
| Solve on the finer cells after the press | Makes the person who chose not to wait wait |
| Only say that the figure reads low | A margin can be wrong by 3 times |

**Cost.** One extra mesh solve when the pockets are judged on other cells (block, block-y, block-x, long-x, slab-edge
and `gallows` solve again; long-y, pull and the docs' bracket reuse it). Timed back to back in Node, block went from
16.5 and 17.2 s to 18.3 and 18.3 s, and slab from 25.6 to 25.7 s (one pair). Pocket results are unchanged on all 12
problems. Nothing was timed on a phone.

**Limits.** The fine peak still varies with the cell size across the allowed sizes: long-x 16.6 to 21.8 MPa, long-z 12.1
to 14.6, block-x 12.3 to 15.1. On long-x, long-y, long-z and slab-edge the peak is about 0.3 mm from the held face, so
partly the clamp's own.

**Both peaks are said (`core-186`, 2026-12-27).** A landed mesh also gives the highest stress 5 mm or more from every
held and loaded face, from the same solve, when it is lower than the peak (`clearLine` in `src/ai/analysisCard.js`). The
margin and its warning stay on the peak. The lower figure is **not** reliably steadier, so nothing says it is. The same
stored meshes solved in Node on every cell size the check allows, after `core-185`, lowest to highest, MPa:

| Case | Peak, whole part | 5 mm clear |
|---|---|---|
| long-x | 16.3 to 21.2 | 10.9 to 13.2 |
| long-y | 17.5 to 20.6 | 12.3 to 13.6 |
| long-z | 12.5 to 15.0 | 10.7 to 12.7 |
| slab-edge | 79.3 to 81.3 | 37.1 to 38.8 |
| block-y | 8.0 to 9.1 | 6.3 to 6.6 |
| block | 6.7 to 7.3 | 6.6 to 7.1 |
| block-x, pull, slab, `gallows` | the same figure both ways | |

Where the peak is already clear of the faces the two are one figure. Editable pockets still show only the whole-part peak
on the card (their accuracy statement has both).

### The load keeps its line of action (`core-185`, 2026-12-27)

**Fault.** The `pull` case's mesh moved 0.26 mm on the optimiser's 2.0 mm cells and 0.75 mm on the check's 0.5 mm cells.
Every other case measured differed by 1.04 to 1.14 times.

**Cause.** `extract.js` splits every cube along the same diagonal, so on the stored mesh two of the four edges round a
face are bevelled and two are square. What is left of the loaded face is off the middle, by up to a quarter of an
optimiser cell each way. The fine check spread the force over that remainder, so a straight pull was applied off the
bar's axis and bent it. The 2 mm cells do not see the bevel.

**Evidence.** The two suspects crossed at 0.5 mm, in Node. Largest movement, mm:

| Shape solved | Load centred | Load off the middle |
|---|---|---|
| The stored mesh | 0.2715 | 0.7504 |
| The optimiser's own cells, subdivided | 0.2747 | 0.8969 |

A hand estimate of the sideways bend is about 0.47 mm; the solve gives 0.49. Ruled out: a thin member thickened by the
coarse cells, dropped crumbs, a wrong total force, a bad solve.

**Fix.** A load in Lighten's checks of the mesh and the pockets acts through the middle of the original's face:
`distributeForce` takes a point and leans the shares of the face linearly towards it, and leaves them alone when that
would make part of the face pull the other way. The optimiser, the strength, thermal and modal solves give no point and
are unchanged. **Stress analysis** gives one on a lightened mesh since `core-202`, below.

**What moved.** Node, one run each, on the same stored meshes. Largest movement on the fine cells, its ratio to the coarse
one, and the mesh's peak:

| Case | Moves, mm, before → after | Fine / coarse | Peak MPa |
|---|---|---|---|
| pull | 0.7504 → 0.2722 | 2.88 → 1.04 | 19.15 → 17.57 |
| long-z | 0.3858 → 0.3803 | 1.10 → 1.08 | 13.76 → 14.24 |
| slab-edge | 2.939 → 2.865 | 1.07 → 1.04 | 79.85 → 81.33 |
| corner | 1.622 → 1.588 | 1.06 → 1.04 | 17.59 → 17.53 |
| held-out-push | 0.1458 → 0.1466 | 1.02 → 1.03 | 8.14 → 8.13 |
| held-out | 0.2409 → 0.2335 | 1.10 → 1.07 | 9.50 → 9.82 |
| held-out-tall | 0.1642 → 0.1694 | 1.04 → 1.07 | 7.96 → 7.99 |
| post | 0.2446 → 0.2439 | 1.10 → 1.09 | 13.92 → 13.73 |
| block | 0.0755 → 0.0723 | 1.06 → 1.01 | 7.31 → 7.14 |
| block-55 | 0.2716 → 0.2698 | 1.00 → 1.00 | 9.42 → 9.60 |
| slab-90 | 1.438 → 1.408 | 1.07 → 1.05 | 47.32 → 48.03 |
| push-45 | 0.1348 → 0.1364 | 1.05 → 1.07 | 9.36 → 9.77 |
| corner-55 | 2.071 → 2.021 | 1.07 → 1.04 | 20.55 → 20.52 |
| side-50 | 0.0810 → 0.0806 | 1.02 → 1.02 | 4.55 → 4.64 |

These are the parts of `bench/lighten-spread.mjs`. On ten of them a full search for pockets gave the same verdicts, pocket
counts and pocket figures as before; corner, post, corner-55 and side-50 were not searched again. Only the mesh peak the
pockets are judged against moved, so the 10 % limit had been too lenient on some (slab-90 27.83 → 25.08 MPa on that
lattice, pull 19.15 → 17.57). A part near the limit could now get the other verdict.

Mesh peaks quoted elsewhere in this file predate the fix, among them the 19.15 and 19.17 MPa of `pull` in the `ai-086` and
`perf-014` tables. The shape itself is still lopsided (`core-201`).

### Stress analysis on a landed mesh (`core-202`, 2026-12-28)

**Fault.** `analyse_stress` (**Analyse → Stress analysis**) still loaded the whole of what was left of the face on a
landed mesh, so it moved the `pull` mesh 2.6 times as far as Lighten had worked out, on the same body.

**Fix.** When a mesh lands, Lighten saves the middle of the original's flat face on each side that is loaded or kept, in
the optional `faceMiddlesMm` of the part's `import.mesh` params (`docs/decisions/mesh-import.md`). Where the body is
still that mesh, moved, turned, resized or mirrored, `analyse_stress` puts a load on a side through that point, says so
in **Assumptions**, and uses the same points in the hand-formula cross-check (`core/analysis/loadLine.js`). A body that
was cut, joined or grouped, and a face no longer square to a world axis, get no point.

The `pull` mesh (80 x 30 x 10 mm, held at -X, 200 lbf along +X, keep 40 %), Node:

| Cells asked for | Largest movement, mm, before → after | Peak MPa |
|---|---|---|
| 10,000 | 0.646 → 0.298 | 14.5 → 14.0 |
| default | 0.704 → 0.267 | 17.2 → 15.2 |
| 100,000 | 0.886 → 0.260 | 21.3 → 17.9 |

Lighten's own figure is 0.261 mm. On the 13 other parts of `bench/lighten-spread.mjs`, lightened, movement changes by at
most 5.4 % and peak by at most 2.6 % at the default cells. The hand-formula figure of the cross-check changes far more on
some of them, since it reads the two ends from the same points: `block-55` 128.3 to 12.1 MPa and `long-z` 34.2 to
16.7 MPa, against peaks near 9 and 11 MPa; `post` went the other way, 24.2 to 29.1 against 12.6. 32 cases on other bodies and on lightened meshes saved without
the field are identical before and after. In the built app (Chromium and WebKit) the panel gave 15.2 MPa, and 17.2 MPa
on a project saved by the build before.

**Options that lost.**

| Option | Why not |
|---|---|
| The load through the middle of the body's box on that side | Changes ordinary bodies: a bar with a notched end went from 1.90 to 2.99 MPa |
| Fix the lopsided bevels at the source (`core-201`, parked) | Would settle most of the difference but not all (0.541 mm at 10,000 cells), and changes every mesh |
| Read the original from the document | The mesh held no link to it, and the original may have been edited or deleted since |

**Limits.** A mesh landed before this change has no saved point and keeps the old answer until it is lightened again.
Vibration still reads what is left of the face, and Strength check did too until `core-214`, below.

### Strength check on a landed mesh (`core-214`, 2026-12-28)

**Fault.** The panel's **Strength check** read a member's ends off the middle of what is left of them, so the `pull` mesh
under a straight 200 lbf pull read 48.9 MPa at an inside corner, where the plain bar is refused as not bending.

**Rule.** Where `faceMiddlesMm` gives a middle for **both** ends (the held side and the one across from it, or the two
supports of a beam), those are the held and loaded points (`endPointsOf` and `beamPointsOf`, `core/analysis/sidePoint.js`).
With one alone, or none, both ends are read off the body (since `core-215`, the middle of each end face by area, not by
its corners): one right end and one wrong one can tilt the line more than two wrong ones. A beam whose saved load line misses the body is read off the body too. Lighten saves a middle
for loaded and kept faces only. The Assistant's `check_strength` takes points from its caller and is not changed.

**Figures**, Node. The `pull` mesh, cantilever held at -X, 200 lbf:

| Load | Strength check before → after, MPa | Full stress analysis, MPa |
|---|---|---|
| +X, a straight pull | 48.9 → refused, as the plain bar is | |
| -Z | 653 → 420 | 475 |
| +Y (-Y in the full analysis) | 582 → 612 | 490 |

On the block-shaped parts of `bench/lighten-spread.mjs`, lightened, a straight pull is refused on all 11, as on their
plain blocks, and a sideways load is nearer the full analysis in 14 of 18 cases. On the parts that are not straight bars
(`corner`, `corner-55`, `post`) it was farther from it in 6 of 6, and the two corners read lower than before (`corner-55`
-Y: 79 → 27 MPa, against 312). Those are `core-214`'s figures; `core-215`, below, moved them. The user page says to use
Stress analysis for such a part.

**Why both ends.** With one saved end used alone, `long-z`'s pull went from 25.1 to 90.2 MPa and its -Y from 163 to 2,276
(measured before `core-215`, not repeated).

**Cost.** Once per check: about 2 ms for a usual mesh, 10 to 16 ms at 12,500 triangles, 58 to 78 ms at 80,000, and
0.03 ms for an ordinary body.

**Limits.** A mesh with one end saved, or landed before `core-202`, can still read a straight pull as bending (what each
reads since `core-215` is below). Beams and
columns take the saved points too; the beam figures have no independent reference.

### Strength check on a member that is a little off its axis, or has a narrow weak place (`core-215`, 2026-12-28)

**Faults.** The panel and `check_strength` cut sections along the line from the held point to the load. (1) With that
line tilted at all (one rounded end corner is enough), the first cut ran out through the held end, held half of it and
was read as an inside corner: too high, with no message. (2) A groove, notch or cross hole narrower than the gap between
two stations (about length / 24) was never cut: too low, with no message. (3) `sectionOf` could lose a corner of a
section when a cut passed very close to it (`cleanLoop`).

**Rule** (`core/analysis/loadCases.js`, `sidePoint.js`, `sectionProfile.js`).
- The middle of an end is by area of the flat face there. An edge or a point has none, and keeps the corners' middle.
- A tilted cut near a flat end is moved in to where it clears the end and keeps the larger moment. The member is also
  cut parallel to that end, and the worst of both sets is the answer. A round tip, an edge, or a line more than 45 degrees
  off every end face is handled as before.
- The whole member is read at every corner of the body along it, and a place weaker than both neighbouring stations by
  more than 2 % is cut too. It can only raise an answer. `beam` and `column` do the same; `snap_fit` reads one root
  section and does not search.

**Figures.** 80 x 30 x 10 mm bar, held at -X, 200 lbf at +X, Node:

| Body | Sideways +Y, MPa | Down -Z | Straight pull +X |
|---|---|---|---|
| Plain bar | 47.4 | 142.3 | refused |
| One end corner rounded r 2, before → after | 471 → 47.5 | 285 → 142.4 | 36.7 → 3.6 |

The 3.6 MPa is real: the middle of that end is about 1 mm off the bar's axis. In the built app (Chromium, Firefox and
WebKit at 1440 x 900, Chromium at 820 x 1180 and 390 x 844, all the same) the rounded bar went from 560, 285 and 24.5
to 47.5, 142 and 3.56.

A groove 2 mm wide and 5 mm deep, 5 mm from the held end, load down: 142.3 MPa before, the same as with no groove;
1,594 after. The plain hand formula at the groove is 541, and the inside-corner factor (2.95) that wide grooves already
got makes the rest. In the app, 142 became 1590. A 3 mm cross hole 5 mm from the held end, load sideways, went from
47.4 to 63.5 in the app, the hand figure.

A shallow L bracket (40 x 20 x 4 mm arm, 4 x 20 x 12 mm plate, held at the plate) went from 1050 to 1620 MPa under a
load down: the step is now read as 12 to 4 mm, its real depths, where a slanted cut had smeared it to 9.48 to 4.01.

**Sweeps.** 26,249 random bars (plain, stepped, grooved, notched, drilled, some with a rounded or bevelled end corner)
against cuts 0.15 mm apart: 1,700 were below 0.98 of the hand figure before, 24 after. 23 of the 24 are grooves cut at
an angle across the bar, the lowest 0.78; the other is 0.977. 4,000 other bars: 140 below 0.98 before, none after, the
lowest 0.990. Beams and columns with slots and ring grooves: none low (up to 202 of about 250 before).

**Rejected.** The area middle alone: a bar with a slot in its end went from the right 47.4 MPa to 560. Stopping at the
moved cuts and the parallel set, with no search between stations: the narrow groove above was still not seen.

**Cost.** Once per check: under 1 ms for an ordinary body, 25 to 36 ms at 2,316 triangles, 0.18 to 0.23 s for a
9,360-triangle mesh, 0.2 to 0.41 s when it is tilted.

**Limits.**
- A part that is not straight can read low, since the hand formula has no twist and no factor for a bend: a Z-shaped
  joggle loaded sideways 75.8 MPa where the full analysis gives 111, a bracket 13.5 for 16.1, a wedge 17.8 for 21.2
  (145.8, 25.0 and 35.6 before). No section is missed.
- A groove cut at an angle across the bar can read low (above).
- A tapered column reads up to 6 % low on area and 11.5 % low on the weakest I, as before.
- A place narrower than 0.05 mm, or length / 2000, can be passed over, and the corners of a narrow rib or collar are not
  read.
- A held end with rounded corners reads high (r 2: 101 MPa for 47). Holes get no concentration factor, which the reply
  already says.
- **Lightened meshes.** With both ends' middles the `pull` mesh is unchanged (420 MPa for -Z, 612 for +Y, the pull
  refused). With one end saved the results are mixed: some are now below the full analysis and one is over three times
  above it (598 MPa for 174). `slab-edge` and `slab-90` under -Z read well below it (31 for 79, 39 for 82), no lower
  than before.
- **Lightened parts that are not straight bars**, both ends' middles saved, cantilever at 200 lbf, Strength check as
  `core-214` left it → now, against the full analysis on 40,000 cells, MPa:

  | Mesh | Pull | First sideways load | Second sideways load |
  |---|---|---|---|
  | `corner` | 81 → 101 (1,221) | -Y 18 → 19 (390) | -Z 50 → 88 (106) |
  | `corner-55` | 45 → 97 (358) | -Y 27 → 28 (286) | -Z 83 → 127 (111) |
  | `post` | 87 → 83 (30) | -X 172 → 103 (76) | -Y 181 → 243 (108) |

  Five of the six sideways figures are nearer the full analysis than before and `post` -Y is farther. The two corners
  still read many times too low: use Stress analysis.

## A faster static solve

2026-12-25 UTC, `perf-013`. Every static solve is now conjugate gradient preconditioned by geometric multigrid
(`core/analysis/fem/multigrid.js`): Galerkin coarse levels, damped Jacobi on the mesh's own cells, Gauss-Seidel on the
coarser ones and LDLᵀ on the coarsest. The tolerance is still 1e-8 on the true residual. If the set-up fails, or the
solve has not converged in 300 iterations, Jacobi carries on; `preconditioner: 'jacobi'` asks for it outright.

A 60 × 30 × 20 mm block with round holes, 77,184 cells, 287,793 unknowns, one run each
(`bench/analysis-solve.mjs --preconditioners chromium`):

| Browser (load) | Method | Iterations | Set-up | Solve | Holds |
|---|---|---|---|---|---|
| Chromium (4) | multigrid | 43 | 0.38 s | 3.38 s | 32 MiB |
| | Jacobi (before) | 1,152 | 0 | 26.14 s | about 0 |
| | LDLᵀ, cap lifted (load 2.6 to 4.8) | 1 | 227.15 s | 0.47 s | 1,856 MiB |
| Firefox (3.9) | multigrid / Jacobi | 43 / 1,152 | 0.49 s / 0 | 6.56 / 55.02 s | 32 MiB / about 0 |
| WebKit (2.8) | multigrid / Jacobi | 43 / 1,152 | 0.33 s / 0 | 2.60 / 20.88 s | 32 MiB / about 0 |

**Why not the LDLᵀ.** `perf-011` and `perf-012` built one, and here it needs 227 s to set up and holds 1,856 MiB, far
over its 512 MiB cap. One load case cannot pay that back.

**The optimiser's starting solve stays on Jacobi** (`topopt/simp.js`). The iteration that follows is sensitive to it: a
difference of about 1e-7 in that solve changed layouts. Its grids are small, so the solve it was tuned with stays.

**A layout that cannot finish is given up early** (`topopt/asPockets.js`): when the pace of its own steps shows that
even the fewest it can settle in would pass the time limit, the mesh lands with the time reason. It triggers on none of
the ten cases above on this laptop. It was tested in Node on long-z with a shortened limit: with 19 s left it stopped at
10.6 s, with 49 s left at 42.8 s, and with 104 s left it ran to its normal verdict. It can wrongly stop a run if the
machine was only briefly busy.

**Lighten, end to end** (the table in "Lighten lands pockets"). The block, old and new builds back to back in Chromium:
138.4 and 144.1 s before, 45.9, 46.5 and 40.5 s after. In Firefox 258.3 became 72.5 s, in WebKit 147.9 became 32.8 s.
With these builds a block was still slower than the 23-36 s it took before `ai-086`. The block of `ai-086`'s hand drive and the docs'
example (held at −X, 222 N on +X, printed as it sits; ten pockets, 15.5 MPa peak, 15.4 MPa since `core-167`) is not in the table: 176.8 s with the
old build (one run, load 1.8), 89.9 and 87.3 s with the new one (load about 4). What remained was the mesh optimisation (21 to 145 s)
and the layout (4 to 93 s); `perf-014`, below, shortened the first. The Lighten times came from a browser harness written for `ai-086` in a session scratch
folder, which is not in the repository.

**One stress check.** The docs' L-shaped bracket held at −X, 222 N down, PETG, by hand in the built app: 135 MPa at
the same place with both, 790 iterations and 7.4 s before, 28 iterations and 1.3 s after.

**Memory and other solves.** Like for like the Chromium tab grew about 190 MB with the new solve against 160 MB with
the old. One stress check alone in Node peaked at 76 MB of typed arrays against 35 MB. Firefox memory was not measured
and WebKit's figure is unreliable. A 100 × 100 × 1 plate went from 22.7 s to 0.6 s with the same figures to 9 digits.
Very slender bars (300 × 4 × 2 cells and longer) are still refused, with the same message. Modal solves do not use
multigrid, so a body whose factor is over the 512 MiB cap still falls back to Jacobi there.

Not tried: incomplete Cholesky, block Jacobi. Not measured: any phone, larger parts, full-size Firefox or WebKit for
anything but the block.

### The optimiser's own solves

2026-12-26 UTC, `perf-014`. Each step of the **mesh** optimisation is now solved by conjugate gradient preconditioned
by multigrid (`core/analysis/topopt/innerSolve.js`), set up afresh for that step's cells, with Jacobi as the fallback.
The tolerance (1e-6) and the warm start are as before. `multigrid.js` now takes cells of differing stiffness
(`elementScale`, `coarsestNodes`) and keeps each level's matrices in one buffer. `solveStatic` gives bit-identical
results on six captured systems. The starting solve stays on Jacobi, as above.

**The pocket layout is unchanged.** The task that asked for this said the layout's solves used Jacobi too; they did
not. The layout solves with a sparse direct factor (`fem/factorStiffness.js`), and with the mesh stage now short it is
the largest part of the wait on most parts. `perf-015`, below, made the factor about three times as fast.

One captured step, set-up included, Jacobi against multigrid: block 143-294 against 63-81 ms, long-y 181-301 against
62-69, slab 945-1,502 against 149-185, slab-edge 824-2,642 against 123-146. Compliance agrees within 1e-8. Over a block
run the iterations went from about 30,110 to 1,872.

**Lighten, end to end**, Chromium production builds, one Apple laptop shared with other work, old and new back to back,
one run each unless two figures are given:

| Case | Wait old → new, s | Mesh stage old → new, s | Lands (same in both) | Peak MPa, pockets / mesh |
|---|---|---|---|---|
| block | 40.7 → 24.1 | 23.5 → 7.4 | 3 pockets | 2.03 / 6.66 |
| block-y | 40.8 → 23.3 | 24.4 → 7.0 | 3 pockets | 1.89 / 6.30 → 6.36 |
| block-x | 52.4 → 23.6 | 36.2 → 7.3 | 3 pockets | 1.65 / 12.31 |
| long-y | 89.4 → 70.5 | 25.8 → 6.9 | 6 pockets | 6.86 / 14.26 |
| long-x | 84.8 → 71.6 | 19.4 → 6.9 | 6 pockets | 6.86 / 12.13 → 12.14 |
| long-z | 89.8, 91.3 → 74.4 | 22.5, 23.1 → 6.8 | 10 pockets | 10.8 / 10.6 |
| pull | 132.5 → 106.8 | 32.3 → 8.1 | 5 pockets | 12.78 / 19.17 → 19.15 |
| slab | 183.3 → 37.7 | 161.3 → 16.5 | mesh | - |
| slab-edge | 266.7 → 108.7 | 171.9 → 13.9 | 6 pockets | 30.83 / 37.02 |
| bracket | 50.3 → 12.8 | 45.5 → 8.1 | mesh | - |

In total about 1,031 s became 554. A first pair for the slab, run at loads of 74 and 42, is left out. The "new" column
is from the build before the one-buffer memory change. Six cases run again on the final build, at higher load, gave the
same verdicts and peaks: block 28.0 s, bracket 14.4, long-z 78.3, pull 113.2, slab 39.3 and 40.8, slab-edge 122.4.
The block went from 80.3 to 43.5 s in Firefox and from 40.7 to 23.4 s in WebKit, with the same verdict and peaks (one
run each). Near the 50,000-cell cap (47,916 cells, 6 steps, Node, one run) a step went from 15.7-22.1 s to about 1.8 s
after a first step of 7.5 s.

Pockets now land in 8 of these 10 cases (long-z changed with `core-167`, not with this). Since `core-156` the bracket row lands
5 pockets in two sketches, not a mesh, and takes 142 s: "Cuts along two axes", below.

**Perturbation study** (Node, the load tilted by up to 4e-9): 16 old and new pairs on four box shapes gave the same
verdict in all 16. Pockets land for block 3 of 3, long-z 4 of 7, pull 3 of 3 and slab-edge 2 of 3, with either solver.
The mesh's compliance agrees within 4e-5, except two long-z pairs at 2.2e-4. The pockets' stress over the mesh's on
long-z runs from −0.5 to +22 % with either solver, so the spread comes from the perturbation and not from the solver
(`TODO/core-169`). It does not show that a verdict can never flip.

**Memory, the whole Chromium tab.** Some parts use about 100 MB more: the slab went from 330-348 to 429-485 MB and
slab-edge from 347-393 to 413. Six cases on the final build peak at 413-485 MB; the old build's highest was 610.

| Not adopted | Why |
|---|---|
| Keep a hierarchy for later steps | 52-137 iterations when one step old and hundreds when several, against 19-30 fresh; a set-up is about 17 ms on the block |
| Coarsest level at 4,000 nodes, as for one solve | Set-up 469 ms against 63 at 1,500 nodes, on 18,432 cells |
| Multigrid in the pocket layout too | Block about 45 ms a step against the factor's 40; long-y 150 against 210; slab-edge's late steps 780 against 340 |
| Update the numbers, keep the structure | Not built or timed |

**Limits.** One laptop, mostly one run each. No phone. No case but the block in Firefox or WebKit. Nothing above 4,608
cells was timed end to end.

### The pocket layout's factor

2026-12-26 UTC, `perf-015`. The numeric pass of `linalg/ldl.js` now takes rows of L in threes (a node's three
unknowns, falling back to two or one) and the columns that share a row list in sixes, then threes, then ones. Every
number of L and D still has the same subtractions in the same order, so **L and D are the same to the last bit** and
every layout, outline and verdict is what it was. No WASM, SIMD, dependency or API change. The factor's `bytes` is
unchanged; the pass holds 16 more bytes an unknown while it runs (1.4 % of the factor on slab-edge, 1.9 % on the
block).

**Rule, written before any candidate.** On captured steps, old and new interleaved, median of at least 5: Node at
least 1.5 times as fast (geometric mean, and long-y), WebKit and Firefox at least 1.25 times; no captured step over
5 % slower; `bytes` unchanged; bit-identical preferred, and a method that reorders the arithmetic only if it is at
least 1.5 times as fast as the best bit-identical one; then confirmed once on corner, post and held-out-tall.

**Candidates**, rows by columns, geometric mean over 8 captured steps, times as fast as before (load 11 to 17):

| Rows × columns | Chromium | WebKit | Firefox |
|---|---|---|---|
| 3 × 1, and 1 × 4 (Node only) | 1.2 to 1.5 | - | - |
| 3 × 3 | 2.79 | 2.29 | 3.32 |
| 3 × 4 | 2.93 | 2.66 | 3.61 |
| **3 × 6, kept** | **3.46** | **2.87** | **4.05** |
| 3 × 9 | 3.44 | 2.81 | 4.21 |
| 3 × 12 | 3.45 | 2.68 | 4.12 |

A reordered method was not built: the layout is sensitive to a difference of 1e-9 (`core-182`), so it would redraw
every layout.

**The kept one, ms a factor, old → new**, step 100, median of 5:

| Case | Chromium | WebKit | Firefox |
|---|---|---|---|
| block | 44.9 → 14.2 | 23 → 10 | 54 → 19 |
| long-y | 254.6 → 72.7 | 171 → 65 | 389 → 84 |
| pull | 366.4 → 109.4 | 225 → 83 | 562 → 135 |
| slab-edge | 390.5 → 113.8 | 248 → 85 | 563 → 130 |
| held-out-push | 185.0 → 55.5 | 127 → 46 | 245 → 57 |

Geometric means: 3.22, 2.61 and 3.72 on the cases the choice was made on; 3.26, 2.51 and 3.88 on the three held out.

**The pocket search in Node**, one run each, layout s and then the whole stage s (load 2.6 to 14.9, and not the same
within a pair, so approximate):

| Case | Layout | Whole stage |
|---|---|---|
| long-y | 65.7 → 24.6 | 71.5 → 30.1 |
| block | 13.2 → 7.6 | 19.6 → 13.7 |
| slab-edge | 99.3 → 29.1 | 104.6 → 34.1 |
| pull | 82.7 → 37.8 | 87.4 → 42.4 |
| long-z | 72.9 → 27.9 | 79.6 → 32.2 |
| held-out-push | 40.5 → 19.2 | 45.5 → 24.0 |
| held-out-tall | 109.3 → 47.8 | 114.9 → 53.4 |
| held-out | 103.7 → 54.2 | 112.1 → 63.2 |

Verdicts and outlines are identical on all eleven cases. **Parts cut along two axes do not gain**, because their
layout runs on multigrid: corner 133.6 → 131.8 s, post 41.4 → 41.8 s, the docs' bracket 75.1 → 72.9 s of layout. They
were then the slowest layouts measured: `perf-017`, below.

**In the built app**
Chromium, WebKit and Firefox production builds, old and new back to back, one run each, on the same laptop (Apple M4
Pro, load 2 to 26), on the tree before `core-175` landed (it moved the mesh's fine solve to the start of the pocket search),
from **Lighten** to the result, s:

| Case | Chromium | WebKit | Firefox | Lands (same old and new) |
|---|---|---|---|---|
| the docs' block, held at +Y | 26.0 → 18.9 | 23.5 → 17.4 | 43.2 → 33.1 | 3 pockets |
| the block held at −X | 76.2 → 39.5 | 58.6 → 32.0 | 114.2 → 62.8 | mesh, 20 % over |
| twice as long (120 × 20 × 30), held at −X | 139.1 → 76.7 | - | - | 17 pockets |
| pull | 109.9 → 51.6 | - | - | 5 pockets |
| slab (120 × 10 × 60, 890 N) | 127.5 → 66.2 | - | - | 11 pockets |
| slab-edge | 109.9 → 52.1 | - | - | 6 pockets |
| the docs' bracket (two axes) | 81.2 → 76.2 | 80.8 → 76.2 | 194.3 → 182.2 | 2 pockets in two sketches |

In every row the panel's figures and, after **Apply**, the document's records were the same old and new (ids apart),
and one **Undo** restored the project. A `lighten_part` over MCP
(Chromium) on the block held at −X and, along y only, at +Y gave the same 8 pockets, answer and records, 53.8 → 35.1 s.
**Stop** during the pocket search on the new build ended it in under 0.1 s and changed nothing.

**Vibration**, two runs each, s: bracket 13.9 → 7.9 (Chromium), 11.4 → 6.4 (WebKit), 19.5 → 10.5 to 10.9 (Firefox);
the 60 × 40 × 30 tube 28.0 → 15.9 to 16.4, 22.5 → 12.9, 42 → 22.0. The cards are identical.

**The bug the first version had.** It took two neighbouring row lists for one shared list, which column entries in an
unsorted order can hide, and gave wrong solves (up to 8e-4 off) on some small systems; it never landed
(`TROUBLESHOOTING.md`, 2026-12-26). The fixed one matches the old code exactly on 480,000 random systems (two seeds,
sorted and shuffled), 67 captured steps and the modal results.

**Limits.** One Apple laptop shared with other work. No phone or tablet. Nothing above 4,608 cells was timed end to
end.

### The two-axis layout's solve

2026-12-27 UTC, `perf-017`. A layout along two axes solves each step by multigrid-preconditioned conjugate gradients, so
the faster factor above did nothing for it. A profile of a whole two-axis layout in Node: the matrix-free product of the
fine level about **70 %**, the density filter 6 to 9 %, the coarse levels' sweeps 4 to 6 %, set-up 2 to 3 %, the
coarsest solve 1 to 2 %.

**Kept: the same additions, in the same order, with less waiting.** Every result is the same to the last bit, so no
layout, outline or verdict changes. The layout turns on differences of 1e-9 (`core-182`), so a change that kept only
close results was not wanted.

- `fem/assemble.js`: the matrix-free product takes four cells by four rows at once.
- `fem/multigrid.js`: the first downward sweep and the residual share one pass over the cells, and the transfers between
  levels do the three axes at once.
- `topopt/filters.js`: the density filter works on a padded lattice, with no bounds tests.

The product and the filter also run in the one-axis search, the mesh optimisation and the stress solves, with the same
results there too.

Checked bit for bit: 18 captured layouts hash the same old and new (6 along two axes, 4 along one, 8 mesh stages);
`apply`, `precondition`, the filter and its backward pass give the same bits on 2,044 random grids; whole pocket searches
on four cases gave identical answers.

**Captured solver steps**, the solve alone, old time over new, 7 steps, median of 5: Node 1.77, Chromium 1.76, WebKit
2.26, Firefox 3.16. All four agree with each other to the last bit.

**Whole layouts in Node**, CPU seconds, one run each, old and new not interleaved:

| Case | Old → new |
|---|---|
| corner | 137 → 80 |
| corner-55 | 238 → 130 |
| docs' bracket | 48 → 27 |
| gallows | 147 → 71 |
| offset | 105 → 54 |
| post | 41 → 23 |

Node's peak memory, one run each, MB old → new: corner 146 → 173, corner-55 170 → 159, docs 169 → 165, gallows 171 → 167,
offset 164 → 166, post 144 → 129. The mesh stage alone read 217 → 258 on offset and 124 → 163 on post; neither was run
again, so noise is not ruled out.

| Not adopted | Why |
|---|---|
| Gauss-Seidel on an assembled fine level | 1.20 times faster again, but other arithmetic, so every two-axis layout would be redrawn |
| A direct factor each step | ms a step: docs 240, post 586, corner 2,822 (and 161 MB); the two multigrid solves it would replace take about 190, 180 and 480 |
| Other shapes for the product's inner loops | Timed, and not faster |
| Lifting the overhang filter's slope out of its loop | About 1 % of a layout, for more memory |

The 24 × 24 product is still about 60 % of a two-axis layout. WebAssembly SIMD could shorten it; it has not been tried.

#### In the built app

Production builds, old and new back to back, headless at 1440x900 on one Apple M4 Pro shared with other work, from
**Lighten** to the answer, s. One run each unless two are given:

| Case | Chromium | WebKit | Firefox | Lands (same old and new) |
|---|---|---|---|---|
| docs' bracket, as it sits (two axes) | 75.3 → 44.9; 95.8 → 45.1 | 80.3 → 33.9 | 191.8 → 80.0; 178.4 → 68.9 | 2 pockets in two sketches |
| docs' bracket, printed on -X (two axes tried) | 84.3 → 52.3 | 85.0 → 38.1 | new only, 78.1 | mesh, 32 % over |
| `corner`, 150 N | 173 → 98 | new only, 70 | new only, 148 | 5 pockets in two sketches |
| docs' block, held at +Y (one axis) | 20.7 → 14.8; 20.6 → 14.8 | 19.5 → 11.1 | 35.9 → 24.3 | 3 pockets |

The one-minute load average was mostly 4 to 12. It was higher in the first Chromium bracket pair (18 for the old run, 10
for the new), in the old run of the second (rising to 32), in the first Firefox bracket pair (new run 32 to 20, old 15
to 12) and in Chromium's old `corner` run (30 to 7). Where both builds ran, the panel's figures and the records after
**Apply** were the same, and each engine's new build gave those same records.

**Stop** pressed eight seconds into the two-axis layout of the docs' bracket ended it in 12 ms (Chromium), 36 ms
(WebKit) and 53 ms (Firefox), with no result afterwards and the part unchanged; the bar had kept rising until then.

**Peak memory**, the largest browser process, sampled every 250 ms, MB old → new: Chromium 480 → 479 and 445 → 475 on
the bracket, 496 → 564 and 503 → 493 on the block, 513 → 546 on `corner`; Firefox 593 → 588 and 622 → 630 on the
bracket, 628 → 583 on the block. No steady rise. WebKit's was not measured: its page processes are not the browser's
children. No phone or tablet was timed.

## Cuts along two axes

> Pocket figures in this section are from the arithmetic before `core-169` (2026-12-26): see "How far the pocket layout
> moves on tiny differences" below.

2026-12-25 UTC, `core-156`. Lighten looks for pockets along one axis first, as before. When none passes, and at least one
usable axis was refused because the body is not a straight extrusion that way, it also tries cuts along two axes at once
(`core/analysis/topopt/columns.js`): a sketch and a Subtract each, "Pockets along Y" then "Pockets along Z", one Undo,
and the line "Editable: 2 pockets in two sketches". The same 10 % gate judges the finished part, and when it does not
pass the mesh lands with the reason. A block or a slab never tries it and waits no longer.

### What was measured

Node, the shipped settings, PLA, linear analysis, 40 % of the volume kept (`gallows` 50 %). The bodies were chosen
before any result. **docs** is the docs' L-shaped bracket, 20 N down. **offset** is a 6 mm arm, 60 x 20 mm, off one side
of a 5 x 50 x 50 mm plate, 100 N down, and **sideload** the same with 60 N sideways as well. **corner** is three 5 mm
walls, 50 mm square, meeting at a corner, 150 N down. **post** is a 14 x 18 x 32 mm post on a 60 x 30 x 12 mm base,
150 N sideways. **gallows** is a 6 mm arm, 60 x 40 mm, out from the top of a 5 x 40 x 60 mm plate, 89 N (20 lb) down.
The bed is the face the part prints on. "Over" is the pockets' peak against the mesh's, 5 mm clear of the held and
loaded faces.

| Case, bed | Two-axis / mesh, MPa | Over | Repeat runs | Verdict |
|---|---|---|---|---|
| docs, -z | 19.72 / 23.45 | -15.9 % | load tilted by ±1e-9 and 1e-7 same; 180 and 220 iterations -14.4 %; filter 2.2 and 4.3 mm -7.2 and -11.0 % | firm |
| docs, -x | 21.73 / 16.76 | +29.7 % | ±1e-9 same | mesh |
| docs, -y | 27.79 / 17.54 | +58.4 % | ±1e-9 same | mesh |
| offset, -z | 62.80 / 115.73 | -45.7 % | 1e-9 same; 180/220 -47.4/-45.9; filter 2.5/5 mm -48.4/-47.2 | firm |
| offset, -x | 72.58 / 121.30 | -40.2 % | 1e-9 -40.1; 180/220 -25.8/-48.3 | firm |
| sideload, -z | 78.79 / 130.16 | -39.5 % | 1e-9 -39.7; 180/220 -40.5/-40.4 | firm |
| sideload, -x | 112.49 / 154.43 | -27.2 % | 1e-9 same; 180 falls in 2 pieces; 220 -16.3 | fragile |
| corner, -z | 18.60 / 17.18 | +8.2 % | 1e-9 +2.0; -1e-9 refused, in pieces; 1e-7 +0.7; Chromium +0.4 | fragile |
| corner, -x | 18.50 / 16.84 | +9.9 % | ±1e-9 +18.2/+18.3; 1e-7 +14.8 | fragile |
| corner, -y | 22.89 / 20.42 | +12.1 % | not repeated | mesh |
| post, -z | 12.25 / 11.92 | +2.8 % | ±1e-9 same; 1e-7 +3.0; 180 +1.9; 220 +13.6 | fragile |
| post, -y | 25.80 / 37.24 | -30.7 % | ±1e-9 same; 180/220 -30.7/-30.8 | firm |
| gallows, -x | 26.63 / 33.63 | -20.8 % | 1e-9 same; 180/220 -20.8/-23.5; filter 2.5/5 mm -39.9/-26.7 | firm |
| gallows, -y | 32.96 / 31.48 | +4.7 % | ±1e-9 same; 180/220 +4.0/-12.5 | firm |

Of 14 cases on 6 bodies, 7 pass in every run made, 4 only in some, and 3 never (they get the mesh). Several of the
large passes are partly a poor mesh, not only good pockets. Four more cases (post -x, offset -y, sideload -y, gallows
-z) have no comparison, because the mesh stage itself is refused there today. Nothing was printed. The four refusals are explained in "The four refused beds (`core-174`)" below.

The gate leaves out 5 mm at the held and loaded faces, so the whole-part peak can be worse than the mesh's while the
judged peak is better: on the docs bracket on -z, on the same 59,268 cells of 0.33 mm, it is 25.0 MPa for the pockets,
4.2 mm from the held face, and 23.4 MPa for the mesh (+6.6 %). The 15.7 MPa (PLA margin 2.33) the app showed when that
mesh then landed was not comparable: it was solved on the mesh stage's own, larger cells, and read a third lower. A landed
mesh now shows the 23.4 MPa: see "The landed mesh's stress (`core-175`)".

`gallows` is the "bracket" of the `ai-086` and `perf-014` tables above, which got a mesh. It now lands 5 pockets in two
sketches on -x.

### Rules

- Axes able to empty at least 10 % of the body. If all three can, the two that empty the most (that choice has only a
  unit test).
- Four cells to the thinnest wall, a filter of 3 cells or 2.5 mm, whichever is larger, cells never under 5/6 mm, and
  about 5,000 to 12,000 of them.
- Penalty, projection, stress weight, steps and gate are the one-axis values.
- One multigrid set-up a step, shared by the load and stress solves, with a coarsest level of 500 nodes.
- When the volume steps over the target, one outline is held and the other is cut deeper.

Three rules were made after seeing a result: the rounding of kept layers (docs -z), the floor of 5,000 cells (post) and
the split-level fit (gallows -y). So those three cases are not held-out.

| Not adopted | Why |
|---|---|
| Reuse the multigrid's buffers | 792-802 MB against 718 (development builds) |
| Another pair of axes | corner along x and z was +38.6 %; post with a z axis fell in 2 pieces |

### The four refused beds (`core-174`)

2026-12-27 UTC, Node. All four refusals are right. Count the cells that could be printed at all on that bed: those on
the plate, and those over another such cell within the 45° fan (`printableCells`). In all four the loaded end of the
part hangs over nothing, so that set falls into two pieces and no design joins the loaded faces to the held ones. The
fault was the advice the refusal gave ("raise the target", "hold it more firmly"), which could not work: all four are
still refused with 80 % kept.

| Case | Printable cells, of all | Held piece / loaded piece | Beds that work |
|---|---|---|---|
| post, -x | 3,204 of 3,645 | 2,952 / 252 | -z |
| offset, -y | 2,517 of 3,057 | 2,352 / 165 | -x, -z |
| sideload, -y | 2,517 of 3,057 | 2,352 / 165 | -x, -z |
| gallows, -z | 1,188 of 2,322 | 1,080 / 108 | -x, -y, +y, +z |

On six bodies and six beds each, the 10 beds where this set does not join are exactly the 10 that are refused. The
refusal now says so and names the beds that do. Three cases land with a 70° overhang limit, which the sentence does not
offer, since that limit is a property of the printer.

The check runs only after the mesh run has failed. Run first, it would refuse 6 of 600 random parts that land today
(the smooth filter lets a little through), so a refusal takes as long as before, about 15 to 50 s. Results that were
accepted are unchanged: 28 of 28 cases are bit-identical, and on 800 random parts 288 landed identically, 182 were
refused as before and 330 got the new sentence.

Two gaps were found and filed as findings: a held, loaded or kept cell over air counted as printed (`core-197`, now
said in the result, see below), and a target larger than what can be printed can land a shape over the limit
(`core-198`, now said too: see below).

### Support under the faces that stay (`core-197`)

2026-12-27 UTC, Node, the mesh stage. A held, loaded or kept cell is solid wherever it is and is left out of the
overhang filter and of `overhang.violations`, so a bed where such a face hangs over nothing was accepted with nothing
said.

**Rule.** Such a cell needs support when nothing solid is below it within the overhang angle plus half a cell (a cell
stands for a surface up to half a cell away) and it is not in a bridge: a straight run of 10 mm or less with solid at
both ends. The 10 mm is a common rule of thumb for filament printers. No source was looked up.

**Said, not refused.** Support is an ordinary thing to print with. 12 of the 26 accepted runs now say something, some
over 28 mm², and refusing them would take away parts that worked. For 10 of the 12 the part as it is needs support on
that bed anyway. The sentence is in the panel's note, the summary and `support.line`, not in `warning`, which means the
part would break. It names a bed only when those faces stand on it or on each other, so nothing removed can leave one
hanging. A bed where support might be avoided is not named: the shape found there can need more (`lip`, 105 mm² would
have become 1,284).

All 26 runs are still accepted. Area in mm²: counted before (the overhang count), then every such cell with nothing
exempt, then what is counted now.

| Case, bed | Before | Every such cell | Now (area) | Why |
|---|---|---|---|---|
| docs +x | 0 | 568 cells | 560 | as the part is |
| docs -x | 0 | 56 cells | 56 | lightening |
| offset +x | 0 | 677 cells | 2,312 (673 cells) | as the part is |
| offset -x | 0 | 12 cells | none | |
| sideload +x | 0 | 678 cells | 2,305 (671 cells) | as the part is |
| sideload -x | 0 | 14 cells | none | |
| corner +x | 0 | 789 cells | 2,164 (779 cells) | as the part is |
| corner -x | 1 | 80 cells | 175 (63 cells) | lightening |
| corner +y, +z | 0 | 26 cells | 72 (26 cells) | |
| post +y, -y | 0 | 7 cells | 28 (7 cells) | |
| post +z | 0 | 344 cells | 1,228 (307 cells) | |
| post -z | 0 | 13 cells | none | |
| gallows +x | 0 | 416 cells | 1,956 (396 cells) | as the part is |
| gallows -x | 0 | 26 cells | none | |
| the other runs | 0 | 0 | none | |

The small counts on good beds are mostly short bridges.

**Bodies chosen before any result**, to check the rule away from the ones it was written on: a tee, a block, a plate
with a 2 mm lip, a round bar, a C of two arms and a Z. Of 31 accepted beds it speaks on 19, from 25 mm² (the bar on its
side) to 1,284 mm² (the lip on +z). Over all 72 cases, every bed a sentence names is itself accepted with nothing to
say.

**Unchanged.** The 57 accepted results of the 72 are bit-identical (density, solid, passive, stored surface,
compliance, old overhang report) and the 15 refusals read the same. The check costs 0.4 to 5 ms at 2,300 to 7,300
cells.

**Rejected.** Refusing the bed. A threshold in cells, which would be fitted to these runs. A whole extra cell of
tolerance, which would hide a 14 mm ledge where a cell is 7 mm. Naming beds where printing without support is only
possible.

**Limits.** Pockets have the same gap and only say so under "Not checked" (`gallows` +x and `offset` +x land as pockets
with nothing counted). The area is measured on the cells. Nothing was printed.

### More kept than prints that way up (`core-198`)

2026-12-28 UTC, Node, the mesh stage. On some beds only part of a body can be printed with nothing under it
(`printableCells`). Asked to keep more than that share, Lighten could land a shape past its own overhang limit, with the
count in the tool result only and nothing in the panel.

**Cause.** Over the printable share the optimiser leaves the extra cells at about 2 % density or less. The last step, the
densest cells as many as the densities add up to, then fills those all but empty cells.

**Said, not capped.** The same sentence group as `core-197`'s now says how much hangs, up to about what share prints,
and which beds take the whole target. Capping the target was tried by refilling the same field from printable cells
only. All at 80 % kept unless said, peak stress in MPa, kept today then capped:

| Case, bed | Kept today → capped | Peak today → capped |
|---|---|---|
| docs +x | 77.1 → 70 % | 9.42 → 9.41 |
| offset +x | 74.7 → 55.9 % | 38.4 → 38.3 |
| shelf +x | 82.5 → 71.9 % | 5.99 → 5.99 |
| you +z | 86.3 → 76.7 % | 3.06 → 3.05 |
| mush -z | 65.2 → 57.5 % | 1.22 → 2.09 |
| zed -z | 83.3 → 79.8 % | 5.70 → 6.67 (moves 0.76 → 2.15 mm) |
| corner +y | 82.7 → 76.4 % | 8.13 → 53.7 (moves 1.14 → 4.26 mm) |

`ell` -x and `tee` ±x at 80 %, and `post` -x and `offset` -y at 90 %, land today and would fall into two pieces. A cap
would weaken some parts badly and refuse others. Refusing a bed that joins nothing before the mesh run, and the order
of the checks, are left as `core-174` made them for the same reason.

**How often.** 18 bodies on 6 beds: `core-197`'s 12 and 6 more chosen before any result (`shelf`, `you`, `mush`, `hook`,
`ell`, `stairs`). At 50 %, the panel's default, 1 of 86 accepted runs has any such cell (`ell` -y, 2 cells). At 70 %, on
the 15 beds that print under 72 %, 6 of 9 accepted. At 80 %, on the 49 beds that print under 90 %, 18 of 30 accepted by
the plain count and 16 by `core-197`'s rule. 28 of the 108 body and bed pairs print less than 80 %, none less than 50 %.
Under the printable share it still happens in 2 of the fixed cases (`corner` -x at 40 %, `ell` -y at 50 %) and 12 of 414
random parts, where the minimum member opening or the dropping of a loose piece took away what a cell stood on. The
sentence then says so and names no share. `post` -x at 90 % has 13 cells by the plain count and none by the rule;
`offset` -y at 90 % has 27 and 27.

**What the sentence promises, checked.** Every bed it names lands the target with nothing to say: 39 of 39 on the fixed
bodies and 21 of 21 on random parts. Keeping the share it gives left nothing but the staying faces on 20 of 20 fixed
runs and 20 of 22 random ones; the other two left one cell each, so it says "up to about". The `lighten-part` answer's
`support.areaMm2` is now every cell's underside, not only the staying faces'.

**Unchanged.** 160 of 160 accepted results are bit-identical and 47 of 47 refusals read the same; 135 sentences are as
they were and 25 changed. On random parts, 452 landed identically and 107 were refused as before.

**Limits.** Pockets are not looked at, and an over-share target can land as pockets (`docs` +x, `stairs` +z at 80 %).
The printable share ignores bridges, so it can read a little low. Keeping less does not always need less support
(`shelf` +x: 1,152 mm² at 80 %, 1,280 at 71 %) and can be much weaker (`corner` +y). That less was kept than asked is
not said in words; the panel's **Kept** figure shows it. Nothing was printed.

### Wait and memory

A whole Lighten run, production build, one laptop, mostly one run each. Total seconds and the tab's peak MB:

| Case, bed | Browser | s | MB |
|---|---|---|---|
| docs, -z | Chromium | 78 | 612 |
| docs, -z | Firefox | 145 | 531 |
| docs, -z | WebKit | 78, 76 | 1,969, 880 |
| offset, -z | Chromium | 126 | 551 |
| offset, -x | Chromium | 123 | 486 |
| post, -y | Chromium | 63 | 554 |
| corner, -z | Chromium | 168 | 594 |
| gallows, -x | Chromium | 142 | 642 |
| gallows, -y (another run loading the machine) | Chromium | 185 | 545 |

**A bracket waits 45 to 165 s longer than before.** gallows -x was answered with a mesh in 14 s and now takes 142 s.
**Use the mesh now** still ends the search. Chromium's peak was 642 MB at most, against 610 MB for the worst case
before. One-axis long-y in the same harness, old code and new, gave 583 and 588, and 574 and 576 MB. That is higher than
the 413-485 MB that `perf-014` recorded, and the two harnesses do not agree. WebKit's figure swings widely with or
without this change (the old build also reached 1,689 MB).

The one-axis results of long-y, slab-edge, pull and block are identical through the old and new code. block-x, block-y,
long-z, long-x and slab were not run again.

### Limits

No phone was timed. The pace check gives up early there and lands the mesh, which only a unit test with a faked clock
covers. One plastic, linear analysis, one laptop. Parts like `corner` flip between pockets and a mesh on tiny changes.

## Why WebKit's tab memory swung to gigabytes (2026-12-26, `perf-016`)

The peak was **garbage from the surface decimation**, not memory in use. `decimate.js` weighs each collapse by listing
both ends' neighbours, and it kept those lists in two `Set`s that it emptied and refilled: 488,717 times for the docs'
bracket (24,476 triangles in, 925,039 heap pops, 11,553 collapses). Emptying a `Set` makes a new table, and JavaScriptCore
collects when it chooses. The lists are now two arrays and a stamp per vertex, in the same insertion order, so ties in
cost break as before and the surface is the same to the bit.

### How it was found

- **Metric.** macOS physical footprint (`proc_pid_rusage`) of the one web-content process the script's own page ran
  in, sampled every 0.1 s. It is not RSS: it counts compressed pages too, and was once 2.7 GB above RSS.
- **Stage.** Timed by the worker's own messages. On the old code the climb began in the 0.3 to 1.2 s between the
  optimiser's last step and its answer, which is the decimation. On the bracket, layout, fit and check added little,
  except once, on top of a heap already 3.4 GB.
- **Not live memory.** In Node, with a full collection forced at every progress call, live typed arrays stayed at 55 MB
  or less on the bracket and 64 MB on the block (79 MB before a collection).
- **Alone.** The captured surface, decimated in a fresh WebKit worker, four processes each:

| Decimation alone | Process peak, MB | ms a call |
|---|---|---|
| Old | 1,589, 4,677, 2,801, 8,787 | 750-1,250 |
| Old, heap swaps and pops without temporaries | 2,089, 541, 369, 1,387 | 740-1,060 |
| **Stamped neighbour lists (adopted)** | 111, 114 | 380-700 |
| Stamped lists, and the swaps and pops | 105, 107 | 380-660 |
| Those, and the two edge directions queued without arrays | 77, 79, 82 | 300-560 |

The last row is about 30 MB better for three more changes to the loop, and was not taken.

### Whole Lighten, old against new

Production builds, one Mac (14 CPUs, 24 GB, load average 3 to 12 as each rep ended), WebKit from Playwright, the two builds alternating.
Each rep is a fresh browser and two runs in one tab; the figures are the peak of each run, MB.

| Docs' bracket, WebKit | Run 1 / run 2, MB | Run 1, s |
|---|---|---|
| Old, first four reps | 1,333/195, 2,534/156, 1,131/5,425, 1,099/1,872 | 77-79 |
| Old, alternating with new | 510/157, 2,958/587, 3,184/1,657, 729/189 | 78-81 |
| New | 333/291, 268/157, 265/230, 272/350 | 77-82 |

| Docs' 60 x 20 x 30 mm block (one axis), each rep's peak | MB | Run 1, s |
|---|---|---|
| Old | 327, 351, 1,018, 334 | 27-29 |
| New | 363, 367, 376, 359 | 28-29 |

On the bracket the old code peaked at 510 to 5,425 MB on its worst run of a rep and the new code at 265 to 350. **On the
block the change does not lower the usual peak**, which sits in the layout and check stages: decimation there handles
10,068 triangles and reached 202 MB at most. The one 1,018 MB rep, on the old code, climbed during the pocket layout, which
this change does not touch, so these runs do not show that spike is gone; it has a finding of its own in `TODO/ROADMAP.md`.

**Chromium** (two reps each, physical footprint of the renderer) never had the problem and is unchanged: old 303/324 and
309/325 MB, new 314/334 and 312/319.

The acceptance rule, fixed before the change was tried: keep it only if the peak falls in repeated runs, the panel's
figures and the applied document are the same, and the wait is not noticeably longer. All three held. The panel's text
and the saved project (random ids normalised) matched on the bracket and the block, both for the pockets and for **Use
the mesh now**, whose mesh asset is the decimator's own output (WebKit, one run of each). Run 1 took 77 to 82 s on the
bracket against 77 to 81 s before.

### Limits

- **No phone or iPad was measured**, and iOS has its own limit and collector. The same code runs there; `OWNER.md` E15
  is the device check.
- The new bracket peak, 265 to 350 MB, still has an uncollected part: the long stages sit near 115 to 190 MB.
- Memory is not handed back at once after a run, and the analysis worker is still kept for the next one. Ending it freed
  the most when the heap was large, but it does not lower the peak.
- One laptop, one WebKit build. The older figures above (`core-156`: 880 to 1,969 MB) were taken another way.

## The one-axis pocket layout's garbage (2026-12-27, `perf-018`)

`perf-016` left one swing unexplained: a session of the docs' 60 x 20 x 30 mm block, printed on its front, that reached
1,018 MB in the pocket layout. The layout factors its mesh again at every step (`fem/factorStiffness.js`,
`createScaledFactor`), and `linalg/ldl.js` made the factor's arrays anew each time: 17 MB for L alone, 200 steps,
3.4 GB of the 3.9 GB of typed arrays one layout allocated. **The arrays are now kept and filled again**, so a factor is
good only until the next one, which is how the layout used it. No arithmetic changed.

| One layout, the docs' block | Before | After |
|---|---|---|
| Typed arrays allocated, Node | 3,935 MB | 235 MB |
| Alone in a fresh WebKit worker, process peak (four processes) | 687, 707, 710, 734 MB | 250, 254, 254, 335 MB |
| Time alone, WebKit | 11.3-11.4 s | 11.4-11.5 s |

The method is `perf-016`'s: macOS physical footprint of the one web-content process, sampled every 0.1 s. Load average
was 6.5 to 10 for the old sessions and 4.6 to 5.8 for the new ones, on the same 14-CPU Mac.

**In the app**, production builds, WebKit at 1440 x 900, each session a fresh browser and two runs in one tab, load
average 6 to 20. The first five old sessions were served by Vite's preview server; the other four old ones and the four
new ones by one static file server, old and new alternating:

| The docs' block, WebKit | Before (nine sessions) | After (four sessions) |
|---|---|---|
| Layout stage, peak on a session's first run | 346 to 688 MB | 229 to 308 MB |
| Layout stage, rise above where it started, first run | 137 to 475 MB | 32 to 88 MB |
| Whole run, peak on a session's first run | 382 to 688 MB | 340 to 477 MB |

The 477 MB session peaked in a later stage (the fit or the check), which this change does not touch. **The 1,018 MB
session was not repeated** before or after, so that figure is not shown to be gone; what is shown is that the layout no
longer leaves hundreds of MB uncollected on its way through.

**Same results.** Old and new modules side by side: 1,918 factorisations over 400 random grids (and 482 refusals), 150
random layouts (120 cut along one axis, 30 along two) and nine layouts of real parts, every output array the same to
the bit.

**Left as they are.** The two-axis layout solves by multigrid and allocates about 1.6 GB of typed arrays a run, but in
pieces of a few MB that WebKit does collect: the docs' bracket, alone, peaked at 119 to 123 MB (four processes). The
remaining 235 MB on the block is mostly the five vectors each `solvePcg` makes.

## How far the pocket layout moves on tiny differences (2026-12-26, `core-169`)

`core-167` removed one source of difference, the size of the load, and the layout stayed sensitive: a load turned by 1e-9
could give other pockets and another verdict, and each browser engine cut its own pockets. **The engine half is fixed. The
sensitivity is not**: it has a finding of its own in `TODO/ROADMAP.md`.

### What was measured, and the rule fixed first

`bench/lighten-spread.mjs` lightens a part once, up to its mesh, then runs the pocket search on that one mesh seven times
with the load turned by 0, ±1e-9, 4e-9, 1e-8, −3e-8 and 1e-7 of its size. **Over** is the pockets' peak stress against the
mesh's on the same cubes; a refusal counts as +50 %. **Spread** is the largest over less the smallest. Fixed before any
candidate ran: a change is kept when, on the `choose` parts, the mean spread falls by a third or more, the mean of the
medians does not rise and no part's median rises by more than 2 points, no fewer runs land, and the pocket stage is not
over 25 % slower; then, on the `held` parts, the mean spread falls under the same three other rules.

Node 24, Apple M4 Pro. `choose` is long-z, slab-edge, held-out-push and corner (28 runs); `held` is held-out-tall,
held-out, pull, post and block (35 runs).

| Candidate, `choose` | Mean median, % | Mean spread, points | Lands | Verdict |
|---|---|---|---|---|
| Before | 2.2 | 41.2 | 20 of 28 | baseline |
| Update's exponent 0.15 for 0.5 | −1.1 | 2.6 | 21 | fails: held-out-push lands 0 of 7 |
| 0.25 | −0.4 | 7.5 | 21 | fails the same way |
| 0.35 | −4.3 | 3.9 | 28 | passes |
| Fixed arithmetic only (kept) | 8.6 | 31.6 | 21 | **fails this rule** |

| Part, median % / spread / lands | Before | Fixed arithmetic |
|---|---|---|
| long-z | 8.5 / 28.4 / 4 | 6.2 / 21.4 / 5 |
| slab-edge | −11.9 / 34.9 / 6 | 27.5 / 67.9 / 3 |
| held-out-push | 4.0 / 52.3 / 5 | −1.6 / 6.6 / 7 |
| corner | 8.2 / 49.3 / 5 | 2.4 / 30.7 / 6 |

**The exponent 0.35 failed on `held`** and was reverted: mean spread 5.8 to 13.0 points and 28 to 22 of 35 runs landing,
with part `held-out` falling from 7 of 7 to 1 of 7. `held` has now been looked at, so a next attempt needs parts of its
own to be confirmed on.

### Why fixed arithmetic is kept, although it fails that rule

It was judged by a **second rule, engine identity**: kept only when every part of `choose` comes out the same, to the exact
outline points, in Node, Chromium, Firefox and WebKit, with the pocket stage not over 25 % slower
(`bench/lighten-engines.mjs`). **That rule was written after damping was already failing, and before any engine was run.**
Read the verdict with that in mind.

The cause of the difference between engines: ECMAScript leaves `**`, `Math.tanh`, `Math.log`, `Math.hypot` and
`Math.cbrt` "implementation-approximated", and the engines differ in the last digit. The optimiser's loop now takes them
from `topopt/sameMaths.js`, which uses only `+ − × ÷` and `Math.sqrt`, all of which IEEE 754 fixes. Before, only one part
was compared across engines (long-z: Node 8.45 %, Chromium 1.89 %, Firefox 8.27 %, WebKit 2.75 %) and three others, all
different. After, all four parts of `choose` give the same outline in all four: long-z 19.62 % (mesh), slab-edge
−17.91 % (6 pockets), held-out-push −2.47 % (8), corner 0.34 % (5).

### In the built app

Production build, `lighten_part` over MCP, one run each, 40 % kept, 2026-12-26. Chromium / WebKit / Firefox. After the
change all three engines gave identical outline points (as exact doubles), mesh bytes and every figure.

| Case | Before: pockets, over | After |
|---|---|---|
| 60 × 20 × 30 mm block held at −X, 222 N down at +X | 10 / 10 / 8 pockets, 1.89 / 2.75 / 8.28 % | **mesh**, 20 % over (8.05 MPa, 17.53 g) |
| 80 × 30 × 10 mm, pulled along its length | 5 / 5 / 5 (Firefox's outline differs) | 5 pockets, 13.25 MPa, 11.75 g |
| The block held at +Y, +Y and +Z kept | 3 / 3 / 3 (all outlines differ) | 3 pockets, 2.78 MPa, 17.56 g |
| held-out-push (50 × 20 × 30 mm) | 8 / 9 / 9 | 8 pockets, 9.46 MPa, 14.73 g |
| The documented bracket, printed as it sits | not run | 2 pockets in two sketches, 24.99 MPa, 2.74 g |
| The same printed on its back (−X) | not run | mesh, 30 % over, 10.55 MPa, 2.76 g |

Wall time in the same runs, two or three engines driven at once: Firefox took 0 to 20 % longer than before (block held at
−X 95 to 107 s, at +Y 38 to 42, pull 151 to 152, held-out-push 87 to 105), Chromium and WebKit up to about 13 % longer.

**The cost, accepted by the owner on 2026-12-26 ("Land it").** The new arithmetic is no better or worse on average, but it
is another draw from the same spread: the block that was the documented example, held at its end, now gets the mesh in
every browser. The documented example moved to the same block held at its back, which keeps 3 pockets at 69 % under its
mesh in 7 of 7 tilts (`bench/lighten-spread.mjs --parts block`, on the landed code). Figures for pockets elsewhere in this
file, dated before this section, are from the old arithmetic.

### What the cause of the sensitivity is, and what was only screened

On long-z the largest design step sits at the 0.05 move limit on all 200 steps: the densities swing and never settle, and a
difference of 1e-9 grows about tenfold every five steps between steps 20 and 60. Screened on a few runs and not measured
against the rule: a filter radius of 3.5 mm, smoother sharpening, adaptive step sizes, and snapping densities to 1/1024
(which hides a 1e-9 difference and does nothing at 1e-7). Not tried: a symmetric starting layout, longer runs, and a
second, damped layout only when the first fails the check.

### The second attempt: a move limit for each density (2026-12-27, `core-182`)

Nothing was kept: `src/` is as it was. The best candidate passed on `choose` and failed one clause on new held-out parts.

**Cause.** The optimality-criteria update overshoots once the penalty has climbed. On `held-out-push` at step 40, 49 % of
the densities reversed direction from one step to the next. With a move limit for each density, 19 % did.

**The rule** is the one above, with `confirm` in place of `held`: five new parts (`block-55`, `slab-90`, `push-45`,
`corner-55`, `side-50`), run once on the one candidate that wins on `choose`, and never tuned on. Added: a change that only
rounds the load, the part or the densities is not eligible. "Winner = the passing candidate with the lowest mean spread"
was fixed after four candidates had run and before the fifth. `corner-55` replaced a `corner-6` with 6 mm walls after the
baseline and before any candidate ran on `confirm`: `corner-6`'s mesh was 8.9 % off its volume, so every run was refused.

All measured in Node 24 on an Apple M4 Pro, 2026-12-26 and 27. A part's cell is median over, % / spread, points / runs
landing of 7. In candidate 2's limit, a density that turned back gets 0.7 of it and one that went on 1.2, held between 0.005
and 0.05. `p` is the penalty.

| `choose` | long-z | slab-edge | held-out-push | corner | Mean median | Mean spread | Lands of 28 | Verdict |
|---|---|---|---|---|---|---|---|---|
| Baseline | 6.2/21.4/5 | 26.4/68.4/3 | −1.6/6.6/7 | 2.4/30.7/6 | 8.4 | 31.8 | 21 | |
| 1, exponent min(0.5, 1/(1+p)) | −15.5/14.4/7 | −18.9/37.2/6 | 2.5/1.1/7 | −4.3/10.5/7 | −9.1 | 15.8 | 27 | fails: held-out-push +4.0 |
| 2, a move limit per density | −3.7/36.3/5 | −18.7/2.1/7 | 0.3/1.3/7 | −11.7/0.0/7 | −8.4 | 9.9 | 26 | passes, the winner |
| 3, a second layout at exponent 0.35 only when the first fails the check | 0.8/18.1/7 | −18.3/20.7/7 | −1.6/6.6/7 | 1.9/11.1/7 | −4.3 | 14.1 | 28 | passes |
| 4, 1 and 2 together | −8.5/1.3/7 | −20.9/0.1/7 | 4.6/0.3/7 | −0.6/2.5/7 | −6.3 | 1.0 | 28 | fails: held-out-push +6.2 |
| 5, 2 with exponent min(0.5, 1.5/(1+p)) | −3.5/1.3/7 | −18.8/1.6/7 | −1.3/31.1/6 | 1.9/10.6/7 | −5.4 | 11.1 | 27 | passes |

For candidate 3 only the seven failing cases were run; the other 21 rows are the baseline's. Speed was not timed for 3 or 5.

| `confirm`, candidate 2 only | Baseline | Candidate 2 |
|---|---|---|
| block-55 | −3.2/14.0/7 | −17.3/1.5/7 |
| slab-90 | −36.5/0.0/7 | −36.4/0.1/7 |
| push-45 | −29.4/2.2/7 | **−25.2**/1.5/7 |
| corner-55 | −2.6/52.8/6 | −2.8/0.1/7 |
| side-50 | −31.0/3.5/7 | −34.8/2.0/7 |
| Mean median / mean spread / lands of 35 | −20.5 / 14.5 / 34 | −23.3 / 1.0 / 35 |

**It fails on `push-45` alone**: its median rose 4.2 points, where the rule allows 2. `confirm` has now been looked at.

**Time**, candidate 2 against the baseline, tilt 0 of each `choose` part run one at a time: 326.7 s in total against
269.1 s (21 % more). `corner`, the two-axis part, took 222.5 s against 162.3 s (37 % more). `confirm` was not timed this way.

Candidate 2 was not run in browsers. It broke three existing spec cases (the `core-167` and `core-169` bit-identity cases,
whose [24, 6, 12] slab splits in two at 40 steps, and the phase-order case in `asPockets.spec.js`). The unkept patch changes
their fixtures, and that, with its new test, was never run under Vitest.

## Tasks filed

Filed parked, unparked 2026-12-22 as `FIND-…`. The run order is in `TODO/ROADMAP.md`, Next up, rows 241–268.

| Phase | Tasks |
|---|---|
| Before anything | `docs-051` licence and health check |
| 1 | `core-135`, `core-136`, `core-137`, `core-138`, `ai-077`, `ai-078`, `ai-079`, `ui-205`, `testing-075`, `testing-076`, `testing-077` |
| 2 | `core-139`, `core-140`, `core-141`, `core-142`, `core-143`, `core-144`, `core-145`, `ai-080`, `ai-081`, `render-012`, `build-049` |
| 3 | `core-146`, `core-147`, `core-148`, `ai-082`, `ai-083` |

`core-152` (2026-12-24) filed six more in `TODO/ROADMAP.md`, in this order: a finding, high priority, that the shipped mesh
misses the faces it was told to keep; the panel asking which way the part prints; the optimiser held to one cut axis, with
its stop (if printing as it sits stays over 10 %, the next three are closed unbuilt); the outline to pocket sketch step; the
tool and panel landing those features, with the mesh as the fallback; and cuts along two axes.

`core-154` (2026-12-24) built the one-axis optimiser and met its stop's 10 % on the seven agreed rows, fragilely: a fresh block fails
it. The three after it are therefore held for the owner's answer instead of starting on their own.

## Not verified

Remaining after the 2026-12-22 pass (`docs-051`). Everything marked "not gathered", "reported" or "not read" in
the first version is now either a dated figure above or listed here.

- Contributor count for `femjs`; stars and issues for projects with no repository (XFOIL, Triangle).
- Whether CalculiX's every source file says "or later" (one file's wording was confirmed), the version of OpenFOAM's
  GPL, and whether SU2 says "or later". They matter only if the owner answers an allow-list question yes.
- NumPy's and SciPy's own licence files. GitHub and PyPI classifiers were used. (fTetWild's own `LICENSE` and its
  dependencies' were read by `core-148`; Eigen's and GMP's files themselves were not.)
- Whether `scikit-fem` runs under Pyodide with its sparse solvers (it is installed by `micropip`, not in Pyodide's
  314.0.8 package list). Not tried.
- The WASM size of CalculiX, Gmsh, TetGen and fTetWild, and of `axia-fem`'s browser build. None is published as a
  package; `freecad-web` builds the first two. `core-148` found third-party builds of fTetWild and Gmsh and listed
  their file sizes, but built and ran nothing: size, time and failure rate on the app's bodies are unmeasured
  ("Tetrahedral meshing spike" above).
- Three CFD project names (Turbulence-sim, CFDSolve and the WebGPU D3Q19 project) could not be matched to a
  repository by one search each.
- `axia-fem`'s accuracy claims. None was reproduced here; `core-141` runs its examples first.
- The material table is sourced (`core-136`, "Material figures"), with four gaps. The across-layer
  range comes from other people's printers until `testing-076` measures it on the owner's. No creep
  test of printed PETG longer than 20 h was found, so PETG borrows PLA's creep knock-down. PETG fatigue
  is extrapolated past the 2·10⁵ cycles measured. The infill exponent is fitted to one gyroid PLA
  study. ABS, ASA, TPU and PA are left out for want of creep and fatigue data.
- Every line count and effort figure: estimates from experience of similar code, not from a prototype.
- Whether a voxel solve of a useful size (about 100,000 unknowns) finishes in acceptable time on a
  phone. `core-141` measures it before committing to the design.
  `core-139` measured the laptop side (M4 Pro, Node 24, Jacobi CG to 1e-8): a 47³ Laplacian of 103,823 unknowns in 0.14 s,
  a 32³ hex8 cube of 104,544 unknowns in 1.32 s assembled (768 MB peak) or 2.06 s matrix-free (83 MB), a 96,228-unknown
  beam in 2.62 s assembled or 4.15 s matrix-free (`bench/results/2026-12-23-core-139.md`). The 10 s target is met with
  room; the phone is still unmeasured (OWNER.md).
- **`core-141` (2026-12-23), measured and decided.** The default-mesh cantilever (30,000 cells, 94,500 unknowns) solves
  in 4.9 to 5.5 s in plain Node and 5.6 s in a real module worker in headless Chromium. On the main-thread fallback,
  with Chrome DevTools CPU throttling as a phone proxy, it takes 5.8 s at 1x, 24.0 s at 4x and 36.0 s at 6x (core-139's
  matrix-free cube: 2.2, 9.3 and 14.6 s). That is tens of seconds, so the recorded design stands and Pyodide stays a
  fallback. CDP throttling does not slow a dedicated worker, so the worker figure is a floor, not a phone number; the
  real phone is OWNER.md E13. Through a worker solve the worst main-thread frame gap was 16.8 ms. `axia-fem` was read
  (shallow clone only): a synchronous `solve_inp` WASM entry with no progress or cancellation and a 1.3 MB binary, so
  ours is written; it stays an MIT desk reference. Its accuracy claims were not reproduced.

## As built (core-143)

`src/core/analysis/topopt/` holds `simp.js` (SIMP with the optimality-criteria update, `core-141`'s operator as the
inner solve), `filters.js` (density and overhang filters, minimum member size) and `extract.js` (the surface). The
textbook cases pass against an independent port of `top88.m` kept in `topopt/__fixtures__/top88.js` (imported by specs
only). Bridge (half MBB beam, 60 x 20, V = 0.5, rmin 2.4): compliance 234.547 against 233.71 published (Andreassen et
al. 2011, Fig. 3), +0.36 %, 2 holes. Cantilever (40 x 20, V = 0.4, rmin 1.6): 109.057 against 108.488 from the port
(+0.52 %), 2 holes; the paper prints no cantilever compliance, so the reference is the port, and a spec checks the
port reproduces the MBB 233.715. Five deviations from the plan above:

- **(a) Marching tetrahedra, not 256-case marching cubes.** Each cube is split into six tetrahedra. Plain marching
  cubes leaves holes at ambiguous cases, and a watertight result is a requirement. Vertices stay 5 to 95 % along an
  edge so no sliver triangles reach the booleans.
- **(b) Minimum member = round(minMember / cell) cells**, with `MIN_MEMBER_MM` 1.2. That equals
  `PRINT_DEFAULTS.minWallMm`, held equal by a spec, because `core/` may not import `ai/`.
- **(c) Volume-preserving threshold.** The final solid cells are the densest cells up to the optimised volume, so the
  extracted body carries the volume the optimiser settled on, not whatever a fixed 0.5 cut-off leaves.
- **(d) Kept cells count toward the volume fraction.** A disconnected result is refused. Loose unloaded islands are
  dropped, with a note in the result.
- **(e) Overhang on the final cells is reported, not repaired.** The filter keeps the field within the limit; the
  report states any remaining excess (never more than one cell in the specs) rather than editing the result again.

The result is a mesh asset, not editable features (owner, 2026-12-24, Q291: it should become editable features;
`core-152` found how far that gets, "A lightened part as editable features" above, and the mesh stays until then). `analysisJob.js` runs it as an `optimise` job (latest-only queue,
transferable buffers); `analysisClient.js` gains its method in `ai-081`. `assemble.js` gained an optional per-cell
stiffness factor, backward compatible. The `simp.spec.js` run takes about 65 s and is in `HEAVY_SPECS`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

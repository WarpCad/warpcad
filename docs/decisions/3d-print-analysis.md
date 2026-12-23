# Analysis tools for 3D-printed parts: strength, vibration, wings and hulls

Status: **research, nothing adopted** (2026-12-18); **the tasks are scheduled** (2026-12-22); **licence and health check done** (`docs-051`, 2026-12-22). The owner asked what it would take to give the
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
are not browser software and have none. No allow-list entry was added.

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

**Not verified here.** The WASM size and speed (above); behaviour on a phone; the strip and plate under a
different preconditioner than Jacobi (an incomplete Cholesky might close part of the gap, and was not tried);
and the 530 ms further-load solve on laplace-47 against 136 ms on the larger cube-32, which looks like
single-run noise on a shared machine and was not repeated.

## Tasks filed

Filed parked, unparked 2026-12-22 as `FIND-…`. The run order is in `TODO/ROADMAP.md`, Next up, rows 241–268.

| Phase | Tasks |
|---|---|
| Before anything | `docs-051` licence and health check |
| 1 | `core-135`, `core-136`, `core-137`, `core-138`, `ai-077`, `ai-078`, `ai-079`, `ui-205`, `testing-075`, `testing-076`, `testing-077` |
| 2 | `core-139`, `core-140`, `core-141`, `core-142`, `core-143`, `core-144`, `core-145`, `ai-080`, `ai-081`, `render-012`, `build-049` |
| 3 | `core-146`, `core-147`, `core-148`, `ai-082`, `ai-083` |

## Not verified

Remaining after the 2026-12-22 pass (`docs-051`). Everything marked "not gathered", "reported" or "not read" in
the first version is now either a dated figure above or listed here.

- Contributor count for `femjs`; stars and issues for projects with no repository (XFOIL, Triangle).
- Whether CalculiX's every source file says "or later" (one file's wording was confirmed), the version of OpenFOAM's
  GPL, and whether SU2 says "or later". They matter only if the owner answers an allow-list question yes.
- NumPy's and SciPy's own licence files, fTetWild's own `LICENSE` file and its dependencies' licences. GitHub
  and PyPI classifiers were used.
- Whether `scikit-fem` runs under Pyodide with its sparse solvers (it is installed by `micropip`, not in Pyodide's
  314.0.8 package list). Not tried.
- The WASM size of CalculiX, Gmsh, TetGen and fTetWild, and of `axia-fem`'s browser build. None is published as a
  package; `freecad-web` builds the first two.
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

The result is a mesh asset, not editable features. `analysisJob.js` runs it as an `optimise` job (latest-only queue,
transferable buffers); `analysisClient.js` gains its method in `ai-081`. `assemble.js` gained an optional per-cell
stiffness factor, backward compatible. The `simp.spec.js` run takes about 65 s and is in `HEAVY_SPECS`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Licence and health check for every analysis library before one is adopted
category: docs
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: []
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

**What shipped (2026-12-22).** Everything the Goal lists, in `docs/decisions/3d-print-analysis.md`: dated figures from `gh` and `npm`, each licence read from the project's own file and marked on-the-allow-list, compatible-but-the-owner's-decision or incompatible, a corrected rejection table, and a shorter "Not verified" list. Four allow-list questions were filed in `TODO/OWNER.md` (CalculiX, TetGen, Gmsh, XFOIL); no allow-list entry was added. `feascript` 0.4.3 has no 3D elasticity, so the "our own solver" decision stands. `awatif-fem` was rejected on licence (a per-seat source-available licence in the repository, none at all on npm). One new MIT 3D solid solver compiled to WebAssembly, `axia-fem`, was found; the record asks `core-141` to read it before building ours.

## Goal

**In user terms:** nothing changes in the app. This is the check `CLAUDE.md`'s Library decisions rule asks for, run at the moment a dependency is about to be pulled in.

The decision record could not reach GitHub when it was written, so stars, open-to-closed issue ratios, contributor counts and last-push dates are missing for every option, and several licences are "reported", not read. **Done** is: the record's tables are complete and dated, each licence was read from the project's own licence file, each is marked *on the allow-list*, *compatible but the owner's decision* or *incompatible*, and the rejection table still holds or is corrected. This task adopts nothing.

## Interaction model

Does not apply: a `docs` change with no UI surface.

## Documentation

Does not apply: no UI surface. The file changed is the decision record, not an end-user page.

## Affected files

- `docs/decisions/3d-print-analysis.md` (tables under "Options compared", "Rejection table", "Not verified")
- `TODO/OWNER.md` (only if a library needs an allow-list entry: one question per library)

## Proposed fix

1. For each option in the record (`feascript`, `awatif-fem`, `femjs`, `scikit-fem`, Pyodide, CalculiX, Eigen, TetGen, fTetWild, Gmsh, Triangle, XFOIL, the sparse-matrix packages, the browser CFD projects), gather: licence text as shipped, stars, open and closed issues excluding pull requests, last release and last push, contributor count, unpacked and gzipped size.
2. Check each licence against `LICENSING.md` and the `npm run licenses` allow-list in `package.json`. GPL, LGPL and AGPL libraries are not on the list: record whether they could combine with AGPL-3.0-or-later, and file the question for the owner. Do not add an allow-list entry; that is the owner's decision.
3. Read what `feascript` covers at its current version. If it now does 3D elasticity, say so and re-open the "our own solver" decision instead of leaving it.
4. Search once more for a JavaScript or WASM solid-mechanics solver that did not exist on 2026-12-18.
5. Replace "not gathered" and "reported" in the record, date the section, and update the rejection table.

## Effort

M (a few hours)

## Testing

No code, so no unit or e2e spec. `npm run spdx` and the docs build (`scripts/help-build.spec.js`) stay green; the record is not an in-app Help page.

- **Acceptance scenarios this could break:** none (a docs-only change).
- **Closed findings re-run:** none.
- **Engines:** n/a.

**Decided 2026-12-24 (owner, /owner), Q274:** Keep CalculiX off the allow-list; ask again if our own solver falls short.

**Decided 2026-12-24 (owner, /owner), Q277:** Keep XFOIL off the allow-list; thin-airfoil theory covers a model wing's loads.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

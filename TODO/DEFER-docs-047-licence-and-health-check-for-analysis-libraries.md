---
title: Licence and health check for every analysis library before one is adopted
category: docs
kind: feature
priority: medium
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: []
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-047` if it is more than a few months old, before starting.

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

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

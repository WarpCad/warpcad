---
title: 'A validation corpus: every analysis result checked against theory and published benchmarks'
category: testing
kind: feature
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-137]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** a strength number nobody checked is worse than none. This is the set of reference problems each formula and solver must reproduce, kept in the repository and run with the unit tests.

**Done** is a fixtures directory of reference cases (geometry, loads, expected value, tolerance, source) and one spec that runs every case against whichever analysis modules exist, skipping those not yet built with a named reason.

## Interaction model

Does not apply: a `testing` change with no UI surface.

## Documentation

Does not apply: no UI surface. The corpus is summarised in `docs/decisions/3d-print-analysis.md`, Validation.

## Affected files

- `src/core/analysis/__fixtures__/validation/*.json` (new)
- `src/core/analysis/validation.spec.js` (new)
- `bench/analysis-validation.mjs` (new: prints a table of error against reference, for the record)

## As built (2026-12-22)

- **Scope.** Phase 1: 34 cases across seven modules (beam, column, pressure vessel, snap-fit, gear tooth, stress concentration, vibration), each worked by hand from a closed form or a printed figure, never from the module's own output. Four cases carry a looser tolerance, each with its reason in the fixture (`toleranceWhy`).
- **Skipped with a named reason:** `frame/solve` (`core-138`), `fem/solveStatic` (`core-141`) and `fem/solveModal` (`core-142`). Their cases, including the Phase 2 published benchmarks, are added by those tasks; the spec fails the day one of them is built with no case.
- **Extra file.** `src/core/analysis/validation.js` (the runner and its judge, with `VALIDATION_MODULES`) is not in the list above: the spec and the bench share one judge. Its self-tests are in `validation.spec.js`.
- **Bench.** `node bench/analysis-validation.mjs` prints the error table and exits 1 on a failing case.
- Nothing failed against theory.

## Proposed fix

- Closed-form cases for Phase 1: the beam, column, pressure-vessel and frame cases already named in `core-137` and `core-138`, collected in one place.
- Phase 2 additions when `core-141` and `core-142` exist: a cantilever and a plate with a hole against theory, published linear-elastic and free-vibration benchmarks (cite the publication; check its terms before copying any geometry or table).
- For shapes with no closed form, reference values may be produced on a desk with `scikit-fem` or CalculiX and committed as numbers with the script that produced them. Neither becomes a dependency (`docs-051`).
- Each case carries its tolerance; a case that needs a looser one says why.

## Effort

L (multi-session / needs design discussion)

## Testing

The corpus is the test. `validation.spec.js` fails on a case outside tolerance, a case with no `source`, or a module with no case.

- **Acceptance scenarios this could break:** none.
- **Closed findings re-run:** `testing-004` (a heavy measure spec timing out under full-suite load): register slow cases in the heavy-spec list.
- **Engines:** Node only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

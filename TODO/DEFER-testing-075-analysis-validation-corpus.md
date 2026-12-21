---
title: 'A validation corpus: every analysis result checked against theory and published benchmarks'
category: testing
kind: feature
priority: medium
model: opus
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-137]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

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

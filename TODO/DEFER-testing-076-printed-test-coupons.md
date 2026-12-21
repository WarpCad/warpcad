---
title: Print and break test coupons to measure the across-layer strength the material table guesses
category: testing
kind: feature
priority: medium
model: sonnet
milestone: deferred 2026-12-18 — 3D-print analysis tools, researched and parked at the owner's choice, not on the current roadmap
depends: [core-136]
status: deferred
---

**Parked 2026-12-18.** The owner asked for research and task files and said "not yet" to building. Nothing here is scheduled. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it, and re-run `docs-051` if it is more than a few months old, before starting.

## Goal

**In user terms:** the across-layer factor decides most "which way up do I print it" answers, and the literature range is wide. Breaking a few printed bars on the owner's own printer replaces a guess with a measurement, and gives the docs an honest "how close is this?" paragraph.

**Done** is a WarpCad project holding the coupons, a one-page procedure, the owner's measurements recorded, and the material table's across-layer range updated from them.

## Interaction model

Does not apply: no UI surface. The coupons are an ordinary project file.

## Documentation

Does not apply as a control. It does add a section "How accurate is this?" to `docs/strength-checks.md`, with the measured spread; no media.

## Affected files

- `bench/fixtures/analysis-coupons.warpcad` (new: a bending bar and a snap-fit arm, each to print flat, on edge and standing)
- `bench/results/analysis/coupons-<date>.md` (new: the measurements)
- `src/core/analysis/materialData.js` (the across-layer range and its `source`)
- `TODO/OWNER.md` (when unparked: one printer item and one device-free action item, with steps and a "Pass if" line)

## Proposed fix

1. Design the coupons with the app (three-point bending bar 80 × 10 × 4 mm; a snap arm t = 2, L = 15).
2. Procedure for the owner: print three of each orientation in PLA and PETG with stated slicer settings; break the bars over a 60 mm span with a luggage scale or stacked weights; record the load at break. About an afternoon, plus print time.
3. Compute strength from σ = 3·F·L/(2·b·h²), compare orientations, update the table.
4. **Owner work, so it is queued in `TODO/OWNER.md` when this is unparked, not before.** The agent half (coupons, procedure, the analysis script) finishes without the printer.

## Effort

M (a few hours) for the agent half; the owner half needs the printer

## Testing

`materials.spec.js` still passes with the measured range. A small spec for the script that turns break loads into strengths (three bars, one outlier, an empty row).

- **Acceptance scenarios this could break:** none directly; proposed scenario 34's expected margins move if the table moves, so re-drive it.
- **Closed findings re-run:** none.
- **Engines:** n/a.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

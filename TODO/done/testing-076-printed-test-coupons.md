---
title: Print and break test coupons to measure the across-layer strength the material table guesses
category: testing
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [core-136]
status: done
---

**Shipped 2026-12-22 (agent half).** The coupons (`bench/fixtures/analysis-coupons.warpcad`), the one-page procedure (`bench/fixtures/analysis-coupons.md`, with `analysis-coupons-template.csv`), the strength script (`bench/coupon-strength.mjs`, spec beside it) and the "How accurate is this?" section of `docs/strength-checks.md` are done. The across-layer ranges in `materialData.js` are **unchanged**: the printing and breaking is the owner's (OWNER.md X19), and K10 hands the loads back so the table and the docs section can take the measured spread. `bench/results/analysis/coupons-<date>.md` is written by the script once loads exist; nothing was invented. Scenario 34's margins did not move, so it was not re-driven.

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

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
- `TODO/OWNER.md` (filed by this task when its agent half is done: one printer item and one device-free action item, with steps and a "Pass if" line)

## Proposed fix

1. Design the coupons with the app (three-point bending bar 80 × 10 × 4 mm; a snap arm t = 2, L = 15).
2. Procedure for the owner: print three of each orientation in PLA and PETG with stated slicer settings; break the bars over a 60 mm span with a luggage scale or stacked weights; record the load at break. About an afternoon, plus print time.
3. Compute strength from σ = 3·F·L/(2·b·h²), compare orientations, update the table.
4. **The printing and breaking is owner work.** File it in `TODO/OWNER.md` when the coupons and procedure exist, not before. The agent half (coupons, procedure, the analysis script) finishes without the printer.

## Effort

M (a few hours) for the agent half; the owner half needs the printer

## Testing

`materials.spec.js` still passes with the measured range. A small spec for the script that turns break loads into strengths (three bars, one outlier, an empty row).

- **Acceptance scenarios this could break:** none directly; proposed scenario 34's expected margins move if the table moves, so re-drive it.
- **Closed findings re-run:** none.
- **Engines:** n/a.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Printed test coupons: print, break, record

`TODO/FIND-testing-076`. About an afternoon, plus print time. The model is `analysis-coupons.warpcad`
(open it with **File ▾ → Open**). It holds a bending bar in three print poses and a snap arm in three.

## What is in the project

| Part | Size | Pose on the bed |
|---|---|---|
| Bending bar, flat | 80 × 10 × 4 mm | lying on its 80 × 10 face |
| Bending bar, on edge | 80 × 4 × 10 mm | lying on its 80 × 4 edge |
| Bending bar, standing | 10 × 4 × 80 mm | upright, 80 mm tall |
| Snap arm, flat / on edge / standing | arm t = 2 mm, L = 15 mm, 8 mm wide, on a base block | same three poses |

The snap arms are printed and kept for a later check; only the bars are broken in this procedure.
Select a part, **File ▾ → Export…**, STL. Export each pose as its own file. Do not rotate in the slicer.

## Print (three of each pose, in PLA and PETG: 18 bars)

Same printer, same spool per material, all bars of one material in one session.

- Nozzle 0.4 mm, layer height 0.2 mm, 3 perimeters, 100 % infill, rectilinear at 45°.
- PLA: nozzle 210 °C, bed 60 °C. PETG: nozzle 240 °C, bed 80 °C. No supports, no brim on the flat bar, a brim on the standing bar. Fan on for PLA, 30 % for PETG.
- Dry the filament if it is old. Write the settings you really used in the notes; if you change any, say which.
- After printing, measure each bar's width and height at mid-length with calipers (aim 10.0 and 4.0 mm for the flat and standing bars; on the edge bar the section is the same 10 × 4, with the 10 mm side vertical). Write them down.

## Break (three-point bend, 60 mm span)

1. Put two supports 60 mm apart (two bolts or dowels across a gap in a table, a bar of equal height under each end).
2. Lay the bar across them, centred. Flat: the printed top face up, so the load pushes through the layers. On edge: the 10 mm side vertical, so the load runs along the layers. Standing: lay the bar on its side across the span, so its layers stack along its length and the underside is pulled across them.
3. Hang a loop or a bucket on a hook at the exact centre. Pull down with a luggage scale in a steady, slow motion (about 10 s to break), or add weights a little at a time, waiting 10 s between each.
4. Read the highest load before the bar cracks, in kg. A bar that slips off or bends without cracking: record nothing, mark the row blank and print another.
5. Note whether the crack ran between layers, or through them.

## Record

Copy `analysis-coupons-template.csv` (header `material,orientation,bar,load_kg`) and fill one row per bar; `orientation` is `flat`, `edge` or `standing`. Then:

```
node bench/coupon-strength.mjs breaks.csv --write
```

This writes `bench/results/analysis/coupons-<date>.md` with the strength of each group (sigma = 3·F·L / (2·b·h²), in MPa), the outliers it set aside, and standing ÷ flat, the across-layer factor. The script never writes a file when no load is filled in.

**Pass if:** each group has three loads, flat bars are the strongest or close to it, and standing over flat comes out below 1 for both plastics. A group whose three bars disagree by more than 25 % is reported with the outlier named; print one more of that pose.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

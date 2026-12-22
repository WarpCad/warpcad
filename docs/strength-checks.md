# Strength checks for printed parts

WarpCad's strength checks estimate where a printed part is likely to break and how much margin it has,
from a table of plastic properties and the way the part sits on the print bed. This page grows as the
checks reach the app; today it holds the one section the material table already needs.

## How accurate is this?

**Not measured on our printer yet.** The material table behind the checks (PLA and PETG) is built from
manufacturers' datasheets and published papers, not from parts we printed. For the figure that matters
most, how much weaker a part is when the load pulls its layers apart (the "across-layer" factor), the
published results disagree a lot: roughly 0.5 to 0.9 of the in-plane strength for PLA, and 0.4 to 0.8 for
PETG. The checks show that range, not one number.

A set of printed test bars will replace that spread with a measured one. The bars are in
`bench/fixtures/analysis-coupons.warpcad`, with the procedure beside them in
`bench/fixtures/analysis-coupons.md`. The measured spread will go here once the breaks have been done.
Until then, treat every margin as an estimate: **print a prototype and load-test it before you rely on a
part.**

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

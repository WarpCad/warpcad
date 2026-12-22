# Strength checks for printed parts

WarpCad's strength checks estimate where a printed part is likely to break and how much margin it has,
from a table of plastic properties and the way the part sits on the print bed. This page grows as the
checks reach the app; today it holds the materials the Assistant can quote and how far to trust them.

## Materials

Ask the **Assistant** about a plastic and it reads the app's own material table, with its sources, instead
of recalling a number. The table covers PLA and PETG. Every figure comes with a range (a low and a high end)
and the datasheet or paper it came from, so the Assistant quotes ranges, never a single "exact" strength.

**Try it.** Open **Assistant** and type: *Compare PLA and PETG for a part loaded across its layers.*

1. Open **Assistant** in the header and type the question above, then press **Send**.
2. A row appears in the chat while the Assistant reads the table (it is named `list_print_materials`).
   Nothing in your project changes.
3. The reply lists strength, stiffness and softening temperature for both plastics as ranges, for example
   *PLA 25 to 49 MPa across the layers, softening at 55 to 60 °C*, and says which figure is least certain.

![The Assistant comparing PLA and PETG across the layers](screenshots/strength-materials.png)

A load across the layers is weaker than one along them, because each layer is a seam. Say which way the
part is printed and which way it is pulled, and the figures are adjusted for that. Strength and stiffness are
in MPa (1000 MPa is 1 GPa), temperatures in °C. No safety factor is applied: that is your call.

A name the table does not hold, such as *nylon*, is refused with the list of the materials it does know.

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

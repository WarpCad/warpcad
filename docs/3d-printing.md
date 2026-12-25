# 3D printing: from model to slicer

This page puts the steps for printing in order. Each step links to the page with the full detail.

1. [Check that the parts fit](#1-check-that-the-parts-fit)
2. [Set the resolution](#2-set-the-resolution)
3. [Check the bed size](#3-check-the-bed-size)
4. [Split a part that is too big](#4-split-a-part-that-is-too-big)
5. [Export](#5-export)
6. [Open the files in your slicer](#6-open-the-files-in-your-slicer)

Starting from someone else's model? [Import it first](#remixing-a-model-you-downloaded). To see
all the steps on one part, go to the [worked example](#worked-example-a-raspberry-pi-tray-for-a-220-mm-bed).

WarpCad works in millimetres with Z up. It exports **STL**, **OBJ**, **glTF** and **3MF**. It does
**not** export STEP. To print in more than one colour, use 3MF:
[Print in more than one colour](export.md#print-in-more-than-one-colour).

## 1. Check that the parts fit

Do this before printing anything that has to go around or into something else.

- **Show collisions** turns red whatever a shape runs into while you move it.
- **Overlap**: select 2 to 8 shapes and tap **Overlap** to see where they share space.
- **Tilt test**: for a case that is rocked into place, select the one part that tilts, tap
  **Tilt test**, tap the edge it rocks on and drag the slider.
- **Section**, in the navigation controls beside Select, cuts the view open so you can look inside.

All four are in [Checking that parts fit](checking-fit.md). They check the model, not your
printer: leave a gap between parts that have to slide together.

## 2. Set the resolution

Round shapes are made of flat sides, so **a hole prints a little small and a peg a little
loose**. Open **File ▾**, choose **Resolution…** and pick **Fine** for parts that have to fit
something, or **Print** for the file you send to the printer. The same menu holds **Draft** and
**Normal**. [Resolution](resolution.md) has the sizes.

**Export…** also has its own **Resolution** choice, for one exported file. It does **not** apply
to **Print pieces**, which uses the design's setting. If you are going to use Print pieces, set
the resolution in **File ▾ → Resolution…**.

A finer resolution does not correct your printer. If holes still come out small, make them
bigger in the design.

## 3. Check the bed size

Open **File ▾ → Project settings…** and enter your printer under **Build volume (mm)**:
**Width (X)**, **Depth (Y)** and **Height (Z)**. Press **Save**. The default is
220 × 220 × 250.

Select a body. The Inspector shows its size and a badge:

| Badge | What to do |
|---|---|
| green **fits** | Export it. |
| **fits turned 90°** or **fits with its … axis vertical** | Turn it in your slicer, or in WarpCad. |
| red **too large by … mm** | Split it (next step), or make it smaller. |

The badge tries the part lying flat, turned and standing on end, but not diagonally.

## 4. Split a part that is too big

Select the one body and press **Split** in the toolbar. Choose the **Axis** and type the
**Offset from the minimum face (mm)**, or drag the cut plane in the view. The sheet lists each
piece with its size and whether it fits.

Then choose a **Joint**:

- **Pins and sockets**: round pins on one piece, holes in the other. They need a thick enough
  cut face, and WarpCad refuses the cut with the reason if there is no room.
- **Tongue and groove**: a rib and a matching groove, for thin walls and panels.

The list has more kinds, including dowels and magnets: see
[Choosing a joint](print-prep.md#choosing-a-joint). Leave **Clearance per side** at 0.2 mm for a
first try, print one joint and adjust. Press **Apply**.

## 5. Export

Open **File ▾ → Export…**.

- **Print pieces (.zip)** writes one STL for each part, each laid flat on its largest face. Use
  it after a split. A piece marked **may need supports** has a face that overhangs by more than
  45°: check it in your slicer.
- **Export** writes one file. **Scope** is your selection (select nothing for the whole scene),
  and **Format** is **STL** (use this for slicers), **OBJ**, **glTF (.glb)** or **3MF** (for
  [more than one colour](export.md#print-in-more-than-one-colour)).

[Exporting your model](export.md) covers file names and why an export can be refused.

## 6. Open the files in your slicer

Unzip the print pieces, then import the STL files into your slicer, for example Cura,
PrusaSlicer or Bambu Studio. They are in millimetres with Z up, so a 40 mm cube arrives as a
40 mm cube. An STL made with **Export** keeps the part as you placed it, and you can turn it in
the slicer.

WarpCad does not slice and does not write G-code. Layer height, infill, supports and material
are all set in the slicer.

## Remixing a model you downloaded

**File ▾ → Import model…** brings an **STL** or **3MF** file into your project. Place it, then
cut it, join it to your own shapes or measure it. STL files have no unit, so check the size and
change **Units** in the Inspector if it is wrong. An imported mesh has no sizes to edit. See
[Importing a model file](import.md).

WarpCad does not read STEP files. On a computer with [Node](https://nodejs.org/) 20 or newer,
convert one to 3MF first, then import that:

```
npx @warpcad/step23mf part.step -o part.3mf
```

## Worked example: a Raspberry Pi tray for a 220 mm bed

A tray that holds three Raspberry Pi 5 boards end to end is 280 mm long. It does not fit a
220 × 220 mm bed, so you print it in two pieces. All sizes are in millimetres, on a new project.

1. Drag a **Cube** into the 3D view. In the Inspector set its **Size** to X `280`, Y `64`,
   Z `20` and its **Position** to X `0`, Y `0`, Z `10`.
2. Drag in a second **Cube**. Set its **Size** to X `276`, Y `60`, Z `20` and its **Position** to
   X `0`, Y `0`, Z `13`. This is the space inside: it leaves 2 mm walls and a 3 mm floor.
3. In the Inspector's **Objects** list, tap the first cube, then tick the box beside the second.
   Press **Subtract**.
4. Tap the name at the top of the Inspector, type `Tray` and press **Enter**.
5. The badge reads **too large by 30 mm**: the tray is longer than the bed, and 30 mm too long
   even standing on end.

   ![The tray selected, 280 × 64 × 20 mm, with the red badge too large by 30 mm in the Inspector](./screenshots/3d-printing-too-large.png)

6. Press **Split**. Set **Axis** to **X** and **Offset from the minimum face (mm)** to `140`.
   The list shows **Tray A** and **Tray B**, each `140 × 64 × 20 mm` and **fits**.
7. With **Joint** on **Pins and sockets**, press **Apply**. WarpCad refuses: there is *no room
   for a pin on the cut face*, because the walls and floor are thin. Set **Joint** to
   **Tongue and groove**.

   ![The Split sheet over the tray: axis X, offset 140, Tongue and groove, and Tray A and Tray B both marked fits](./screenshots/3d-printing-split.png)

8. Press **Apply**. The badge turns green: **fits**.
9. Open **File ▾ → Export…** and press **Print pieces (.zip)**. You get
   `tray-print-pieces.zip` with `tray-a.stl` and `tray-b.stl`. Both are marked
   **may need supports**, so look at the joint in your slicer.
10. Unzip it and import both files into your slicer. Print them, dry-fit the joint, then glue it.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

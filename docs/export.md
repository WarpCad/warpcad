# Exporting your model: STL, OBJ, glTF and 3MF

**Printing your model?** [3D printing: from model to slicer](3d-printing.md) puts the steps in order.

On a phone, **Export...** is in the File menu in the top bar; see [Using WarpCad on a phone or tablet](mobile.md#the-file-menu).

Export turns your model into a **mesh file** other tools read — an STL for a slicer, an OBJ for
a mesh viewer, a glTF for a web viewer or game engine, a 3MF for a
[multicolour print](#print-in-more-than-one-colour). It is separate from
[saving](save-load.md): saving keeps your model editable in WarpCad; exporting hands a finished
shape to something else.

Looking at a model someone shared with you? You can download its parts without making a copy: see
[Download parts to 3D print](sharing.md#download-parts-to-3d-print).

## Try it: export an STL

1. Drag a **Cylinder** and a **Cube** into the 3D view so they overlap, select both and press
   **Union** (the exports below show what that makes: one solid, `Union 1`).
2. Click the union in the 3D view to select it.
3. Open **File ▾**, choose **Export…**, leave the format on **STL**, and press **Export**.
4. The panel closes, your browser downloads **`union-1.stl`** (a body is named after itself,
   lowercased — a cube you never renamed would be `cube-1.stl`), and the status light at the
   right of the top bar reads `Exported union-1.stl — 668 triangles`.

![Selecting a Union, opening File, Export, seeing Exports Union 1 as union-1.stl, pressing Export, and the status line reading Exported union-1.stl](./media/export-download.gif)

## Exporting a file, step by step

1. Select the body you want — click it in the 3D view. (Select nothing to export
   **everything**; select several to export just those, together in one file.)
2. Open **File ▾** in the top bar and choose **Export…**. A small panel opens under the button.
3. Read the panel before you touch anything:

   ![The Export panel: Scope set to Selection — Union 1, Format STL, OBJ, glTF (.glb) and 3MF with STL chosen, Resolution Same as design (Normal), the line Exports Union 1 as union-1.stl, and Cancel and Export buttons](./screenshots/export-popover.png)

   - **Scope** says what is going to be written. With something selected it is already set to
     `Selection — Union 1` (or `Selection — 2 bodies, in one file`); with nothing selected it is
     `Whole scene — 3 bodies, in one file`. You can switch between the two.
   - **Format** is **STL** unless you picked something else last time — WarpCad remembers your
     last choice on this device.
   - **Resolution** is **Same as design (Normal)**: the file's curves have exactly as many
     sides as the 3D view shows. Pick **Fine** or **Print** to export smoother curves for this
     file only. The design itself is not changed, and a note says so. See
     [Resolution](resolution.md) for what each setting means for how holes and pegs fit. The same
     four levels are offered when you put STL files in a gist
     ([Include STL files](sharing.md#include-stl-files-in-a-gist)).
   - The line underneath spells out exactly what you will get, name included:
     `Exports Union 1 as union-1.stl`.
4. Press **Export**. The panel closes, your browser downloads the file, and the status light at
   the right of the top bar says `Exported union-1.stl — 1,234 triangles` (the count is how you
   can tell a higher **Resolution** really made a finer file). Open the file in your slicer or a
   mesh viewer: it should look exactly like what you had on screen.

### A big export tells you it is working

Most exports finish before you have let go of the mouse. A large one — a whole scene of
boards and bolts, or a single very detailed solid — takes longer, and WarpCad says so instead
of looking frozen: after about a tenth of a second the **Export** button changes to
**Exporting…** and a line appears under it naming the file being written, for example
`Writing warpcad-scene.stl…`. Both disappear the moment the download starts.

You can keep using the app while that line is showing. The file is built in the background,
so the 3D view still orbits and pans and the rest of the window still responds — on a phone
especially, where the same export takes several times longer than on a laptop. A quick export
never shows either of these; if you see them, the file really is a big one.

If something is wrong with what you asked for, the message that appears is a **red** one and
the panel stays open (see [When an export is refused](#when-an-export-is-refused)) — the
`Writing…` line is only ever about progress, never about a problem.

**Cancel**, **Esc**, or tapping anywhere outside the panel closes it without exporting anything.
Nothing in your model or your selection changes while you do any of this.

On a phone the panel is the same one, with 44-pixel tap targets. Your browser's own download
sheet is the confirmation there — on an iPhone or iPad the file lands in the Files app under
Downloads, and **Preparing…** shows on the button for a moment the first time you pick glTF.
A phone is several times slower at building the file than a laptop, so the **Exporting…**
state above is the one you are most likely to see on one.

## When Export… is greyed out

The menu item is never hidden; when it can't be used it says why, right under its name:

| You see under **Export…** | Why | What to do |
|---|---|---|
| **Nothing to export** | The scene has no solid bodies yet. A sketch still open in the editor is not a body until you tap **Done**. | Place a shape first, or finish the sketch. |
| **Return to the latest step to export** | The History panel is showing you a *past* step (it says **Previewing step 2 of 5**). Exporting what you see there would hand you a file that isn't your model. | Press **Back to latest** in the strip under the top bar (or **Esc**). |

If you have **rolled back** in History (the strip says **Rolled back to step 2 of 5**), Export
still works and exports the model **as it is at that point** — the panel reminds you with
`(rolled back — 3 later steps not included)` so you never export an earlier state by accident.

## If something changes while the panel is open

The panel always shows what would be exported **right now**. If you press Undo (Ctrl/Cmd+Z)
with it open and the selection changes, the line changes with it. If you had *explicitly*
chosen **Selection** and the selection disappears, Export is switched off and the panel says
`The selection changed — choose what to export` — it will not quietly export the whole scene
instead. Pick a scope again and go on.

## What gets exported

| You had selected | The file contains |
|---|---|
| Nothing | Every body in the scene |
| One body | Just that body |
| Several bodies | Just those bodies, **together in one file** |
| A part inside a group (you had drilled in to one bolt thread, say) | The **whole body** that part belongs to |

Several bodies always go into a single file, never one file per body — that is what a
slicer plate or a mesh viewer expects, and the suggested name says so.

A body made of several named parts (a bolt, a nut, a library item) exports as the **one
combined solid** you would actually print: its visible parts fused together, with any
holes cut out. A part marked [**Hidden by default**](selection-and-inspector.md#hidden-by-default)
(a bolt's `tap`, say) stays out, exactly as it is on screen. A shape or part you hid only with the
eye is still exported. A finished [sketch shape](sketch-mode.md) exports like any other solid.
A **3MF** differs in one way: parts of different colours are
[kept apart](#print-in-more-than-one-colour).

[Gear pairs and planetary sets](gears.md#printing-pairs-and-sets) are the exception: their parts
are meant to be separate, so each is written as its own closed piece in the same file, and your
slicer can split them. Hidden parts still stay out. Drilling one gear, or grouping a set with
other shapes, keeps the pieces apart where nothing overlaps them; other combinations write one
combined shape. [Holes and extra shapes](gears.md#holes-and-extra-shapes) lists which is which.
In glTF each piece is its own named mesh.

If the project holds a step this version of WarpCad can't build
([A step that can't be built](save-load.md#a-step-that-cant-be-built)), the file is the model as you see it,
without that step, and the panel says so before you press Export, for example **1 step can't be built, so the
exported file won't include it: step 2 (Chamfer Top (+Z) 3 mm on Loft 1).**

## The four formats

| Format | File | Best for | Notes |
|---|---|---|---|
| **STL** | `.stl` (binary) | Slicers and 3D printing | The default. Repaired to a closed surface, so a slicer has no gaps to guess at. [Rare exceptions](#checking-a-file). |
| **OBJ** | `.obj` | Mesh viewers and other modelling tools | Triangles, with shared corner points. Closed, exactly like the STL — it is written from the same solid. |
| **glTF** | `.glb` (one binary file) | Web viewers, game engines, AR | A single self-contained file — there is no separate `.bin` to lose. Closed, like STL and OBJ. |
| **3MF** | `.3mf` | Printing in more than one colour | The only one of the four that keeps your parts' colours. Each colour is a closed part of its own. |

How smooth the curves in any of the four are is the **Resolution** choice above, which
defaults to the design's own setting. Round holes in a mesh always print slightly small,
by an amount that depends on the number of sides; [Resolution](resolution.md) has the
table and how to choose.

STL and OBJ carry no unit of their own; they are written in **millimetres**, with **Z up**,
which is what slicers assume — your 40 mm cube is a 40-unit cube. A 3MF is in millimetres
with Z up too, and says so in the file.

glTF is the exception, because the format itself insists on **metres** and **Y up**. The
file records that conversion in one place (so it opens the right way up and the right
size in a glTF viewer) and leaves your geometry untouched.

## Print in more than one colour

A **3MF** keeps the colours you set in the Inspector, so a multicolour printer's slicer can
receive each colour as its own part, already in position. Parts you want in different colours have
to stay separate parts, so put them in a **Group**. **Union** and **Subtract** make one solid, and
one solid has one colour.

Example: a red cylinder standing on a white cube.

1. Drag a **Cube** into the 3D view, then a **Cylinder** onto an empty spot beside it. (A dropped
   shape always lands on the ground.)
2. Stand the cylinder on the cube. Click the cube and note the **X** and **Y** of its
   **Position** in the Inspector. Click the cylinder, type the same **X** and **Y**, and **65** for
   **Z**, pressing **Enter** after each. (65 is the cube's height of 40 plus half of the cylinder's height of 50.)
3. Click the cube, **Shift**-click the cylinder and press **Group**. (On a phone or tablet, open
   **Objects**, tap the cube's row, then tick the cylinder's box.)
4. In **Objects**, open **Group 1** and click **Cylinder 1**. Set its **Color** to red. Then click
   **Cube 1** and set it to white.
5. Open **File ▾**, choose **Export…** and pick **3MF**. The panel reads
   `2 colours, each a separate part`.

   ![The Export panel with 3MF chosen, the line 2 colours, each a separate part under the formats, and Exports Group 1 as group-1.3mf above the Cancel and Export buttons](./screenshots/export-3mf-popover.png)

6. Press **Export**. You get `group-1.3mf`.
7. Open it in your slicer and give each part a filament.

What goes into the file:

- **Colours** are the ones you see in the 3D view. A part with no colour of its own is written in a
  plain grey, the same in the light and dark themes. See-through parts are written solid.
- **Parts of one body with the same colour** are joined into one piece.
- **Where two colours overlap**, the part listed lower under the group in **Objects** keeps the
  shared space, and it is cut out of the other. So text or an inlay added after its base cuts into
  the base.
- **Holes** cut every colour, and parts that are [hidden by default](selection-and-inspector.md#hidden-by-default)
  stay out.

If the panel says `1 colour`, every part is the same colour. Select a part on its own and set its
**Color**.

### What your slicer may do with the colours

No slicer has been tried with a WarpCad file yet. This is what to expect from reading their source
code:

| Slicer | What to expect |
|---|---|
| **Bambu Studio** | One object with a part for each colour, and an offer to match the file's colours to your filaments. |
| **OrcaSlicer** | One object with a part for each colour. You pick the filament for each part of a multi-colour object yourself. |
| **PrusaSlicer**, **Cura** | The colours are ignored. The parts arrive as separate shapes, so give each one a filament. If you are asked whether to load them as one object with several parts, say yes to keep them together. |

A slicer may name the parts after the whole object, with a number, rather than by your part names.

## In the iOS app

In the WarpCad app for iPhone and iPad there is no download. **Export** writes a real file to the
**Exports** folder inside WarpCad's own folder, and the status line says where it is, for example
**Saved to Files › On My iPhone › WarpCad › Exports › cube-1.stl**. To find it, open the
**Files** app and tap **Browse → On My iPhone → WarpCad → Exports**. From there you can open it in
a slicer or share it. Exporting the same name again replaces the earlier file. **Print pieces**
and a project copy from **Share** go to the same folder.

## File names

- One body: its name, lowercased — `Union 1` becomes `union-1.stl`, `Cube 1` becomes
  `cube-1.obj`.
- Several bodies, or the whole scene: `warpcad-scene.stl` (or `.obj` / `.glb` / `.3mf`).

## When an export is refused

WarpCad would rather tell you than hand you a file that will not open. A refusal appears in red
inside the panel, which stays open so you can change the scope or format and try again — no file
is downloaded:

| You see | Why |
|---|---|
| **Nothing to export** | The scene has no bodies (normally the menu item is greyed out before you get here). |
| **Cannot export "Ghost": it has no triangles** | That body has no surface to write — an empty result of a boolean, say. The message names the body. |
| **"Subtract 1" is empty — nothing is left of it** (an amber line, shown as soon as you open the panel) | A **Subtract** whose cutter swallowed the whole part leaves a body that is still listed in Objects but has no volume. Pressing **Export** then gives the red refusal above, naming the body. Undo the Subtract, or check the part's **Units** (see below), and export again. |
| **Cannot export "Hollow One": …** | That body's shape could not be reduced to one solid (a group with every part hidden). Named so you know which one to fix. |
| **The selection no longer matches anything** | Something you had selected was changed or absorbed by an operation before you exported; reselect and try again. |

**Example.** Import an STL that was drawn in inches without changing **Units**, so it reads as about 3 mm.
Drop the default **Cube** on it, select both and press **Subtract**. One body, *Subtract 1*, stays in
Objects. Open **File ▾ → Export…**: the panel says *"Subtract 1" is empty — nothing is left of it, so it
cannot be exported*. Press **Export** and the red line *Cannot export "Subtract 1": it has no triangles* appears,
with no file downloaded. **Undo** the Subtract, set the scan's **Units** to *Inches* in the Inspector, and cut again.

## Checking a file

The quickest check is to open it somewhere else. Any slicer (PrusaSlicer, Cura, Bambu
Studio), a mesh viewer (MeshLab, Blender, macOS Quick Look for STL and OBJ), or an online
glTF viewer will do. The shape should match your viewport, at the size you built it.

WarpCad repairs the surface of every file it writes — STL, OBJ, glTF **and** 3MF — so that it is **closed**:
no holes, and every edge met by a matching one. In a 3MF, each colour's part is closed on its own. Your slicer's
mesh check — PrusaSlicer's *Fix by Netfabb*, Bambu Studio's repair prompt, MeshLab's **Filters → Selection →
Select non-manifold edges** — should normally find nothing to repair, whether you exported a plain box, a Union
of two shapes, a bolt from the library, or a whole scene of them in one file.

**Very rarely, overlapping parts can still leave a small gap.** In tests on thousands of random groups of
overlapping shapes, a few files had a small open edge. A slicer will normally report this when it opens the
file, and can usually repair it. Check the slicer's preview: if a surface is missing or looks wrong, move or
resize one of the overlapping parts slightly and export again. WarpCad's own printability check reads the
triangles the file holds, so it normally reports such a gap too.

That holds for a **dense imported scan** with a cut made in it by **Subtract** too: the cut
file is repaired to a closed surface at the precision the file is written in (a hundredth of a micrometre).
Slicers merge corners closer than a few hundredths of a millimetre (Cura's limit is 0.03 mm), so
on the flat faces of a cut WarpCad leaves no corners that close: where the scan's surface runs
nearly flat along a face of the cutter, corners a hair apart are joined before the file is
written, moving nothing by more than 0.07 mm, well under what a printer can draw.
For example, import a scan, place a **Cube** through it, select both, press **Subtract**, then
**File ▾ → Export… → STL** and open the file in Cura: the part loads and slices with no mesh
warning, and a mesh check such as MeshLab's **Select non-manifold edges** finds nothing.

### Trying it on a shape that used to be the hard case

Worth doing once, because this is the shape that was wrong until recently and it is quick:

1. Drag a **Cylinder** into the viewport, then a **Cube**, and drag the cube so the two
   overlap.
2. Select both (click one, Shift-click the other) and press **Union**.
3. **File ▾ → Export…**, choose **glTF (.glb)**, press **Export**. You get `union-1.glb`.
4. Open it in Blender (**File → Import → glTF 2.0**) or at
   [gltf-viewer.donmccurdy.com](https://gltf-viewer.donmccurdy.com/).

The solid should stand upright, read **0.04 m** across if you built a 40 mm cube, and — the
part that changed — import as **one closed shell**, not a surface with holes along the seam
where the cylinder meets the cube. In Blender, *Edit Mode → Select → All by Trait →
Non Manifold* should select nothing. Export the same body as STL and you should see the
same solid, with the same closed surface: STL, OBJ and glTF do not disagree about the shape
you built.

## Related

- [Resolution](resolution.md) — how many sides curves get, in the design and per export,
  and why it matters for fit.
- [Saving and reopening your work](save-load.md) — saving your *model* (which you can
  edit again) is separate from exporting a *mesh* (a finished shape other tools read).
- Why STL is written from the modelling kernel rather than from what is drawn on screen,
  and why the glTF is closed too although a viewer does not need it to be:
  [`decisions/persistence-export.md`](decisions/persistence-export.md).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

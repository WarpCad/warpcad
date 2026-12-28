# Placing a shape

On a phone, the Library lives in a bottom sheet behind the **Library** tab; see [Using WarpCad on a phone or tablet](mobile.md#the-library).

WarpCad builds parts out of solids. The quickest way to get your first solid into a
project is to drag one out of the **Library** panel and drop it into the 3D view.

![The Library panel with the Primitives section expanded](./screenshots/library-panel.png)

The Library has five sections, and the gesture is identical in all of them:

- **Primitives** — the basic solids you shape a part out of: Cube, Cylinder, Cone,
  Hexagon, Triangle, Tube, Sphere.
- **Hardware** — ready-made, real-world fasteners at their real sizes: Bolt / screw, Nut,
  Washer, Bearing.
- **Kit Parts** — the general-purpose building blocks: Board, Board Frame, Anchor.
- **Raspberry Pi** — real Raspberry Pi boards and accessories at their real
  dimensions: the board itself, cameras, HATs, the cooling fan and five screens.
- **Text** — a word or label as a thin 3D solid, for naming a part or embossing a
  mark.

**Hardware, Kit Parts, Raspberry Pi and My parts rows remember your last choice.** Edit a placed
Bolt / screw into an `m2.5` socket cap in the Inspector, and the next Bolt / screw you drag in
starts as that screw; a **↺** button on the row puts it back. **Primitives and Text always start
from their defaults**, and neither Undo nor an AI edit changes what the next drag drops. See
[The Library remembers your last choice](hardware-library.md#the-library-remembers-your-last-choice).

## Where the Library panel is

- **On a laptop or tablet**, the Library is the column down the left-hand side of the
  window. It is always there — nothing to open.
- **On a phone**, there is not enough width for a permanent column, so the Library
  lives in a sheet along the bottom of the screen. Tap the **Library** tab (the bar
  with the grab handle) to slide the sheet open. You have to open the sheet *before*
  you start dragging — you cannot drag a row that is not on screen. Once a drag has
  started the sheet stays put; it will not close underneath your finger.

## When the window is narrow

![The Library as a column of icons down the left of a tablet-width window.](./screenshots/library-icon-rail.png)

Between a laptop and a phone (a tablet, or a desktop window about 800 to 1,000 px wide) the
Library turns into a narrow column of icons. It holds the same rows in the same order, and a thin
divider separates the sections. Hover an icon, or press and hold it on a touch screen, to see its
name. Dragging an icon into the 3D view places the part exactly as dragging a full row does.

To change a part's settings, **tap the icon without dragging**. A small panel opens beside the
column with the row's name, its lists (Type and Size, for example) and **Reset**:

![The Bolt icon tapped: a panel with its Type and Size lists open beside the icon column.](./screenshots/library-row-popout.png)

You can drag from that panel too. It fades while you drag so you can see where you are dropping,
then comes back. Press **Escape** to close it. The **?** at the top of the column opens help.
Importing a file is in the **File** menu ([Importing a model file](import.md)).

**Example**

1. On a tablet, or in a window about 900 px wide, the Library is a column of icons. Hover (or
   long-press) an icon to see its name.
2. Drag the Cube icon into the 3D view and release to place a cube.
3. To pick a bolt size first, tap the Bolt icon without dragging. In the panel that opens, choose
   **Socket cap** under Type, then **M5** under Size (hex bolts start at M10). Drag the Bolt row
   from that panel into the view.
4. Press Escape to close the panel.

### Narrower still: section buttons

![The Library as a column of section buttons, with Hardware tapped and its list open beside the column.](./screenshots/library-section-popout.png)

In a window narrower than that (about 650 to 790 px wide) the column of icons gives way to one
button per section: **Primitives**, **Hardware**, **Kit Parts**, **Raspberry Pi**, **Text** and
**My parts** (with how many parts you have saved). Tap a button to open that section's list beside
the column, over the 3D view. The list is the full Library section, with names, lists and
**Reset**, so you can choose a size and drag from it just as you would from the full Library.

Only one list is open at a time: tapping another button switches to it. While you drag, the list
fades so you can see where you are dropping, and it comes back when you let go, so you can place
several parts in a row. Tapping the 3D view outside the list closes it and still selects as usual.
The **?** and **⋯** buttons stay at the top of the column.

**Example**

1. Narrow the window to about 760 px. The Library becomes a short column of section buttons.
2. Tap **Hardware** to open its list.
3. Drag a Nut into the view. The list fades while you drag and comes back when you let go.
4. Tap **Hardware** again, or press Escape, to close the list.

## Placing your first shape

![The empty scene: the Library panel on the left, an empty grid in the 3D view](./screenshots/empty-scene.png)

1. Find the **Primitives** section at the top of the Library panel. It lists seven
   basic solids: Cube, Cylinder, Cone, Hexagon, Triangle, Tube and Sphere.
2. Press and hold on the **Cube** row — a mouse press, or a finger, both work.
3. Keep holding and drag toward the 3D view. A small label follows your pointer while
   you are still over the panel.
4. As soon as you cross into the 3D view, the label is replaced by a **translucent
   preview of the actual cube**, sitting on the grid, following your pointer.
5. Let go. The cube is placed at exactly the spot you released, sitting on top of the
   grid, and it is highlighted to show it is now the selected object.

![Dragging a Cube out of the Library onto the grid and letting go](./media/primitive-drag-cube.gif)

![The cube once placed, selected and sitting on the grid](./screenshots/primitive-drag-cube-end.png)

Mid-drag, before you let go, the preview is a translucent copy of the shape and the
document has not changed yet:

![A translucent sphere preview following the pointer over the grid, with seven solids already placed](./screenshots/primitive-ghost-preview.png)

Every solid in the Primitives section, placed in a row:

![One of each primitive — Cube, Cylinder, Cone, Hexagon, Triangle, Tube and Sphere — side by side on the grid](./screenshots/primitive-gallery.png)

The **Sketch** row sits among the primitives but works differently: it opens the sketch
editor instead of dropping a solid (see [Sketch mode](sketch-mode.md)).

![The Sketch row in the Library](./screenshots/primitive-sketch-row.png)

That is the whole gesture. It is the same one for every row in the panel — in both
sections — so once you have placed a cube you already know how to place a sphere, or a
bolt.

## Placing a second shape

Repeat the drag with a different row — say **Sphere** — and drop it somewhere else on
the grid.

![Placing a cube, then a cylinder — both stay on the grid](./media/primitive-drag-two.gif)

You will now have two separate objects. Dropping the sphere does not move, replace or
hide the cube: **each drop adds a new, independent object, and everything you placed
earlier stays exactly where you put it.** If you ever see an earlier object vanish
when you drop a new one, that is a bug worth reporting.

## Placing a hardware part

Underneath the Primitives rows is a second section, **Hardware**: Bolt, Nut, Washer and
Bearing. These are not shapes you size yourself — they are real fasteners at their real
dimensions, the sizes you would actually buy.

1. Scroll down in the Library panel (or in the phone sheet) past Primitives to the
   **Hardware** section.
2. Drag **Bolt / screw** into the 3D view exactly the way you dragged a Cube. The preview that
   follows your pointer is the bolt itself — its hex head and its thread — not a
   placeholder box, so you can see how it is sitting before you let go.
3. Release. Like a primitive, it lands at the spot you released, resting on the grid,
   and it is selected.

From there it behaves like anything else you have placed: click it to select it, drag
the gizmo to move or turn it, line the next thing up against it with the guide lines
above, and use it as an operand for Union or Subtract.

What you get by default:

| Row | What you get | Default |
| --- | --- | --- |
| Bolt / screw | A bolt or screw of the Type you pick beside the row (metal only — its clearance envelope is a hidden part) | Hex head, M10, 20 mm thread |
| Nut | A hex nut | M4 |
| Washer | A flat washer | M6 |
| Bearing | A deep-groove ball bearing | 608 (⌀22 × ⌀8 × 7 mm) |

Select a placed bolt and the Inspector shows what it is made from — `spec`, `length`,
`fit` — and you can change them there: `spec` and `fit` are dropdowns of the sizes and
clearance classes the size table has, and `length` is a number box. The bolt is rebuilt in
place. See [Changing a part's model or size](selection-and-inspector.md#changing-a-parts-model-or-size).

> **Note:** a bolt's outline is its **metal** — head and thread, gray and silver. Its
> clearance envelope is a hidden part named `tap`: still there, still the size that lets
> a bolt actually fit through a hole rather than jam in one, but not part of what you
> see or what a plain Subtract uses by default. See
> [Cutting with just one part of a multi-part shape](booleans.md#cutting-with-just-one-part-of-a-multi-part-shape)
> for how to address it.

For the sizes each Hardware row offers, the hidden `tap` clearance and the screw family, see
[Hardware, kit parts and Raspberry Pi parts](hardware-library.md).

The **Gears** section, folded shut until you tap it, places gears the same way: see
[Gears](gears.md).
The **Threads** section below it works the same way: see [Threads](threads.md). **Hinges** do too: see [Hinges](hinges.md).

## Placing a kit part

Below Hardware is **Kit Parts** — general-purpose blocks you build enclosures and
brackets out of:

| Row | What you get | Default |
| --- | --- | --- |
| Board | A flat slab with rounded corners | 40 × 30 mm, 1.62 mm thick, 3 mm corners |
| Board Frame | The same slab with a rectangular window cut out of it | 40 × 30 outer, 30 × 20 window |
| Anchor | A post with a matching hole, as one two-part item | ⌀10 × 10 mm |
| Phone | A phone-in-case stand-in to subtract from a plate: a group of `body` and `plateau` parts, with a **Model** and a **Case** dropdown beside the row ([how](hardware-library.md#cutting-a-pocket-for-a-phones-camera-plateau)) | iPhone 17 Pro in a Slim case: 74.9 × 153 × 10.25 mm, plateau 71.9 × 44 × 4.43 mm (the 4.43 mm height is Apple's drawn figure; the rest are estimates) |

1. Scroll down past Hardware to the **Kit Parts** section.
2. Drag **Board** into the 3D view exactly the way you dragged a Cube.
3. Release. It lands at the spot you released, resting on the grid, selected.

## Placing a Raspberry Pi part

The last section, **Raspberry Pi**, holds seven rows of real parts at their real dimensions —
useful as the thing you design a case *around*, and as an operand for Subtract when you
want a cut-out that something actually fits through.

1. Scroll down to the **Raspberry Pi** section.
2. Drag **Raspberry Pi** into the 3D view. Before you start the drag, use the row's
   **Model** dropdown to choose Pi 4 or Pi 5 — the preview and the placed board both
   reflect whichever is selected, so you can see which board you are getting before you
   let go.
3. Release to place it, exactly like a primitive.

Three rows have that dropdown, because each one stands for several parts:

| Row | Dropdown | Choices | Default |
| --- | --- | --- | --- |
| Raspberry Pi | Model | Pi 2 / B+, Pi 3, Pi 4, Pi 5 | Pi 4 |
| Camera Module | Model | Camera v1, v2, v3, HQ Camera, Arducam HQ | Camera v3 |
| Raspberry Pi Screen | Screen model | 7-inch Touch Display, Touchscreen 2, HyperPixel 4, Mini PiTFT, PiTFT 2.2, PiTFT 2.4 | 7-inch Touch Display |

Your choice sticks until you change it, so placing three Pi 5s means picking the model
once, not three times. Every other row is a single fixed part with nothing to choose.

The rest of the section is accessories: **HAT**, **HAT Standoff**, **Spacer** and **Active
Cooling Fan**.

### Placing a screen

All six screens are behind the one **Raspberry Pi Screen** row. A placed screen is named
after the screen you chose (**Touchscreen 2 1**, not "Raspberry Pi Screen 1"), and has the
same parts it always had.

1. Open **Library → Raspberry Pi**. Next to **Raspberry Pi Screen** choose **Screen model:
   Touchscreen 2**, then drag it onto the grid. The preview is the Touchscreen 2, and it
   lands where you let go.
2. Changed your mind? Select the placed screen, and in the Inspector change **Screen model**
   to **Mini PiTFT**. The group rebuilds in place as the new screen. It stays where it was,
   and one **Undo** brings the Touchscreen 2 back.

![The Raspberry Pi Screen row's Screen model dropdown open, listing the six screens.](./screenshots/library-rpi-screen-models.png)

Changing to a *different* screen can break an [Align](snap-align.md) that used one of the
old screen's parts, such as a Pi aligned onto the Touchscreen 2's `piMountingPost1`. The
six screens are separate products with no parts in common, so the app does not guess a
replacement. It shows the usual repair dialog, and you choose a part or remove the Align.

Projects saved before this row existed, when each screen had its own row, open unchanged.

> **Each part is placed on its own, not attached to a board.** Dragging in a HAT or a
> screen gives you that part by itself, resting on the grid wherever you dropped it —
> it does not arrive already mounted on a Pi, and placing a Pi afterwards does not pull
> it into position. That is deliberate: mounting one part onto another is its own
> step, so you can see and undo it. Place both parts, select them, and use **Align**
> to bring them together — see [Precise placement: Align](snap-align.md).

### Mounting holes

Boards come with their mounting holes **drilled through**, so you can see the grid through
them. A Raspberry Pi has four 3.25 mm holes (a Pi 5 also has two fan-mount holes), and the
HAT, PiTFT and Camera Module boards carry theirs too. The camera holes are smaller: 2.2 mm on
Camera v1, v2 and v3, 2.5 mm on the HQ Camera (30 mm apart, centre to centre) and 3.25 mm on the
Arducam HQ.

Each hole is also kept as a hidden part, so you can snap to it or cut with it:

1. Drag **Raspberry Pi**, set to **Pi 5**, into the 3D view. The board shows four mounting
   holes at its corners, plus two fan holes.
2. To line a Camera Module up with a hole, drag **Camera Module** in as well, then select
   both and use **Align** — the holes are among the parts you can pick (see
   [Precise placement: Align](snap-align.md)).
3. To cut matching holes into your own case, select the Pi, tick **Show hidden parts** in
   the Inspector, tap `hole1`, and use it as a Subtract operand (see [Booleans](booleans.md)).

A placed Raspberry Pi board's **Model** can be changed afterwards too, from the
Inspector's dropdown — the board is rebuilt in place, and anything that depends on a part
the new model lacks is caught before it breaks. See
[Changing a part's model or size](selection-and-inspector.md#changing-a-parts-model-or-size).

## Placing a text label

The **Text** section, last in the Library, has one row: **Text**. It makes a flat,
raised 3D label out of a string — handy for naming a part or marking a face.

1. Scroll down to the **Text** section.
2. Drag **Text** into the 3D view exactly the way you dragged a Cube and release.
   A label reading **Label** lands where you let go, resting on the grid, selected.
3. In the **Inspector**'s *Parameters* section, click the **Text** field, type your own
   wording — say `Hello` — and press Enter. The label rebuilds in place at the new
   width. (On a phone, close the Library sheet first so the Inspector is showing.)
4. Adjust **Size** (the height of a capital letter), **Stroke width** or **Height** (how far
   the label stands up), all in mm. **Stroke width** is how far each line of a letter reaches to
   **either side** of its path, so the line is **twice that across**: at the default `1.5` the
   upright of an `l` is 3 mm wide. For strokes 1 mm wide, type `0.5`.

![A Text label placed on the grid, with its Text field showing in the Inspector](./screenshots/text-label-placed.png)

To select a label later, click or tap anywhere on it, including the gaps between letters and
a few pixels around its edge. You don't have to hit a stroke of a letter. For example, after
placing **Label**, click empty grid to deselect, then click the space between the **b** and
the **e**: the label is selected and the Inspector shows it again.

Good to know: the lettering is a single-line stroke font, so letters are drawn with a
constant-width stroke rather than outlined shapes. A dot (in `i`, `j`, `!`, `?`, `.`, `:` and
`;`) comes out as a diamond with a hole in the middle. Only plain keyboard characters are
supported — anything else shows as `?`. The Text field cannot be empty; an empty value
is refused with a message and the label keeps its previous wording.

Every label is a closed solid, so it exports, prints in pieces and can be cut into another
shape. To engrave one, lower a label until it dips into the top of a plate, select the plate
and then the label, and press **Subtract**.

## Lining a shape up with one you already placed

Once there is something on the grid, dropping the *next* thing beside it gets help. As
your preview comes near an existing object, **dashed guide lines appear on that object**
and the preview jumps a little to line up with them. Let go while the lines are showing
and the shape lands exactly on that alignment, not at the raw spot your pointer was
over.

Try it:

1. Drag a **Cube** into the 3D view and drop it. Nothing special happens — with an empty
   grid there is nothing to line up against.
2. Now drag a **Cylinder** in, and move it slowly toward the cube rather than dropping it
   straight away.
3. As you get close, one or two dashed lines appear **on the cube** — running through its
   middle, or along one of its faces — and the cylinder's preview snaps onto them.
4. Let go. The cylinder is placed lined up with the cube: sharing its centre line,
   sitting flush with one of its faces, or resting right up against it, depending on
   which line you were nearest.

![Dragging a cylinder toward a cube: guide lines light up and the cylinder snaps flush](./media/placement-snap-guides.gif)

![A dashed guide line on the cube while the cylinder preview hovers beside it](./screenshots/placement-snap-guides-still.png)

Reading the lines:

- A **long-dashed** line runs through the middle of the object. Snapping to it puts the
  two objects' centres on the same line — this is the one you want for dropping a washer
  onto a bolt, or centring a part on a plate.
- A **short-dashed** line runs along one of the object's faces. Snapping to it either
  lines the two faces up with each other, or butts the new shape right up against that
  face with no gap.

The lines only appear when your preview is genuinely **near** the object — within about
half an inch on screen. They only assist with placement across the grid (left/right and
front/back), never with height, because a drag always drops onto the grid. And they only
ever measure against the object your preview is nearest to, so a crowded scene does not
fill up with lines.

If you would rather place a shape somewhere close to another one *without* it lining
itself up, either drop it further away and move it in afterwards, or zoom in first —
"near enough to snap" is a distance on your screen, so zooming in makes it a smaller
distance on the model and gives you finer control.

## Selecting what you placed

- Click (or tap) an object in the 3D view to select it. Only the object you clicked is
  selected; the highlight moves rather than accumulating.
- Click empty space — anywhere on the grid with no object on it — to clear the
  selection.

A short drag inside the 3D view orbits the camera instead of selecting, so you can
turn the scene around without losing your selection by accident. See
[Moving around the 3D view](viewport-navigation.md) for the rest of the camera
controls.

> **Coming next:** selecting an object will also open an Inspector showing its
> dimensions, and attach a move/rotate gizmo you can drag. Today, selecting
> highlights the object.

## Where shapes land

- The drop point is projected onto the **grid plane**, so a shape always lands on the
  ground rather than floating at an arbitrary height.
- Shapes rest **on** the grid — the bottom face sits at zero, not the middle of the
  solid — which is what you want when you are about to stack something on top.
- Zoom affects how far a given amount of pointer movement travels in millimetres.
  Zoom in before dropping if you want to place something precisely; the scale bar in
  the corner of the 3D view tells you what you are working at.

## What each Primitives row gives you

Every shape arrives at a sensible default size in millimetres, which you can change
later. (The Hardware rows' defaults are in the table further up.)

| Row | What you get | Default |
| --- | --- | --- |
| Cube | A box | 40 × 40 × 40 mm |
| Cylinder | A round rod or disc | ⌀40 × 50 mm |
| Cone | A cone, tapering to a point | ⌀40 base × 50 mm |
| Hexagon | A six-sided prism (nut-shaped) | ⌀40 across corners × 20 mm |
| Triangle | A triangular prism | 45 mm sides × 30 mm |
| Tube | A hollow cylinder — a pipe | ⌀40 outer, ⌀26 bore × 50 mm |
| Sphere | A ball | ⌀40 mm |

## If a drop does not land

Releasing outside the 3D view — back over the Library panel, over the header, or off
the edge of the window — cancels the placement and nothing is added. The preview
disappears and you can start again.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

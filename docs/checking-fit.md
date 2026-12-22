# Checking that parts fit

**Printing your model?** [3D printing: from model to slicer](3d-printing.md) puts the steps in order.

When a case has to clear a board, or a lid has to clear a connector, you want to know whether it
fits, both where it ends up and on the way there. **Show collisions** turns red whatever a shape runs
into while you move it, **Overlap** shows where parts hit as they stand, the **Tilt test** covers a
part you rock into place, and the rest of this page shows how to look through or into a shape and
check by eye.

## See collisions while you move a part

Move a shape and whatever it runs into turns red, so you can test a fit the way you would move real
parts, and **Undo** puts the shape back. This is **Show collisions**, on unless you switch it off.

- **While you drag** an arrow or a ring, each shape or part the moving shape touches is tinted red,
  whole. The same happens while you drag a new shape out of the Library. It follows the pointer a
  few times a second, so on a detailed model it can trail a little.
- **When you let go**, or type a new **Position** or **Rotation**, the space the two share is drawn
  red on top of the model, and a note above the moved shape names what it hits.
- **The red goes** when you select something else, change the model (**Undo** included), or switch
  Show collisions off.

Faces that only touch are not a hit, hidden shapes and parts are left out, and nothing is added to
History. This suits a part that drops or slides into place. For one you rock in about an edge, use
the [Tilt test](#check-a-part-that-tilts-into-place). While the Tilt test is open it draws its own
red and this one stays off; while **Overlap** is open, the hits it already draws are left to it.
When more than seven shapes are near the one you move, the nearest seven are checked.

![A small cube lowered into the first USB jack of a Raspberry Pi 5: the shared part is drawn red and a note above the cube reads "Hits Raspberry Pi 1 › usb1".](./screenshots/checking-fit-collisions.png)

### Worked example: lower a cube onto a USB jack

All sizes and positions are in millimetres.

1. Open the **Library**, find **Raspberry Pi**, set the board to **Pi 5** and drag it into the 3D
   view. In the Inspector set **Position** to X `42.75`, Y `27.5`, Z `8`.
2. Drag a **Cube** in. Set its **Size** to X `8`, Y `8`, Z `8` and its **Position** to X `79`,
   Y `29`, Z `28`. It hangs above the first USB jack.
3. With the cube selected, drag the blue **Z** arrow downwards. As the cube reaches the jack, the
   jack turns red.
4. Let go about 10 mm down. The space they share stays red and the note reads
   **Hits Raspberry Pi 1 › usb1**.
5. Press **Undo**. The cube jumps back up and the red is gone.
6. To switch this off, open the gear menu (**⚙**) on the navigation pad and turn off
   **Show collisions**. It stays off on this device until you turn it on again.

## Find where parts hit

**Overlap** answers "do these hit each other, and where?" Everywhere they share space is drawn red,
on top of the model, and listed by part with its volume and size. It checks the shapes **where they
are now**, which is the right check for a part that drops straight into place. A case that has to be
rocked on can clear once seated and still hit on the way in: use
[Check a part that tilts into place](#check-a-part-that-tilts-into-place) for that.

![A cube through the Ethernet jack of a Raspberry Pi 5: the shared part of the jack is drawn red, and the list reads "1 overlap, Cube 1 × Raspberry Pi 1 › ethernet, 336 mm³, 2.0 × 14.0 × 12.0 mm".](./screenshots/checking-fit-overlap.png)

1. Select **2 to 8** shapes. A group counts as one shape, and its parts are listed by name.
2. Tap **Overlap** in the toolbar. On a phone, a tablet or a narrow window it is in the
   **Arrange** group: tap **Arrange**, then **Overlap**.
3. Read the list: each line names the two shapes and the part that is hit, then the volume and the
   size along X, Y and Z. Tap a line to bring that spot to the middle of the view; it blinks.
4. Move things until it is clear. Select **one** of the checked shapes, move it with the arrows or
   type a position, and the check runs again. Selecting anything else, or nothing, closes it.
5. With nothing hit, the list says **No overlaps** and how close they come, for example
   **closest gap 0.4 mm, Cube 1 to Raspberry Pi 1 › usb1**.
6. Tap **Done**, press **Esc**, or tap **Overlap** again.

**Include clearance zones** also checks the hidden space a plug needs, such as a Raspberry Pi's
`clearance-ethernet`. Those lines are marked **plug clearance**: nothing solid touches there, but a
cable would not go in. Faces that only touch, or miss flush by less than 0.01 mm, are not an overlap
(see [Combining shapes](booleans.md#faces-that-miss-flush-by-less-than-001-mm)). The red also shows
through a [Section](#cut-the-model-open) cut, so an overlap on the cut-away side is not lost.
Nothing is added to History or Undo.

![Overlap on a cube through the Ethernet jack turns the shared part red; the cube is then selected alone and dragged along X until the red clears and the list reads No overlaps.](./media/checking-fit-overlap.gif)

### Worked example: move a wall off the Ethernet jack

All sizes and positions are in millimetres. The cube stands for a piece of a case wall.

1. Open the **Library**, find **Raspberry Pi**, set the board to **Pi 5** and drag it into the 3D
   view. In the Inspector set **Position** to X `42.75`, Y `27.5`, Z `8`.
2. Drag a **Cube** in. Set its **Size** to X `4`, Y `14`, Z `12` and its **Position** to X `88`,
   Y `10`, Z `8`, so it cuts into the outer end of the Ethernet jack.
3. Select the cube, then tick the Pi's row in **Objects**, so both are selected.
4. Tap **Overlap**. The end of the jack turns red, and the list reads
   **Cube 1 × Raspberry Pi 1 › ethernet**, **336 mm³**.
5. Tick **Include clearance zones**. A second line, marked **plug clearance**, shows the cube is in
   the plug's way too.
6. Tap the cube's row in **Objects** and set **Position** X to `91`. The list now shows only the
   plug clearance line: the jack is clear, the plug is not. Untick **Include clearance zones** and
   it says **No overlaps**, with a closest gap of 1 mm to the jack.

## Check a part that tilts into place

A case that reaches below the board cannot be lowered straight on. You hook one edge and rock it
into place, and it can hit something on the way even though it clears once it is seated. The
**Tilt test** does the same move on screen: you pick the edge, drag one slider, and whatever the
part hits turns red. It only looks. Nothing in your project changes, and there is nothing to undo.

![The Tilt test on a case over a Raspberry Pi 5, tilted 10 degrees: the case is a see-through copy standing on its far edge, the ethernet jack is red where the screw post runs into it, and the panel shows the Tilt slider, the red marks, and "At 10°: Raspberry Pi 1 › ethernet" with the size of the overlap.](./screenshots/checking-fit-tilt-test.png)

1. Select the **one** part that tilts. Everything else you can see is what it is checked against, so
   hide whatever would not be there when you fit it (the eye beside its row in **Objects**).
2. Tap **Tilt test** in the toolbar. On a narrow window it is in the **Arrange** group.
3. Tap the edge the part rocks on. The straight edges are drawn over the part, and a tap near one
   takes it.
4. Drag **Tilt**, or type the angle. A curved arrow at the edge shows which way is positive: it
   lifts the part. What it hits turns red while you drag. When you let go, the overlap itself is
   drawn in red and the list names each part with its size, for example
   **At 10°: Raspberry Pi 1 › ethernet (138 mm³)**.
5. Read the marks under the slider. Red bars show every angle at which something is hit; tap one to
   jump to the middle of it. A dashed bar is something the part already overlaps where it sits. They
   take a moment to appear on a detailed project.
6. Tap **Done**, or press **Esc**.

The slider goes both ways, and tilting the wrong way pushes the part down into whatever is under it,
so expect red on that side. Look at the side you lift towards.

**Include plug clearance** also checks the hidden space a plug needs, such as a Raspberry Pi's
`clearance-ethernet`. **Change edge** goes back to step 3. If the model changes while the test is
open (a connected agent edits it, say), the test ends and says so.

The marks come from checking the range in small steps, so that no point of the part moves more than
0.2 mm from one step to the next. A rib or lip thinner than that can slip between two steps unseen.

![Choosing Tilt test on the selected case, tapping its far bottom edge and dragging the Tilt slider until the ethernet jack turns red, then Done.](./media/checking-fit-tilt-test.gif)

### Worked example: fit a case past the ethernet jack

All sizes and positions are in millimetres. The case is a lid, two walls and a screw post.

1. Open the **Library**, find **Raspberry Pi**, set the board to **Pi 5** and drag it into the 3D
   view. In the Inspector set **Position** to X `42.75`, Y `27.5`, Z `8`.
2. Drag four **Cube**s in and give each a **Size** and **Position**:

   | Cube | Size X, Y, Z | Position X, Y, Z |
   |---|---|---|
   | Lid | `110`, `76`, `2` | `41`, `28`, `21` |
   | Far wall | `2`, `76`, `30` | `-13`, `28`, `7` |
   | Near wall (jack end) | `2`, `76`, `30` | `95`, `28`, `7` |
   | Screw post | `8`, `12`, `3` | `90`, `10`, `-6.5` |

3. Select all four, the lid first (tick them in **Objects**, or Shift-click), and tap **Union**. This is the case. Seated, it touches nothing.
4. With the case selected, tap **Tilt test**. Tap the bottom edge of the far wall, the end away
   from the jacks, on its outer side.
5. Drag **Tilt** slowly towards `10`. Near 4° the ethernet jack turns red, and on release the list
   names it. The red bar right of the middle runs from about 4° to 13°: that is where the post hits.
6. Tap **Done**, then **Undo** to take the Union apart. Select the screw post, set **Size** X to `3`
   and **Position** X to `92.5`, so it is a short boss against the wall, and **Union** the four again.
7. Run the **Tilt test** on the same edge. The list reads clear all the way up, and there is no red
   bar right of the middle.

## See through a case

Any shape, or any one piece of a shape, can be made see-through. The board, the connectors
and anything else inside it then show through, and you can check by eye whether a jack
reaches the wall.

![A Raspberry Pi 5 inside a see-through cube: the board, its USB and ethernet jacks and its headers show through the cube's 30 % opaque walls, and the Inspector's Color section shows Opacity 30 % with See-through pressed.](./screenshots/checking-fit-see-through.png)

To make a shape see-through, select it and use the **Opacity** row under the swatch in the
**Color** section of the Inspector:

- **See-through** is a one-tap chip. It sets the opacity to **30 %**. Tap it again, once the
  shape is below 100 %, and it goes back to **100 %**.
- **The Opacity slider** runs from **10 %** to **100 %** in steps of **5 %**, with the number
  beside it. While you drag, the shape in the 3D view changes with your finger or pointer, and
  nothing is recorded until you let go. Letting go is one step in **History** and one press of
  **Undo**. With a keyboard, each arrow press is one step. Below 10 % a shape is too faint to find
  or click again, so the slider stops there.
- **Reset** puts the colour and the opacity back together, to what the shape would be without
  your changes.

Setting only the opacity keeps the colour the shape has. A Cube you never coloured follows the
theme, so set its Opacity to 50 %, switch **File ▾ → Appearance…** to Light, and it takes Light's
colour and stays see-through. A Washer stays gray, and a colour you picked stays as you picked it.
Setting only the colour afterwards keeps the opacity.
A shape that is made of parts in several colours, such as a Raspberry Pi or a group of coloured
shapes, keeps each part's own colour, and the Color readout says **Own colours** instead of a
single code.

A part with an opacity of its own is not changed when you set the whole shape. Drill into the part
(see [Selecting a shape](selection-and-inspector.md)) to set it alone. A part that is **hidden by
default** is always drawn faint, so its Opacity control is switched off and says why.

In the **Objects** list, a row whose shape you made see-through shows a small swatch of its colour
over a checkerboard, so you can tell which shapes are see-through when nothing is selected.

### Worked example: check a Pi 5 inside a case

All sizes are in millimetres.

1. Open the **Library**, find **Raspberry Pi**, set the board to **Pi 5** and drag it into the
   3D view.
2. Select the board and note its **Position** X, Y and Z in the Inspector. Drag a **Cube** into the
   view and select it. Set its **Size** to X `95`, Y `67`, Z `25`, and set its **Position** to the
   same X, Y and Z as the board, so the cube is centred on the board and a little taller than its
   connectors.
3. With the cube still selected, tap **See-through** in the Color section. The cube turns 30 %
   opaque, the readout beside **Opacity** says `30 %`, and the board and its USB and ethernet
   jacks show through it.
4. Drag the **Opacity** slider to `60 %` for a stronger outline of the case.
5. Press **Undo** twice to step back to the solid cube, or tap **Reset** to make it solid and drop
   its colour at once.
6. To make just the board's ethernet jack see-through, select the board, click it a second time
   to drill into the jack, and set **Opacity** to `50 %`. The rest of the board is unchanged.

## Cut the model open

**Section** slices the live view with a plane so you can look inside a closed case. It changes only
what you see: nothing is added to History, Undo or an export.

To look inside a case, open the navigation controls (bottom-left of the 3D view) and tap **Section**.
Choose the **Y** axis, then drag the slider until the cut reaches the board. Tap **Section** again, or
press **Esc**, to turn the cut off.

1. Put a Pi 5 and a case over it in the scene. Open the navigation controls (bottom-left of the 3D
   view; on a phone or tablet they are the one icon there, so tap it first) and tap **Section**, the
   button after **Select** (or press **Shift+S** on a laptop). The button needs at least one body;
   with none it stays disabled. It is not offered while sketching, to leave room to draw. Shortcuts
   are off while a dialog is open. While Section is on and the controls are put away, a small dot on
   the icon says so.
2. Choose **Z** (the default, which looks down into a case from above), **X** or **Y**. **Flip** keeps
   the other side.
3. Drag the round handle in the 3D view down until the plane passes through the ethernet jack (about
   10 mm above the board's underside), or move the slider, or type an offset in mm. All three change
   the same number, and the chip at the top of the view reads `Section Z = 10 mm`.
4. Tick **Only selected** with the case selected, so the case is sliced and the board stays whole.
   With nothing selected the chip reads `Section: nothing selected`.
5. Orbit to look at the cut. Where the case wall crosses the jack's orange body, the two overlap.
6. Tap **Off** (or press **Esc**) to put the model back. Opening the **Split** sheet also turns
   Section off, and the chip says so.

**Esc acts on the menu or field in use first.** With Section on, an open **File** menu, the
**Views** picker, a half-finished rename or an edit in the offset field takes the key, and Section
stays on. Example: turn Section on, double-click a body's name in the inspector, type a new name,
and press **Esc**. The old name returns and the cut stays. Press **Esc** again to turn Section off.
The docked Assistant works the same way.

![A Z section through a case over a Raspberry Pi 5 at 10 mm: the case is cut open, the cut faces are filled in the section colour, and the panel shows Z, Flip, the offset slider and field, and Only selected.](./screenshots/checking-fit-section.png)

On a laptop the panel opens beside the navigation controls. On a phone or tablet it is a compact sheet
across the top of the 3D view, and **Fold** shrinks it to just the slider so the model stays visible. A click on the cut-away part of a body goes through to what is
behind it.

## Ask the Assistant

The Assistant can do the same checks, and show you the answer. It can make a shape see-through,
read which parts overlap and by how much, and draw the overlaps in red on a picture.

1. Open the Pi 5 and case from the worked example above, then open the **Assistant**.
2. Ask: *Make the Pi case 30 % see-through and show me where it hits the board.*
3. The Assistant makes the case 30 % opaque. You can see it change in the 3D view.
4. It checks the clearance, including the hidden space a plug needs, and replies with the parts
   and the size of each overlap, for example "Pi case × Raspberry Pi › ethernet, 101 mm³".
5. It then takes a picture with the overlap drawn in red, on top of everything else, and shows it
   in its reply.
6. Press **Undo AI turn** to make the case solid again.

### A part that tilts into place

A case that has to be rocked onto the board can clear it seated and still hit it on the way in. The
Assistant checks that too, with the same Tilt test you can run by hand.

1. With the Pi 5 and case open, ask: *The Pi case tilts on about its bottom edge away from the
   jacks. Does it hit anything on the way?*
2. The Assistant lists the case's edges (`describe_body`) and picks the one you described.
3. It sweeps the tilt from -45° to 45° (`check_clearance` with `tilt`, no angle) and replies with
   the part and the angles, for example "The case hits Raspberry Pi › ethernet from 6° to 18°".
4. It then takes a picture at the worst angle (`capture_view` with `tilt`), the case drawn turned
   and the overlap in red.

The check reads the project and writes nothing, so there is nothing to undo. A very detailed
project can take several seconds to sweep. A feature thinner than 0.2 mm can slip between two
sampled angles. Over MCP the sweep works but the picture does not, since a connected file has no
viewport.

Nothing the Assistant changes is hidden from you: each change is a row in **History** marked as
the Assistant's, and a connected agent (see [Connect an agent](mcp.md)) does the same through its
`set_color`, `check_clearance` and `capture_view` tools.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

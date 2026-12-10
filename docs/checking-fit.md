# Checking that parts fit

When a case has to clear a board, or a lid has to clear a connector, you want to see the
parts inside it. These pages show how to look through a shape and check the fit.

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

Setting only the opacity keeps the colour you can see. A Cube that was the app's default blue
stays that blue, and a Washer stays gray. Setting only the colour afterwards keeps the opacity.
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

1. Put a Pi 5 and a case over it in the scene, then tap **Section** under the view cube (or press
   **Shift+S** on a laptop). The button needs at least one body; with none it stays disabled.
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

![A Z section through a case over a Raspberry Pi 5 at 10 mm: the case is cut open, the cut faces are filled in the section colour, and the panel shows Z, Flip, the offset slider and field, and Only selected.](./screenshots/checking-fit-section.png)

On a phone the panel opens as a compact sheet under the Section button; **Fold** shrinks it to just
the slider so the model stays visible. A click on the cut-away part of a body goes through to what is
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

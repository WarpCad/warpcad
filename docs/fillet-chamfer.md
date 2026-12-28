# Rounding or bevelling an edge: Fillet and Chamfer

**Fillet** and **Chamfer** round or bevel the whole rim where a shape's flat top,
bottom, or side face meets its walls — a rounded-over box lid, a bevelled shelf
corner. They live on the same **Operations toolbar** as
[Union, Subtract and Intersect](booleans.md), [Group](groups.md) and
[Align](snap-align.md), as the sixth and seventh buttons.

## This rounds a whole face's rim, not one edge you click on

If you came here expecting to click a single edge of a shape and round just that
one edge, read this section before the rest — it explains why that isn't offered
and what you get instead.

WarpCad's geometry engine (`@jscad/modeling`) can only fillet or chamfer the
entire rim of one flat, axis-aligned face at once — the same limitation the
predecessor tool this app grew out of always had. There is no "pick one edge"
mode. Choosing **Top (+Z)**, for example, rounds *all four* top edges of a box
together, not whichever one you might have clicked. See
[the geometry kernel decision doc's own addendum](decisions/geometry-kernel.md#addendum-todocore-003-filletchamfer-and-bearing-spiked)
if you want the full technical reasoning for why arbitrary-edge fillets aren't
available, and what a future geometry engine would need to offer them.

| Button | What it does |
|---|---|
| **◠ Fillet** | Rounds the whole rim of the chosen face with a quarter-circle profile. |
| **◢ Chamfer** | Bevels the whole rim of the chosen face at a straight 45° angle. |

## You need exactly 1 shape selected

Fillet and Chamfer are a **single-object** tool, unlike every other button on
this toolbar. They stay dimmed and unclickable unless **exactly one** shape is
selected — not zero, and not two or more. Click one shape to select it, and
both buttons light up.

## The short version

Select the cube, press **Fillet**, choose **Top (+Z)** in the **Face** dropdown, type `3`
(mm) into **Radius (mm)**, and press **Fillet** in the popover: the top edges round off.

![Fillet on a cube: choose Top, type 3, press Fillet, and the top rim rounds off](./media/fillet-operation.gif)

## A worked example

1. Drag a **Cube** into the 3D view and click it to select it.
2. Click **Fillet**. A popover opens with a **Face** dropdown and a
   **Radius (mm)** field.
3. Choose **Top (+Z)** from the Face dropdown, and type `3` into Radius.
4. Click the **Fillet** button inside the popover. The cube's top rim rounds
   off — the top edges are now smoothly curved — while the rest of the cube
   stays sharp-edged. The popover closes, and the cube stays selected.
5. Click **Chamfer**, choose **Bottom (−Z)**, and set Radius to `2`. Click
   **Chamfer** inside the popover — the bottom rim now bevels at 45°.

![The Fillet popover with Face set to Top (+Z) and a radius of 3](./screenshots/fillet-popover.png)

Chamfer works the same way and bevels the rim instead of rounding it:

![Chamfer on a cube: the top rim is cut at 45 degrees](./media/chamfer-operation.gif)

Here are the two results side by side, a Fillet on the left cube and a Chamfer on the
right one, both with the top face chosen and a radius of 4:

![Two cubes seen from above, the left with a rounded top rim and the right with a bevelled one](./screenshots/fillet-vs-chamfer.png)

Both faces are now rounded or bevelled independently on the same cube. Fillet
and Chamfer can be used more than once on the same shape, and each use builds on
the last rather than starting over from the original sharp shape. Faces that
[share an edge](#two-faces-that-share-an-edge) are mostly refused the second time.

## The popover's fields

- **Face** — which flat, axis-aligned face's rim to round or bevel: **Top
  (+Z)**, **Bottom (−Z)**, **Front (+Y)**, **Back (−Y)**, **Right (+X)**, or
  **Left (−X)**. These are the six faces of the shape's own bounding box, named
  by which way they face — not "edges."
- **Radius (mm)** — how far the rounding or bevelling reaches, in millimetres.
  There's no default value: you have to type one before the popover's own
  Fillet/Chamfer button turns on. If the radius you type is too large for the
  shape — larger than (or equal to) the shape's own size along that
  direction — the operation is rejected and an explanation appears directly in
  the popover rather than only in the browser's own console. For example, a 45 mm
  radius on a part 40 mm across reads *A 45 mm radius is too large for this 40 mm
  part. Use a radius smaller than 40 mm.*
- **Cancel** closes the popover without changing anything. **Fillet**/
  **Chamfer** (the popover's own commit button, labelled to match whichever one
  you opened) applies the rounding or bevelling.

A radius of 45 on a 40 mm cube is refused like this, and the cube is left as it was:

![The Fillet popover showing the message for a radius of 45 on a 40 mm cube](./screenshots/fillet-error.png)

## Walls that slope or curve

Fillet and Chamfer need the walls next to the face to stand square to it, for at least as far back as the radius.
Where they lean, curve or twist there (most Lofts, a cone, a sphere), the operation is refused and the shape is left
alone. That covers:

- a wall that leans, twists or bulges, even where both ends are the same size, such as a Loft whose top is shifted
  sideways;
- a wall that widens towards the face by 0.1 mm or more;
- a leaning hole, a cross hole or a round hollow that reaches within the radius of the face;
- for Fillet only, a countersink or cone-shaped pocket in the face. Chamfer takes a small one.

A wall that is out by no more than 0.05 mm (less for a radius under 0.5 mm) is still accepted, and so is a block that
narrows very slightly towards the face. For a radius of 2 the popover reads:

> Fillet needs walls square to the face for 2 mm back from it, but here they slope or curve: pick another face, or on
> a Loft, add a slice with the same outline more than 2 mm past that end.

**Pick another face** if the shape has one with square walls: a cylinder takes a Fillet on its Top and Bottom, not
on its sides. **On a Loft,** give the end you want to round a short straight part. Try it on the
[block with four slanted sides](sketch-mode.md), 20 × 10 mm at the bottom and 16 × 6 mm at Z 6:

1. Select the block, click **Fillet**, leave **Face** at **Top (+Z)**, type **2** and press **Fillet**. It is refused.
   Press **Cancel**.
2. In the Inspector, press **Edit sketch**, open **Slices** and tap **＋ Slice**. Set the new slice's **Z** to `9`
   and press Enter. That is 3 mm past the top, more than the 2 mm radius.
3. With **Rectangle**, draw a third rectangle about the origin. Tap **Select**, tap its edge and set **Centre X** and
   **Centre Y** to `0`, **Width** to `16` and **Height** to `6`, the same as the top slice.
4. Tap **Done**. The block is now 9 mm tall, sloping for 6 mm and then straight for 3 mm.
5. Click **Fillet**, type **2** and press **Fillet**. The top rim rounds off.

The same works at the bottom, with the new slice below the lowest one. A radius can still be too large for the
narrow part of the outline; then the message says so instead.

A Loft that leans needs the new slice's outline shifted by the same amount as the end it extends. With a 20 × 10 mm
rectangle at Z 0 and another at Z 6 with **Centre X** `3`, add a third at Z `9.5`, also with **Centre X** `3`. A
3 mm Chamfer on **Top (+Z)** is then accepted.

## A step inside the radius

The radius must also stop short of the first step or floor behind the face: the shoulder round a raised block, the floor
of a pocket or blind hole, the underside of an overhang. A radius that reaches it is refused, the shape is left alone,
and the popover says how far in the step is. The number is a limit, not a promise: a narrow face can need a smaller
radius than that. Where walls also slope or curve, the message is about whichever is nearer the face.

Try it with a small block on top of a cube:

1. Drag a **Cube** into the view and, in the Inspector, set its **Position X** and **Y** to `0`.
2. Drag in a second **Cube**. Set its **Size** to `12`, `12` and `4`, and its **Position** to `0`, `0` and `42`. It
   now stands on the first one.
3. Hold **Shift** and click the first cube (on a touch screen, tick it in the Objects list), then press **∪ Union**.
4. Click **Fillet**, leave **Face** at **Top (+Z)**, type **5** and press **Fillet**. It is refused:

   > Fillet reaches 5 mm in from the face, but the shape has a step or floor 4 mm in: the radius must be less than 4 mm
   > here, or pick another face.

5. Change the radius to **3** and press **Fillet**. The top of the small block rounds off.

**Chamfer** says the same, and works the same way.

A step counts however little of the face it takes: a narrow lip, a shallow notch in an edge, a small pocket in the
middle. Try it with a pocket:

1. Drag a **Cube** into the view. In the Inspector, under **Parameters**, set its **Size** to `100`, `100` and `10`,
   and set its **Position** to `0`, `0` and `5`.
2. Drag in a second **Cube**. Set its **Size** to `5`, `5` and `4`, and its **Position** to `0`, `0` and `10`. It now
   dips 2 mm into the top of the first.
3. Click an empty part of the view, click the large block, then hold **Shift** and click the small one (on a touch
   screen, tick them in that order in the Objects list). Press **− Subtract**.
4. Click **Fillet**, leave **Face** at **Top (+Z)**, type **3** and press **Fillet**. It is refused: the Fillet
   rounds the pocket's rim as well as the outside edges, and 3 mm is deeper than the pocket.

   > Fillet reaches 3 mm in from the face, but the shape has a step or floor 2 mm in: the radius must be less than 2 mm
   > here, or pick another face.

5. Change the radius to **1.9** and press **Fillet**. The outside edges and the pocket's own rim are rounded.

Two kinds of step do not stop it. A step the rim cuts away completely is built as you would expect: a Chamfer cuts
deeper than a Fillet of the same radius, so it can clear a small notch in the edge that a Fillet would fill. And a step
of up to about 0.05 mm (less for a radius under 0.5 mm) is ignored: the rim cuts it off or fills it in.

## Two faces that share an edge

**Top** and **Bottom** never share an edge, so do both, in either order. Two faces that do, such as **Top** and
**Right**, are mostly refused the second time, because the first one left a slope along the shared edge. The exception
is a small **Chamfer** on both, with a radius under 1 % of the part's size. A **Fillet** beside a Chamfer is refused
in either order. Try it:

1. Drag a **Cube** into the view and set its size to 100 × 100 × 100 in the Inspector.
2. Click **Chamfer**, leave **Face** at **Top (+Z)**, type **0.5** and press **Chamfer**.
3. Click **Fillet**, choose **Right (+X)**, type **0.5** and press **Fillet**. It is refused. Press **Cancel**.
4. Click **Chamfer**, choose **Right (+X)**, type **0.5** and press **Chamfer**. Both faces are now bevelled.

To round every edge along one direction of a Cube instead, use its
[Corner radius](selection-and-inspector.md#what-it-shows).

## Older projects

A project saved by an earlier version may hold a Fillet or Chamfer that is now refused, because it was building the
wrong shape. The project still opens. That step, and anything that needs what it would have made, is left out of the
model, and a banner under the header names it:

> 1 step can't be built, so the model is shown without it: step 2 (Chamfer Top (+Z) 3 mm on Loft 1). Nothing was
> removed from your project.

Nothing is changed in your project: saving or downloading it writes the step back exactly as it was. **Show** opens
History at the step, where the reason is printed:

> can't be built: Chamfer needs walls square to the face for 3 mm back from it, but here they slope or curve: pick
> another face, or on a Loft, add a slice with the same outline more than 3 mm past that end.

A step inside the radius can be left out in the same way, where an earlier version cut off a small lip or filled a
small pocket ([A step inside the radius](#a-step-inside-the-radius)). Its History row gives that reason. To put the
Fillet or Chamfer back, suppress the step as below and add it again with a smaller radius.

**✕** hides the banner until you next open a project. The History row stays marked **broken**, and Export says what
the file will be missing.

Try the repair, here on a Loft with a 20 × 20 mm square at Z 0 and another at Z 10 with **Centre X** `3`, so its top
sits to one side:

1. Select the Loft and press **Edit sketch** in the Inspector. Open **Slices** and tap **＋ Slice**.
2. Set the new slice's **Z** to `13.5`, more than 3 mm past the top, and press Enter.
3. With **Rectangle**, draw a square. Tap **Select**, tap its edge and set **Centre X** `3`, **Centre Y** `0`,
   **Width** `20` and **Height** `20`, the same as the slice below it.
4. Tap **Done**. The Chamfer builds, the steps after it come back and the banner goes.

To give up the step instead, select it in History and press **Suppress**. If a later step changes the same body,
WarpCad says so, for example **Step 3 (Move Loft 1) needs Loft 1**: suppress that later step first. A later step
suppressed this way can't be turned back on while the step before it is suppressed, so you make that change again.
Deleting the body also removes the problem.

## What happens to the shape's size, in the Inspector

Rounding or bevelling a rim removes material — a filleted or chamfered shape is
measurably smaller in volume — but it does **not** shrink the shape's overall
footprint: the face you rounded still reaches exactly as far as it did before,
just with its corners eased rather than sharp. The Inspector's own Size fields
for the shape stay unchanged, since they describe the shape's own original
creation parameters, not its current rounded-off silhouette.

## Shapes with holes

If the face you pick has a hole in it, **the rim of the hole is rounded or
bevelled too**, not just the outside edge. Fillet and Chamfer work on the whole
face's rim, and a hole is part of that rim. The cut on a hole makes the hole
**wider** at the face by the radius you typed, the same way the outside edge is
cut back by it.

Try it:

1. In Sketch mode, draw a rectangle and then a smaller rectangle inside it, and
   mark the inner one as a hole (a 100 x 60 mm outer with a 50 x 20 mm hole works
   well).
2. Extrude the sketch 10 mm.
3. Select the extruded body.
4. Click **Chamfer**, set **Face** to **Top (+Z)**, type **2** as the radius and
   press **Chamfer**.

Both the outer edge and the edge of the hole come out bevelled by 2 mm:

![A rectangular plate with a rectangular hole, the top rim of both the outside and the hole bevelled](./screenshots/chamfer-with-hole.png)

Several holes, a hole near a corner, round holes, and an island standing inside a
hole all work the same way.

### When the face is too narrow

A radius has to stay under half the width of the face, at its narrowest part,
because the rim is cut in from both sides. A wider one is refused and the shape is
left alone, with the widest radius that works there. Try it:

1. Drag a **Cube** into the view, and in the Inspector set **Size X** to **4**, **Size Y** to **20** and
   **Size Z** to **20**.
2. Click **Fillet**, leave **Face** at **Top (+Z)**, type **3** and press **Fillet**. The popover says:

   > This face is too narrow for a 3 mm Fillet: the radius must be 1.99 mm or less here, or pick another face.

3. Type **1.99** and press **Fillet**. It builds.

The number is given in hundredths of a millimetre, and on a round face it can sit
a little under the largest radius that would still be accepted. On a face only a
hair wide, or one whose outline has many hundreds of corners, no number is given:
use a smaller radius, or pick another face.

### When the radius is too big for the wall

Because the cut eats into the material from **both** sides of a wall, a wall
between a hole and the outside edge (or between two holes) can only take a radius
under half its width. A larger radius is refused and the shape is left alone. For
a 2 mm wall and a radius of 1.5:

> Radius 1.5mm is too large for this face — the wall between a hole and the
> outside edge is only 2.00mm wide, and the rim cuts into it by 1.5mm from each
> side, so the two cuts would run into each other. Use a radius under 1.00mm.

A negative radius (a flare) goes the other way: it makes every hole smaller, and
one that is too small to take it is refused too:

> A 3mm flare closes a hole in this face — a flare shrinks every hole by 3mm on
> each side, and this one is too small to take it. Use a smaller flare, or fill
> the hole first.

## Not yet supported

- **Picking an edge directly.** As covered above, this isn't offered by the
  current geometry engine at all — only whole-face-rim rounding or bevelling.
- **A graphical face picker.** The Face field is a plain dropdown list rather
  than a clickable cube icon showing which face is which. A visual picker is a
  planned polish pass, not built yet.
- **A custom segment count for Fillet's curve.** The smoothness of the rounded
  profile uses a fixed internal default; there's no field to make it coarser or
  finer.

## Notes and gotchas

- **Units are millimetres**, as everywhere else in WarpCad.
- **A rounded Cube takes a rim fillet or chamfer on an end face.** A Cube with a
  [Corner radius](selection-and-inspector.md#what-it-shows) rounds the edges along its
  Rounded axis. Fillet the face across that axis (Top for the default Z) to soften the
  rim as well, for example a 38 × 25 × 20 mm block with 2 mm corners and a 1.5 mm Top fillet.
- **A rejected radius doesn't close the popover.** If your typed radius is too
  large for the shape, fix the value and try again — nothing was committed, and
  the shape is unchanged.
- **The shape stays selected throughout**, including after a successful Fillet
  or Chamfer — the gizmo, dimension lines, and Inspector panel all keep working
  on it normally, so you can immediately round a different face without
  reselecting.

## See also

- [Combining shapes: Union, Subtract and Intersect](booleans.md) and
  [Combining shapes into a group](groups.md) — the toolbar's other buttons,
  which need two or more shapes selected rather than exactly one.
- [Precise placement: Align](snap-align.md) — the toolbar's other
  selection-count-gated tool (one or two, rather than Fillet/Chamfer's exactly
  one), and the popover pattern Fillet/Chamfer's own popover reuses.
- [Resizing and cutting a shape: Enlarge, Fit and Bisect](resize-bisect.md) —
  the toolbar's other exactly-1-gated trio, reusing this pair's own popover
  pattern a third time.
- [The geometry kernel decision, and its fillet/chamfer addendum](decisions/geometry-kernel.md#addendum-todocore-003-filletchamfer-and-bearing-spiked) —
  the full technical reasoning behind the rim-only limitation.
- [Selecting a shape, and reading its size](selection-and-inspector.md) — what
  selection does, and how the Inspector's Size fields relate to a shape's
  actual current geometry.
- [Moving the panel out of the way](snap-align.md#moving-the-panel-out-of-the-way) — drag the grip at the top of the Fillet and Chamfer panels if it covers the shape you are working on.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

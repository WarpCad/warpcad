# Combining shapes: Union, Subtract and Intersect

On a phone, the Operations toolbar is at the top-left of the 3D view, and **Union**, **Subtract** and **Intersect** are inside its **Combine** button: select two shapes (Select mode or the Objects list), tap **Combine**, then tap the operation. See [Using WarpCad on a phone or tablet](mobile.md#selecting-two-shapes-and-the-operations-toolbar).

Placing shapes gets you a pile of separate solids. **Boolean operations** turn several
of them into one — merging them, cutting one out of another, or keeping only the part
they have in common. They are how a plain box becomes a case with a bolt hole in it.

The three operations live in the **Operations toolbar**, in the top-left corner of the
3D view — alongside a fourth button, **Group**, which combines shapes without merging
their geometry (see [Combining shapes into a group](groups.md)), and one more, **Align**,
which moves one shape against another, or onto the origin, without combining or discarding
either one at all (see [Precise placement: Align](snap-align.md)). They are
deliberately *not* in the Library panel next to Cube and Cylinder: the Library creates
new shapes out of nothing, while these act on shapes you have already placed. That is a
different kind of action with a different requirement, and the toolbar says so before
you press anything.

| Button | What it does |
|---|---|
| **∪ Union** | Merges the selected solids into a single one. |
| **− Subtract** | Removes every solid you selected *after* the first one from that first one. |
| **∩ Intersect** | Keeps only the volume that all the selected solids share, and discards the rest. |
| **⊞ Group** | Combines the selected solids into one selectable body, keeping each one's own geometry intact — see [Combining shapes into a group](groups.md). |
| **⇤ Align** | Moves one selected solid to a precise position against the other — flush against a side, or centred — or onto the origin, without combining or discarding either one. See [Precise placement: Align](snap-align.md). |
| **⧉ Overlap** | Draws in red where 2 to 8 selected solids hit each other, and lists the parts. Changes nothing. See [Find where parts hit](checking-fit.md#find-where-parts-hit). |

## You need at least two shapes selected

All three buttons stay **dimmed and unclickable until two or more solids are selected**.
This is not a quirk — an operation needs something to operate *on*, and one shape cannot
be merged with itself.

The toolbar tells you where you stand at all times. Just under the buttons it shows a
live count: `0 selected`, `1 selected`, `2 selected`, and so on. Hover the mouse over a
dimmed button (or press and hold it on a touch screen) and it says **"Select 2 or more
solids"**.

![The Operations toolbar with nothing selected: Union, Subtract and Intersect dimmed, the count reading 0 selected](./screenshots/operations-toolbar-disabled.png)

With one shape selected the buttons are still dimmed, and the count says why — one is not enough:

![The same toolbar with one solid selected: still dimmed, reading 1 selected](./screenshots/operations-toolbar-one.png)

Select a second shape and all three light up, with the base and the rest named underneath:

![The toolbar with two solids selected: Union, Subtract and Intersect enabled, "Cube 1 then Cylinder 1" beneath, and a two-colour chip reading first is the base](./screenshots/operations-toolbar-enabled.png)

To select more than one shape: click the first, then hold **Shift** and click the next.
On a touch screen with no keyboard, switch the navigation controls (bottom-left) to
**Select** and drag a box around the shapes you want — everything the box encloses is
selected together.

## Which shape gets cut: the first one you picked

Union and Intersect do not care what order you pick things in — merging A with B is the
same as merging B with A. **Subtract does care.** The solid you selected **first** is the
one being cut; everything selected after it is removed from it.

One thing follows from that. When one of the shapes you pick is a **part** of a group (a
[hinge's](hinges.md) clevis, say), Union and Intersect treat that part as the base whichever you
picked first, so the group's other parts (the hinge's tang and bolt) stay in the result.

The app shows you this on the shapes themselves, before you press anything:

- The **first-selected** solid — the one that will be cut — keeps the ordinary
  amber/orange selection colour.
- **Every later-selected** solid is highlighted in **teal** instead, marking it as
  something that will be taken *away*.

So if you look at the scene and see one amber shape and one teal shape, Subtract is
going to cut the teal one out of the amber one. If that is the wrong way round, click
empty space to clear the selection and pick them again in the other order.

The toolbar's badge says the same thing in words — *"first is the base"* — with two small
colour chips matching the two highlight colours.

## A worked example

**The short version.** Place a cube and a cylinder overlapping. Click the cube, then
Shift-click the cylinder. Press **− Subtract**: the cylinder is removed from the cube,
leaving a round hole.

![Clicking a cube, Shift-clicking the cylinder through it, pressing Subtract: the cube is left with a round hole, and History gains a Subtract row naming both shapes](./media/boolean-subtract.gif)

The cube with the hole, seen from above:

![A cube with a round hole cut through it, viewed from above](./screenshots/boolean-result.png)

The same walk-through with two cubes, step by step:

1. Open the Library panel and drag a **Cube** into the 3D view. Drag a **second Cube** in
   so that it overlaps the first one.
2. Click the first cube. The Operations toolbar still reads `1 selected` and all three
   buttons stay dimmed — one is not enough.
3. Hold **Shift** and click the second cube. The badge changes to `2 selected` and
   Union, Subtract and Intersect all light up. The second cube's highlight turns teal,
   marking it as the one that will be removed.
4. Click **Subtract**. The overlapping volume is cut out of the first cube, leaving a
   single shape with a bite taken out of it.
5. That result is now selected on its own — the gizmo and the dimension lines attach to
   it, and the Inspector shows it as `Subtract 1`. Because only one thing is selected
   again, the toolbar dims until you select another two.

Try step 4 again with **Union** instead and you get one merged shape spanning both
cubes; with **Intersect** you get only the small block where the two cubes overlapped.

**Union** — the same pair, merged into one solid. The History panel gains a *Union* row
that names both shapes:

![Selecting a cube and a cylinder and pressing Union: one merged solid, and a Union row in History](./media/boolean-union.gif)

**Intersect** — a cube and a sphere, keeping only what they share:

![Selecting a cube and a sphere and pressing Intersect: the rounded common volume remains](./media/boolean-intersect.gif)

**A mounting hole** — the classic use. Subtract a cylinder from a plate:

![Selecting a plate and a cylinder through it, pressing Subtract: the plate has a hole](./media/boolean-bolt-hole.gif)

**Order matters for Subtract.** Here the same cube and cylinder are subtracted twice, picked in
opposite orders. Cube first leaves the cube with a hole; cylinder first leaves what is left of
the cylinder, with the cube bitten out of it. The movie names the base on the canvas each time and ends with the two results side by side at the same camera angle:

![The same cube and cylinder subtracted in both orders: Cube first gives a cube with a round hole, Cylinder first leaves two cylinder ends; the two results end side by side](./media/boolean-subtract-order.gif)

## Faces that miss flush by less than 0.01 mm

Union, Subtract and Intersect treat two faces that miss each other by **less than 0.01 mm** as
flush. A skin that thin is never intended, so the boolean does not leave one.

- **Subtract and Intersect** cut through instead of leaving a thin skin, and drop a sliver
  thinner than 0.01 mm.
- **Union** lays a step of less than 0.01 mm level. A hairline **gap** between two faces that
  face each other stays.
- Anything **0.01 mm or thicker** stays exactly as entered, so a sacrificial layer or a living
  hinge is safe.

Only the result changes. The sizes and positions you typed are not rewritten, and the project
file is not changed. A saved project rebuilds under this rule when you open it, so a result that
had a skin or step this thin can show a different Size and different dimension lines.

**Example: a cut that misses by 0.001 mm**

1. Drag two **Cubes** into the 3D view.
2. Select the first cube. In the Inspector set Size to **40**, **40**, **40** and Position to
   X **0**, Y **0**, Z **20**.
3. Select the second cube. Set the same Size, and Position to X **20**, Y **0.001**, Z **20**.
   It overlaps the first by 20 mm and sits 0.001 mm off it in Y. The Y field shows **0**,
   because it shows two decimals, but the value you typed is kept.
4. Click the first cube, then Shift-click the second (on a touch screen, tick it in the Objects
   list), and press **− Subtract**.
5. Size reads **20 × 40 × 40**. Without the rule, a 0.001 mm skin would run the full width and
   Size would read **40 × 40 × 40**.

## A note when a cut leaves a thin skin

A **Subtract** can leave a wall or floor too thin to print, often because two faces that were meant
to be flush are a little off. When the result of a Subtract has a skin **from 0.01 mm up to
0.4 mm** thick (one common nozzle width), selecting it shows a note in the Inspector:

> This cut leaves a skin 0.2 mm thick.

The shape is not changed. If you meant the skin, such as a sacrificial layer, leave it. If not, fix
the sizes or positions and the note goes with the skin. When there is more than one, the note gives
the thinnest.

**Example: a cube cut 0.2 mm off flush**

1. Drag two **Cubes** into the 3D view. Each is 40 mm on a side.
2. Select the first cube. In the Inspector set Position to X **0**, Y **0**, Z **20**.
3. Select the second cube. Set Position to X **20**, Y **0.2**, Z **20**. It overlaps the first by
   20 mm and sits 0.2 mm off it in Y.
4. Click the first cube, then Shift-click the second (on a touch screen, tick it in the Objects
   list), and press **− Subtract**.
5. Select the result. Under its size, the Inspector reads **This cut leaves a skin 0.2 mm thick.**
6. Press **Undo**, set the second cube's Y back to **0**, and Subtract again. There is no note.

![The Inspector for a Subtract result, with the note "This cut leaves a skin 0.2 mm thick." under its size.](./screenshots/thin-skin-note.png)

The note is about the cut itself. Moving or turning the result keeps it. A later step that reshapes
the result, such as a Fillet, a Split or another boolean, removes it. It also says nothing where it
can't be sure of a thickness: a skin that tapers or is curved on both faces, for example, or one
between two faces of the same cutting shape.

## Cutting with just one part of a multi-part shape

Most Library parts are a single solid, but the hardware and Raspberry Pi parts are
**made of named parts** — a Raspberry Pi has a board, an Ethernet jack, two USB stacks
and more; a bolt has a head, a thread and a `tap` clearance envelope (hidden by
default — see the callout below). See
[Selecting a part inside a group](groups.md) for how to select one.

A boolean can use **one named part instead of the whole shape**. That is how you cut a
port opening in a case wall: you want a hole the size of the Ethernet jack, not a hole
the size of the whole board.

**A group you merged keeps its parts too.** [Merge a kit of clearance blocks into a
board](groups.md#grouping-groups-merging-their-parts), and each block can cut on its own.
Subtract with only hidden parts of a merged group and **the group stays in the scene**, so
you can cut with the next one. Subtract with a visible part and the group is used up, as any
cutting shape is. A bolt that was never merged is still used up by a cut with its `tap`; one
merged with something else stays.

A part of a group you marked
[Hidden by default](selection-and-inspector.md#hidden-by-default) follows the same rule: a
Subtract with only hidden parts of the group leaves the group in the scene, so you can cut
the next clearance too. If any piece in the cut is visible, the group is used up as before. A
bolt's `tap` still uses the bolt up, whether or not you have shown it by default.

**How to select a part:** click the shape once — the whole thing is selected. Click a
second time, landing on the part you want. The Inspector header now reads a breadcrumb
like `Raspberry Pi 1 ▸ ethernet`, and the gizmo shrinks to that part alone.

**The Operations toolbar then says what it is about to use.** Under the `2 selected`
badge it names both shapes in the order you picked them, and a part shows after a `›`:

> **Cube 1** then **Raspberry Pi 1 › ethernet**
>
> *› names one part of that body — the three booleans use just that part. Group still
> uses the whole body.*

This line matters more than it looks. A part-subtract and a whole-shape subtract look
*identical* on screen until the geometry changes, so this is the only thing that tells
you which one you are about to get. Read it before you click.

**On a phone** the same line sits under the toolbar's four buttons, in smaller type, and wraps
if the names are long. Press and hold Union, Subtract or Intersect in the **Combine** list
and the tooltip repeats it, with the note about parts.

The same idea with a bolt: click the bolt twice to reach its shaft (the `thread` part), take
the bolt out of the selection, add the cube, then add the bolt back. The toolbar names
`Bolt 1 › thread`, and Subtract cuts a groove the size of the shaft only:

![Drilling into a bolt's shaft, making it the second operand and subtracting it from a cube: captions name the two clicks that reach the shaft and say the cube is the base and only the shaft is cut out, the pointer rests on Subtract (captioned) before it is pressed, and the view then orbits round to show the groove the shaft left](./media/boolean-subpart-operand.gif)

### A worked example: an Ethernet port opening

1. Open the Library panel, drag a **Cube** into the 3D view, and drag a **Raspberry
   Pi** in so the board's Ethernet end overlaps the cube. (Units are millimetres
   throughout.)
2. Click the Pi once — the whole board is selected. Click the **Ethernet jack** (the
   metal box at the board's edge) a second time. The Inspector breadcrumb reads
   `Raspberry Pi 1 ▸ ethernet`.
3. You now need the **cube** to be the base, because Subtract cuts the first thing you
   picked. The part you drilled into is currently first, so: hold **Shift** and click
   the Ethernet jack once to take the Pi out of the selection, Shift-click the **cube**,
   then Shift-click the Ethernet jack again to put the Pi back — at the end this time.
   Its part stays selected through all of that.
4. The toolbar now reads **Cube 1** then **Raspberry Pi 1 › ethernet**.
5. Click **Subtract**.

**What you get:** a rectangular opening in the cube the size of the Ethernet jack —
**21.38 × 16.12 × 13.83 mm**, which you can read off the Inspector's Size fields while
the part is selected — and nothing else removed. Had you skipped step 2 and subtracted
the whole Pi, the cube would instead have had the board's entire **85 × 56 mm**
footprint cut out of it, which is not a port opening, it is a missing wall. Driven on a
40 mm cube with the board pushed 7 mm into one face, the difference is easy to see in
the numbers: the Ethernet jack removes **1 208 mm³**, the whole board removes
**5 661 mm³**.

**If the part later goes away.** A cut made with one part is re-worked whenever that
shape changes — change the Pi from a Pi 4 to a Pi 5 (in History, since the Subtract used
the Pi up) and the cut follows. If the new model has no such part (a Pi 5 has no
`clearance-avjack`), the same repair dialog as for a snapped part opens before anything
changes: **Remap** the cut to a part the new board has, make it **Only when** the Pi is a
Pi 4 (the case stays, just without that cut-out, on a Pi 5), or **Leave broken**.
**Detach** isn't offered for a cut — there is no "keep it where it is" for a hole. See
[When the part you snapped to goes away](snap-align.md#when-the-part-you-snapped-to-goes-away).

### Three things to know

- **One part per shape.** Each selected shape carries at most one part, so you cut with
  the Pi's Ethernet jack *or* its USB port 1, not both at once. Run a second Subtract for
  the next one; that is the normal way to build a multi-port case wall. (Two *different*
  shapes can each carry their own part, which is what
  [Align](snap-align.md#mounting-a-raspberry-pi-on-a-screens-posts) use to put
  one board's hole on another item's post.)
- **Group ignores the part.** The `⊞ Group` button always uses the whole shape, even
  when a part is selected — the toolbar's note says so while a part is selected, so you
  do not have to remember it. Only Union, Subtract and Intersect read the part.
- **The whole shape is still consumed**, with one exception. Cutting with the Ethernet jack
  still uses up the Pi as a separate object, exactly like any other Subtract. If you want to
  keep the board, place a second one, or undo and use [Align](snap-align.md) to position a
  copy. The exception is a Raspberry Pi's *mounting holes* (`hole1` to `hole4`, and a Pi 5's
  `fan1hole` and `fan2hole`): a Subtract that cuts with only those leaves the Pi in the
  scene, so one Pi can drill every hole of a plate. See
  [Example: drill a Pi's mounting hole into your own plate](hardware-library.md#example-drill-a-pis-mounting-hole-into-your-own-plate).

A word about bolts specifically, because it changes what you get, not just how clear
the intent is. A bolt's rendered outline is its **metal** — head and thread only, so
cutting with the whole bolt (no part selected) cuts a hole that size: snug enough to
jam. The bolt's actual clearance envelope is a hidden part named `tap` — it contains
the head and thread grown by the fastener's fit class — and it is what gives you a hole
the bolt really slides through. `tap` has no surface to click in the 3D view, because a
hidden part is never drawn; while the bolt is selected, reach it from the Inspector's
own [**Parts**](selection-and-inspector.md#parts) section, which lists `tap` (labelled
*hidden*) and shows it as a translucent overlay while you point at it, so you can see
the clearance before you cut with it. As a second operand, reach it from the ▸ arrow on
the bolt's row in the Inspector's object list (see
[Picking one piece of a hidden shape](selection-and-inspector.md#picking-one-piece-of-a-hidden-shape)),
the same way you would reach any other hidden piece.

## What happens to the original shapes

The two shapes you combined are **gone as separate objects** — you cannot click either
one on its own any more, and the scene now contains one shape where it had two. That is
the point: a case with a bolt hole in it is one part, not a case and a hole sitting on
top of each other.

The result is a new shape with its own name (`Union 1`, `Subtract 1`, `Intersect 1`) and
it behaves like any other: select it, move it, turn it, or feed it into another boolean
with something else.

## Hinge between

With exactly two solids selected, **⊶ Hinge between** puts a hinge on an edge you tap and joins
each solid to its half, as one undoable step. For example, to hinge a lid to a box that touches it,
select both, press **Hinge between**, tap the edge where they meet, and press **Hinge**. See
[Hinges](hinges.md#example-3-hinge-two-shapes-together-in-one-step).

## Grouped toolbar on narrow windows

On a phone, on a tablet, and in any window narrower than about 1280 px (a small browser window,
or a laptop with the chat panel open), the Operations toolbar does not have room for a button
per operation in one row, and a wrapped block of icons would cover the 3D view. So it folds into
three **group launchers** and the **To library** button, in one row:

| Launcher | Holds |
|---|---|
| **Combine ▾** | Union, Subtract, Intersect, Group, Hinge between |
| **Arrange ▾** | Align, Overlap, Mesh (once the project has a [gear](gears.md#meshing-two-gears)), Repeat, Mirror, Tilt test |
| **Shape ▾** | Fillet, Chamfer, Enlarge, Fit, Bisect, Split |

A small number on a launcher says how many of its operations can run with what you have
selected, so you can tell before opening it. A launcher is greyed out when none of them can;
hover or long-press it to read why. Opening a launcher lists its operations **with labels**,
each enabled or greyed out on its own, with the reason shown under a greyed one.

![The Operations toolbar as three launchers, with Combine open and its five operations listed.](./screenshots/operations-groups.png)

**Example: subtract two shapes on a phone**

1. Select two bodies. The toolbar shows `2 selected` and **Combine ▾** with a **5** badge.
2. Tap **Combine** at the top left of the 3D view. A list opens under it with Union, Subtract,
   Intersect, Group and Hinge between, each labelled, over the Inspector sheet if it is open.
3. Tap **Subtract**. The list closes. The body you selected first keeps its shape and the
   second is cut out of it.
4. Select just one body and look at **Combine ▾** again. It is greyed out, and its tooltip says
   "Select 2 or more solids".

Only one list is open at a time: opening a Library list, or another launcher, closes it, and so
does a tap outside it or **Esc**. Operations that need settings (Align, Overlap, Repeat, Fillet,
Chamfer, Enlarge, Fit, Bisect, Split, Mirror) close the list first, then open their usual
panel. See [Phone and tablet](mobile.md).

## Notes and gotchas

- **Units are millimetres**, as everywhere else in WarpCad.
- **More than two at once is fine.** Select three or more solids and Union merges them
  all; Subtract removes all of them from the first one.
- **Intersect on shapes that do not overlap leaves nothing behind.** There is no shared
  volume, so the result is an empty shape — it will vanish from view even though the
  scene still lists one item. Press **Undo** to get the two shapes back.
- **Subtracting something that does not touch the base** leaves the base unchanged. That
  is correct, not a failure — nothing overlapped, so nothing was removed.

## See also

- [Placing a shape](primitive-placement.md) — getting shapes into the view in the first
  place, and lining one up against another.
- [Selecting a shape, and reading its size](selection-and-inspector.md) — what selection
  does, and reading the result's dimensions afterwards.
- [Moving around the 3D view](viewport-navigation.md) — orbiting to check a boolean
  result from another angle.
- [Precise placement: Align](snap-align.md) — the same toolbar's Align
  button, which moves a shape against another without combining or discarding either.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

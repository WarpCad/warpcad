# Hinges

The Library's **Hinges** section places a working hinge: two halves that turn about one axis,
with a pin that is either printed in place or a bolt you buy. You drag one in like any other
shape, then set its size, clearances and hardware in the Inspector. The hinge rebuilds where it
stands. The **Pose** field turns the second half so you can check what it clears.

All sizes are millimetres.

![The Inspector for a placed bolted clevis pivot: the bill of materials lists its bolt, nut and two washers, the Parts list shows the clevis, tang, hardware and hidden keep-outs, and Parameters opens with the Type, Size and Lugs groups at the derived 15 mm knuckle and 9.5 mm lug.](./screenshots/hinges-clevis-inspector.png)

## What you can place

The section has two rows. Each has a **Pin** list beside it: pick one before you drag.

| Row | What it is | **Pin** choices | Starts as |
|---|---|---|---|
| **Hinge** | A butt hinge: two flat leaves joined by alternating knuckles. The usual box-lid or door hinge | **Print-in-place hinge**, **Bolted hinge** | Print-in-place, 40 mm long, 5 knuckles, 0.4 mm clearance |
| **Clevis pivot** | A fork with two lugs and a single tang between them, on a pin. The usual friction pivot | **Bolted clevis pivot**, **Print-in-place clevis pivot** | Bolted: M5, split spring washer, nut trap, 15 mm knuckle Ø |

A hinge lands flat on the grid with its axis along the view's X, at pose 0°. It is selected, and
the Inspector opens.

![Dragging Clevis pivot out of the Hinges section into the 3D view: the hinge follows the pointer and lands flat.](./media/hinges-place.gif)

## What the words mean

| Word | Meaning here |
|---|---|
| **Hinge axis** | The line the two halves turn about |
| **Leaf** | The flat plate on each half of a butt hinge. You fix it to a body |
| **Knuckle** | A short cylinder around the axis (the barrel or curl). Knuckles alternate between the two leaves |
| **Pin** | The axle through every knuckle: printed, a bought rod, or a bolt |
| **Bore** | The hole the pin turns in |
| **Radial clearance** | The gap on each side between the pin and its bore |
| **Knuckle gap** (axial clearance) | The gap along the axis between neighbouring knuckles of opposite halves |
| **Clevis** | A U-shaped fork with two **lugs** (ears) |
| **Tang** | The single lug that sits between the clevis's lugs. A clevis and a tang together are a **clevis pivot** |
| **Print-in-place** | Printed already assembled. The pin is fused to one half and turns free in the other |
| **Captive pin** | A print-in-place pin fused to the outer knuckles, passing through a larger bore in the inner ones |
| **Cones** | A print-in-place pin made of a cone on each knuckle face, sitting in a socket on its neighbour. At 45° it prints without supports |
| **Teardrop bore** | A bore with a 45° point on top, so a horizontal bore prints without sagging |
| **Counterbore** | A flat-bottomed recess that sinks the bolt head and its washers flush |
| **Nut trap** | A hex pocket that holds the nut still, so you tighten the bolt from the head alone |
| **Spring washer** | A split lock washer (DIN 127 B): a ring cut and twisted into a spiral |
| **Disc spring** | A Belleville washer (DIN 2093): a shallow cone. Steadier than a split washer |
| **Nyloc nut** | A nut with a nylon insert (ISO 10511) that does not back off as the pivot turns |
| **Grip length** | The total thickness the bolt clamps: lugs, gaps and washers |
| **Pose** | The angle the second half is shown at, so you can check clearance. 0° is flat open. It never changes either half |

## Example 1: a print-in-place hinge

1. Open the **Library**. On a phone, tap the **Library** tab at the bottom of the screen.
2. Tap **Hinges** to unfold the section. On the **Hinge** row, leave **Pin** on **Print-in-place
   hinge**. Drag **Hinge** into the 3D view and let go.
3. In the Inspector set **Length** to `40`, **Knuckles** to `5` and **Radial clearance** to `0.4`.
   Those are the starting values; type them to see where each lives. **Knuckles** is a stepper,
   not a size: it counts the knuckles on both leaves together.
4. Export it ([Export](export.md)) and print it **flat**, with the hinge axis parallel to the bed,
   and **no supports**.
5. Snap the knuckles free with a gentle twist.

If the printed pin will not turn, raise **Radial clearance** to `0.5`. If it wobbles, lower it.
Print a short test hinge before a long one.

## Example 2: a screen that holds its angle on a camera housing

This is a friction pivot: a bolted clevis between a camera housing and a screen housing, tight
enough that the screen stays where you leave it.

1. Place a **Cube** for the camera housing and another for the screen housing, and size them
   ([Primitives](primitive-placement.md)).
2. On the **Clevis pivot** row of **Hinges**, set **Pin** to **Bolted clevis pivot**. Drag it into
   the view and let go.
3. In the Inspector set **Bolt** to **M5**, **Spring washer** to **Split**, **Spring washer at** to
   **Head**, and **Nut** to **Trap**.
4. Under **Derived sizes**, read **Bolt length needed**. It reads `M5 × 20 (needs ≥ 19.6 mm)`:
   buy an M5 bolt 20 mm long. The lugs are 9.5 mm thick on purpose, so the counterbore holds the
   bolt head, the split washer and the plain washer with a 2 mm floor.
5. Snap the clevis's base to the camera housing's top edge ([Snap and Align](snap-align.md)),
   and turn **Pose** to `90` to check that the screen housing clears. The numbers turn the second
   half only; **Pose** back to `0` when you are done.
6. Cut the clearance for the swinging half. The hinge carries a hidden **keepOutB** part: the
   space side B sweeps through. With the hinge selected, tick **keepOutB** under **Parts** in the
   Inspector. Open the **Objects** list and untick the hinge, tick the **camera housing**, then
   tick the hinge again, so the housing is picked first ([selecting two
   shapes](mobile.md#selecting-two-shapes-and-the-operations-toolbar)). Press **− Subtract**. The
   housing is cut and the hinge stays where it is. Do the same for the screen housing with
   **keepOutA**. Cut before you join: a Subtract cannot pick two parts of one body.
7. Now join each housing to its half of the hinge. Select the **camera housing** and the hinge's
   **clevis** part, and press **∪ Union**. Then select the **screen housing** and the hinge's
   **tang** part, and press **∪ Union**. **Either order works**: tick the housing first or the
   hinge's part first, as in step 6. The tang, the bolt, the washers and the nut stay in the result either way.
8. Print both housings. Press the nut into its trap, put the spring washer under the bolt head,
   and tighten from the head until the screen holds its angle.

### Why a split washer, and why tighten from the head

A split washer keeps pressure on the stack as the plastic slowly creeps, so the pivot does not
loosen over weeks. It is a cheap, common part and is the default. A **disc spring** (set
**Spring washer** to **Disc spring**) holds a steadier friction over a wider range of
tightening, and is the usual choice for a friction pivot, but the split washer is enough for most
prints.

The nut sits in a hex pocket in the lug that holds it still. That is why you tighten **from the
head**: the nut cannot turn, so the bolt does all the turning and you never need a second tool on
the nut.

## Example 3: hinge two shapes together in one step

**Hinge between** does Example 2's placing, cutting and joining for you. For the PiPiece:

1. Place a **Cube** for the camera housing and another for the screen housing, size them, and
   stand them side by side ([Snap and Align](snap-align.md)), their top edges together where the
   screen should pivot. They can touch, or stand a little apart. For a **print-in-place** hinge
   leave about `0.4` mm between them (Align's **Offset**): the keep-outs only clear the space
   round the knuckles, so faces that touch print fused and the hinge cannot turn.
2. Select the **camera housing**, then the **screen housing** ([selecting two
   shapes](mobile.md#selecting-two-shapes-and-the-operations-toolbar)). In the Operations toolbar
   press **⊶ Hinge between**. In a narrow window it is under **Combine ▾**.
3. The straight edges of both shapes are drawn over the view. **Tap the edge where the two shapes
   meet.** You can still turn, pan and zoom first: a drag never picks an edge. With a mouse, the
   edge under the pointer lights up.
4. A preview of the hinge appears on that edge. Leave **Kind** on **Bolted clevis pivot**, or pick
   another of the four kinds. The panel says which shape each side joins; press **Swap sides** to
   exchange them.
5. Press **Hinge**. Each housing loses the space the other half swings through (and the bolt
   bore), then is joined to its half. **Cancel** or **Esc** instead changes nothing.

![The Hinge between panel with two touching boxes, their edges drawn and a bolted clevis pivot previewed on the edge they share.](./screenshots/hinges-between.png)

History shows the hinge, two **Subtract** steps and two **Union** steps. The hinge step stays
editable, so you can open it afterwards to change the bolt or the clearances. One **Undo** removes
the whole operation and gives you back both housings.

**Hinge between** is dimmed unless exactly two shapes are selected and neither is already a hinge.
Only straight edges can be tapped. If the hinge placed on an edge would not reach one of the two
shapes, the panel says so and nothing changes: tap an edge where they meet.

## The Inspector's fields

Only the fields that apply are shown. A print-in-place hinge has no **Bolt**, and a bolted one has
no **Pin Ø**.

| Group | Field | What it sets |
|---|---|---|
| **Type** | **Pin** | Print-in-place, **Bolt** or **Bought rod** |
| | **Pin style** | Print-in-place only: **Captive pin** or **Cones** |
| **Size** | **Length**, **Knuckles**, **Knuckle Ø** | Overall length, how many knuckles (a whole number, 2 or more), and their diameter |
| **Leaves** | **Leaf width**, **Leaf thickness**, **Leaf position**, **Screw holes**, **Holes per leaf** | The two plates of a butt hinge, and optional countersunk screw holes |
| **Lugs** | **Lug length**, **Clevis lug thickness**, **Tang thickness**, **Clevis base**, **Base thickness** | A clevis pivot's fork and tang |
| **Clearances** | **Pin Ø**, **Radial clearance**, **Knuckle gap**, **Bore shape**, **Cone angle** | The print gaps |
| **Hardware** | **Rod Ø**, **Bolt**, **Bolt head**, **Fit**, **Head**, **Nut**, **Nut type**, **Insert hole Ø**, **Insert depth**, **Spring washer**, **Spring washer at**, **Plain washers** | What you buy, and how it sits |
| **Pose** | **Pose** | The angle the second half is shown at |

The **Knuckle Ø** of a bolted hinge and the **Clevis lug thickness** of a bolted clevis show the
value the hinge is built with until you type one of your own.

Under **Derived sizes** the Inspector reads the **Least wall**, the **Range of motion**, and, for
a bolted hinge, the **Grip length**, the **Bolt length needed** and the **Spring washer free
height**. A warning appears when the numbers need a second look, such as a very small clearance.
A value the hinge cannot be built with (a one-knuckle butt hinge, say) is refused beside the field
and nothing changes.

History shows each hinge's summary, such as `Clevis pivot 1 · M5 · split washer`, and the bill of
materials counts the bolt, nut and washers you need to buy ([Bill of materials](bill-of-materials.md)).
The Assistant can place both rows and set every field above ([AI partner](ai-partner.md)).

For the spring washer and nyloc nut as stand-alone parts, see
[Hardware](hardware-library.md#hardware-bolts-and-screws-nuts-washers-and-bearings).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

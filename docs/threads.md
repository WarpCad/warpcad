# Threads

The Library's **Threads** section places real helical screw threads: a threaded rod, a cutter
that taps a thread into your own part, a nut, and a rod with its matching cutter. You drag one
in like any other shape, then set its size in the Inspector. The thread rebuilds where it
stands.

All sizes are millimetres.

![The Inspector for a placed threaded rod: Size, Series, Major Ø, Pitch, Length, Starts, Hand, Profile and Lead-in chamfer, with the derived Minor Ø, Lead, Thread depth and triangle count below.](./screenshots/threads-inspector.png)

## Real threads or Hardware bolts?

A [Hardware bolt or screw](hardware-library.md) is a smooth stand-in at the right size. It
rebuilds quickly and is what you want when you will use a metal fastener. Use **Threads** when
the thread itself gets printed: a printed rod and nut, a threaded hole in your own part, or a
lid that screws on to a jar.

## What you can place

| Row | What it is | Starts as |
|---|---|---|
| **Threaded rod** | An external thread, for a rod, a stud or a jar neck | M6 × 1, 20 mm long |
| **Thread hole (cutter)** | A tool you subtract from a body to cut an internal thread. It is drawn see-through orange | M6 × 1, 20 mm long, 0.15 mm clearance |
| **Threaded nut** | A hex or round collar with an internal thread | An M6 nut: 10 mm across the flats, 5.2 mm high |
| **Rod + hole pair** | A rod and its cutter side by side, sharing one set of sizes | M6 × 1, 12 mm long |

Every part lands with its axis upright, flat on the grid.

![Dragging Threaded rod out of the Threads section into the 3D view: the rod follows the pointer and lands upright.](./media/threads-place.gif)

## A worked example: a printed rod and the block it screws into

1. Open the **Library**. On a phone, tap the **Library** tab at the bottom of the screen.
2. Tap **Threads** to unfold the section. Drag **Threaded rod** into the 3D view and let go.
3. In the Inspector set **Size** to **M8**. **Series** stays **Coarse**, so **Pitch** reads
   `1.25`. Set **Length** to `25`.
4. Open **Primitives** and drag a **Cube** in. Set its **Size** to `20`, `20` and `10`, then its
   **Position** to `0`, `0` and `5`.
5. Drag **Thread hole (cutter)** in, anywhere clear of the rod. Set **Size** to **M8**,
   **Length** to `14` and **Clearance** to `0.2`.
6. Set the cutter's **Position** to `0`, `0` and `5`. It now runs through the block and sticks
   out 2 mm above and below it.
7. Select the **cube first**, then add the cutter: hold **Shift** and click it, or on a phone use
   the Objects list ([selecting two shapes](mobile.md#selecting-two-shapes-and-the-operations-toolbar)).
8. Press **− Subtract**.

You now have a block with an M8 thread through it, and a rod that screws into it. Export and
print both.

Subtracting the whole cutter uses it up. To keep it for the next block, subtract only its
`hole` part, with the block picked first. Before step 7:

1. With the cutter selected, tick **hole** under **Parts** in the Inspector.
2. Open the **Objects** list and untick the cutter.
3. Tick the **cube**, then tick the cutter again. The Subtract button's tooltip now ends
   `Cube 1 then Thread hole (cutter) 1 › hole`.

After **− Subtract** the cutter is still there, sitting in the new hole. Move it away to see the
thread. [Which shape gets cut](booleans.md#which-shape-gets-cut-the-first-one-you-picked) has
more on the order.

Make the cutter longer than the body it taps, so that neither of its ends lies on a face of
that body.

## Printing: Clearance

Two threads of exactly the same size jam, because a printed surface is never exactly where it
was drawn. **Clearance** is the gap left between them, in millimetres, measured square to the
thread's flanks. It is applied to the **inside** thread only (the cutter, the nut, and the
pair's `hole`), so a rod is always its true size and you tune the fit in one place.

The default is `0.15`. If the printed rod will not start, raise it to `0.2` or `0.3`. If it
rattles, lower it. Print a short test pair before a long part: **Rod + hole pair** gives you
both from one set of sizes.

A **Lead-in chamfer** bevels both ends so the thread starts more easily. It can be at most the
thread depth.

## The Inspector's fields

| Field | What it sets |
|---|---|
| **Size** | A standard size: metric `M1` to `M64`, imperial `#0` to `1 in`, or **Custom** |
| **Series** | **Coarse** or **Fine** pitch (**UNC** or **UNF** for imperial sizes). Hidden for Custom |
| **Major Ø** | The diameter across the crests of the rod |
| **Pitch** | The distance from one crest to the next along the axis |
| **Length** | How long the part is |
| **Starts** | How many separate grooves wind round it. Two or more screw on faster |
| **Hand** | **Right** (the usual one) or **Left** |
| **Profile** | **ISO 60°**, **Acme 29°**, **Square** or **Buttress** |
| **Clearance** | The print gap, on the cutter, the nut and the pair |
| **Lead-in chamfer** | A bevel at both ends |
| **Shape**, **Across flats** | A nut's outline, hex or round, and its width (**Outer Ø** when round) |

Choosing a **Size** or **Series** fills in **Major Ø** and **Pitch**. Typing either of those
yourself changes **Size** to **Custom**. On a nut, a new **Size** also takes that nut's usual
width and height, where there is one.

Under **Derived sizes** the Inspector reads the **Minor Ø** (across the roots), the **Lead**
(how far one full turn travels: pitch × starts), the **Thread depth**, and the number of
**Triangles** in the part. A warning appears if the part is shorter than one turn, or heavy
enough to rebuild and export slowly (over 200,000 triangles).

History shows each thread's size, such as `Threaded rod 1 · M8×1.25 · 25 mm`.

## One thing to check before printing

Some bodies with a thread cut into them export with a few **open edges**, which a slicer
reports as a broken or non-manifold mesh. WarpCad does not warn you about this yet. If your
slicer does, change the cutter's **Clearance** by `0.05` mm, or move it a millimetre or two
along its axis, then export again. A lone rod, nut or cutter exports closed.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

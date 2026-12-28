# Using WarpCad on a phone or tablet

WarpCad is built for a finger as much as for a mouse. Nothing on a phone needs a keyboard,
a right mouse button or hovering. What changes is **where things live**: a phone is too
narrow for side columns, so panels become sheets that slide up from the bottom of the
screen, and the navigation controls are one button in the corner of the 3D view. This page is the map. The
other pages explain what each control *does*; start here to find where it is on a small
screen.

Two sizes are described below. **Phone** means a narrow screen such as an iPhone (390 px
wide). **Tablet** means something like an iPad held upright (820 px wide).

> **A note on these pictures.** They are captured automatically in Chromium at 390 and 820
> pixels wide, with real touch events. That shows the layout and the gestures, but it is
> **not** a substitute for trying WarpCad on a real phone or tablet. In particular, Safari
> on an iPhone or iPad handles touch differently from Chromium, and only a real device
> proves it works there. If something here does not match what you see on your device, that
> is worth reporting.

## Try it: place a shape and move the camera

1. Open WarpCad on your phone. The 3D view fills the screen; the **Library** is a tab at the
   very bottom.
2. Tap **Library**. A sheet slides up with the **Primitives** list.
3. Press the **Cube** row and drag it up into the 3D view. You do not need to hold still
   first: put your finger on the row and start dragging. A translucent preview of the cube
   follows your finger. Lift your finger to drop it.
4. The Library sheet stays open so you can drop another shape. Tap the **Library** bar to
   put it away.
5. **Two-finger drag** slides (pans) the view. **Pinch** zooms in and out. A **one-finger
   drag** orbits.
6. **Tap a face of the view cube** in the top-right corner (the grey cube, white on top). For
   example, tap the face marked TOP +Z: the camera snaps to look straight down at the grid, and the cube shows only its top.
   **Home**, under the cube, puts the camera back where it started. The cube only shows three faces, so to
   reach the others tap **Views** beside Home: a grid of six big buttons (Top, Front, Right, Bottom, Back, Left) opens,
   and a tap on one snaps the view and closes the grid. On a phone or a tablet the cube is small, so a tap can land on the neighbouring face: use **Views** when you need
   the exact face. For example, on an iPad tap the face marked TOP +Z; if it lands next door, tap **Views** and choose **Top**.

![A finger dragging a Cube out of the Library sheet into the 3D view, where it lands as a body.](./media/mobile-drag-cube.gif)

![Two fingers panning the view, then spreading to zoom in and pinching to zoom out, then a tap on the view cube's top face snapping to the top view.](./media/mobile-pinch-pan.gif)

## The whole screen

![The empty WarpCad window on a phone: a top bar, the Operations toolbar top-left, the view cube top-right, the navigation pad bottom-left, and the Library tab along the bottom.](./screenshots/app-overview-phone.png)

On a phone:

| Where | What |
|---|---|
| Top bar | Undo and redo, the **History** button (the three-line icon), the **File** menu and a small status light. |
| Top-left of the 3D view | The **Operations toolbar**: four buttons, **Combine**, **Arrange**, **Shape** and **To library**. Union and Subtract are inside **Combine**. |
| Top-right | The **view cube** with its **Home** and **Views** buttons. |
| Bottom-left | The **navigation pad** (Orbit / Pan / Select, arrows, zoom). |
| Bottom-right | The scale readout. |
| Bottom edge | The **Library** tab, and, once there is something in the scene, the **Objects** or **Inspector** tab above it. |

![The same window on a tablet: the Library as a column of icons on the left, the 3D view in the middle, the Inspector as a column on the right.](./screenshots/app-overview-tablet.png)

On a tablet there is room for columns: the **Library** is always on the left and the
**Inspector** always on the right, so there are no sheets to open. Everything else is where
it is on a phone, and the **History** button in the top bar is spelled out.

## The Library

On a phone, tap the **Library** tab to raise the sheet. Rows are the same as on a laptop:
Primitives, Hardware, Kit Parts, Raspberry Pi. See
[Placing a shape](primitive-placement.md) for what each one gives you.

![The Library as a bottom sheet on a phone, listing Cube, Cylinder, Cone and the other Primitives.](./screenshots/library-sheet-phone.png)

On a tablet the Library shrinks to a column of icons; tap an icon for its settings. See
[When the window is narrow](primitive-placement.md#when-the-window-is-narrow). The navigation
pad and the view cube also adapt, with every button kept
([compact form](viewport-navigation.md#the-navigation-pad-bottom-left)).

On a phone, a tablet, and any window narrower than about 1280 px, the Operations toolbar is
Combine, Arrange and Shape launchers plus **To library**; see
[Grouped toolbar on narrow windows](booleans.md#grouped-toolbar-on-narrow-windows).

The icon column is always open:

![The Library as a column of icons on a tablet.](./screenshots/library-sheet-tablet.png)

Open the Library *before* you start to drag, because a row has to be on screen to be
dragged. If you open **History** or tap the Inspector's tab while the Library is up, the
Library puts itself away: there is room for one sheet at a time.

With the Library open and something selected, the Inspector's tab (named after the selection)
sits along the bottom edge, under the Library, and never covers its rows. Tap that tab to close
the Library and switch to the Inspector.

For example: open **Library**, drag a **Cube** onto the grid. The Library stays open, and the
Cube's tab (**Cube 1**) waits along the bottom edge below it. Tap **Cube 1** to close the
Library and see the Cube's controls.

![The Library sheet open on a phone with a shape selected: the Inspector's tab sits along the bottom edge, under the sheet.](./screenshots/mobile-library-with-selection.png)

## Narrow windows and tablets

Between a laptop and a phone, WarpCad does not jump from one layout to the other. As a window
gets narrower (or on a smaller display), the Library and the Operations toolbar each give up
space in small steps, one panel at a time, so the 3D view stays usable. Going from wide to
narrow:

1. **The Operations toolbar becomes Combine, Arrange and Shape.** Each opens a short labelled
   list of the tools in that group. This happens early: a toolbar of icons would need two or
   three rows, so the launchers take over as soon as the labelled toolbar no longer fits.
2. **The Library becomes a column of icons.** Drag an icon into the view to place it, or tap it
   without dragging to open a small panel with its sizes and options.
3. **The Library becomes section buttons.** Tap **Hardware**, say, and its list opens beside the
   column over the 3D view.

The top bar gives up words too: in a window narrower than 820 px, **History** and **Assistant** show
only their icons, and the version moves under the **WarpCad** title.

Below 641 px the phone layout (sheets) takes over, as described above. The steps animate over
about a fifth of a second; if your system asks for reduced motion, they happen instantly. Turning
a panel's form mid-drag never loses the drag: the swap waits until you let go.

![A window narrowed from laptop width to 700 px: the Library and the Operations toolbar shrink one after the other.](./media/window-shrink.gif)

For example, in a window about 900 px wide:

1. The Library is a column of icons. Hover (or long-press) an icon to see its name.
2. Drag the **Bolt** icon into the 3D view and release to place a bolt.
3. To pick a different bolt size first, tap the Bolt icon without dragging. A small panel opens
   with its size list. Choose **M5**, then drag the Bolt row from that panel into the view.
4. Narrow the window to about 720 px. The Library becomes a short column of section buttons. Tap
   **Hardware** to open its list and drag a **Nut** into the view. The list fades while you drag
   and comes back when you let go.
5. Select two shapes. The toolbar shows **Combine ▾** with a "5" badge. Tap it and choose
   **Union**.

See [When the window is narrow](primitive-placement.md#when-the-window-is-narrow) for the Library
and [Grouped toolbar on narrow windows](booleans.md#grouped-toolbar-on-narrow-windows) for the
Operations toolbar.

## The Inspector

Tap a shape in the 3D view and the **Inspector** sheet rises by itself, titled with the
shape's name, showing its size, position, colour and a **Delete** button. See
[Selecting a shape](selection-and-inspector.md) for each field.

![A phone with a cube selected: its gizmo in the 3D view and the Inspector sheet raised along the bottom.](./screenshots/inspector-sheet-phone.png)

- To put it away, **swipe the sheet down** by its grab handle, or tap an empty patch of the
  3D view. Both also let go of the selection.
- With nothing selected, the same tab reads **Objects (n)**. Tap it for the list of everything in
  the scene.

On a tablet the Inspector is the right-hand column, not a sheet:

![A tablet with a cube selected: the Inspector column on the right shows its parameters and transform.](./screenshots/inspector-sheet-tablet.png)

## Selecting two shapes, and the Operations toolbar

The Operations toolbar is four buttons on a phone: **Combine**, **Arrange**, **Shape** and **To
library**. Tap a group to open a short, labelled list of its tools; a tool stays dimmed until
enough shapes are selected (two for Union, Subtract and Intersect), and a small number on the
group says how many of its tools can run now. A phone has no Shift key, and a tap on a shape selects only that
shape, so there are two touch ways to select a second one:

- **Select mode and a box.** In the navigation pad tap **Select**, then drag a box around the
  shapes you want with one finger. Everything the box encloses is selected. (The pad is one button
  in the corner of the 3D view, see below. Tap it first to reach **Select**.)
- **The Objects list.** Open the Inspector's **Objects** list and tap the small box beside
  each shape.

![A phone with two cubes selected: the Operations toolbar lit up, Union, Subtract and Intersect enabled, and the Inspector listing Cube 1 and Cube 2.](./screenshots/operations-toolbar-phone.png)

Under the buttons the toolbar names what the three booleans are about to use, for example
**Cube 1 then Cube 2**, so you can check the order before you tap.

**Example: subtract one shape from another on a phone**

1. Tap **Select** in the navigation pad and drag a box around two shapes, or tick them in the
   Inspector's **Objects** list. The toolbar reads `2 selected` and **Combine** shows a **5**.
2. Tap **Combine** at the top left of the 3D view. A list opens with Union, Subtract, Intersect,
   Group and Hinge between.
3. Tap **Subtract**. The shape you selected first keeps its shape and the second is cut out of it.

Subtract cuts the **first** shape selected. See [Combining shapes](booleans.md).

![On a phone, Select mode, a finger-drawn box around two cubes, and Subtract pressed: the two become one body.](./media/mobile-subtract.gif)

On a tablet the same toolbar sits at the top-left of the 3D view:

![A tablet with two cubes selected and the Operations toolbar enabled.](./screenshots/operations-toolbar-tablet.png)

## The navigation controls are one button

On a phone or a tablet the navigation controls would sit on top of your shapes, so they start as
**one button** in the lower-left corner of the 3D view, and **a tap on a shape goes to the
shape**. The button shows your drag mode (Orbit, Pan or Select) so you can read it without
opening anything. Tap it to open the Orbit, Pan and Select buttons, the **⚙** settings, the arrow
pad, **⌂** and the zoom buttons as a popup above it. Tap **▲** three times to tilt the view up,
then tap a shape: the popup closes and the shape is selected. Tap the button again, or press
Escape, to close it without tapping the view. You can always move the camera with your
fingers, whether or not the popup is open.

On a phone, while an [Analyse](strength-checks.md) panel is open, the button sits just above the
panel, and its popup opens over the bottom of the screen, so a marker on your part stays in view.
For example: tap **Will it tip?**, then **Show on part**, then the navigation button, and tap **+**
to zoom in on the marked edge.

In a short window there is no room above the panel, so the button moves to the top of the view,
beside the Operations toolbar. On a small phone held sideways the panel stands beside the toolbar
too, above the Library and Inspector tabs.

![A phone with the Inspector open and the navigation controls as the small button above the sheet.](./screenshots/nav-chrome-folded-phone.png)

![The same screen with the button tapped: the full pad open above it.](./screenshots/nav-chrome-open-phone.png)

An open sheet lifts the button above it, and opening or closing a sheet closes the popup.

A tablet starts the same way:

![A tablet with the navigation controls as one button in the lower-left corner.](./screenshots/nav-chrome-folded-tablet.png)

On a laptop the pad starts open, and **⌄** under the **−** button puts it away into the same
button. See
[Moving around the 3D view](viewport-navigation.md) for what each control does.

## The File menu

Tap **File** in the top bar. The menu drops down over the 3D view: **New**, **Download copy**,
**Open...**, **Merge file...**, **Share...**, **Export...**, **Resolution...**, and **Connect
repository...** for GitHub storage. See [Saving and reopening your work](save-load.md), [Merging
two copies of a project](merging.md), [Sharing a project by link](sharing.md) and
[Exporting](export.md).

**Share** is also in the top bar, left of **File**, as an icon: tap it, then **Send...**, to send
the whole project as a link through your phone's own share sheet.

After a merge, the strip that reports it sits across the top of the 3D view, under the top bar,
and pushes the view down rather than covering the toolbar or the navigation pad. **Show** on it
opens the History sheet.

![The File menu open on a phone, listing New, Download copy, Save as gist, Save as snippet, Share, Export, Open, Merge file, Import model, Import part file, Resolution, Project settings, Connect repository, Connect GitHub for gists and Connect GitLab for snippets.](./screenshots/file-menu-phone.png)

## Sketching

Drag **Sketch** out of the Library like any other shape. The sketch editor opens with a
toolbar at the top-left (Select, Line, Rectangle, Circle, Polygon, Snap, Hole, Slices, the
extrude method, Done and Cancel), and the navigation pad folds to **✥**. The **Extrude** and
**Slices** panels open as a short sheet along the bottom, so most of the screen stays on the
drawing. New points snap to the corners, centres and edges of outlines already drawn; with no
Shift key on a phone, tap **Snap** to turn that off. See [Sketch primitives](sketch-mode.md#snapping-to-other-outlines).

![A phone in the sketch editor with the Extrude sheet open at the bottom and the drawing toolbar at the top-left.](./screenshots/sketch-sheet-phone.png)

## What the AI chat will do here

The AI chat panel does not exist yet. When it does, on a phone and tablet it will slide over
the 3D view rather than sit beside it, so the model stays visible behind it.

## Gestures at a glance

| Gesture | Result |
|---|---|
| Tap a shape | Selects it. The Inspector rises on a phone. |
| Tap empty space | Clears the selection. |
| Drag a Library row into the view | Places the shape where you let go. |
| One-finger drag on empty view | Orbits (or pans when **Pan** is chosen). |
| Two-finger drag | Pans. |
| Pinch | Zooms. |
| Tap a cube face, **Home**, or **Views** then a view | Snaps the view. |
| Swipe an Inspector sheet down | Puts it away and clears the selection. |

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

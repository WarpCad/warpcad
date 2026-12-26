# Moving around the 3D view

On a phone or tablet the navigation controls are one button in the corner of the 3D view; see [Using WarpCad on a phone or tablet](mobile.md#the-navigation-controls-are-one-button).

WarpCad opens on a single screen: a dark 3D view with a millimetre grid, the
**view cube** in the top-right corner, the **navigation pad** in the
bottom-left, and the **scale readout** in the bottom-right. Everything on this
page works with a mouse, with a finger, or with on-screen buttons alone — you
never need a keyboard to move the camera.

![The whole WarpCad window with two shapes placed and one selected: Library on the left, navigation pad bottom-left, view cube top-right, scale readout bottom-right, Inspector on the right.](./screenshots/app-overview-with-model.png)

---

## A first walkthrough

Try these in order, with the app open:

1. **Click and drag anywhere in the 3D view** to orbit the camera around the
   scene. Drag right and the view swings around to the left of where you were;
   drag down and you tip up to look at the scene from above. On a phone or
   tablet, drag with one finger — same result.

   ![A left-button drag swinging the camera around a cube and a cylinder.](./media/nav-orbit.gif)
2. **Tap `Pan`** in the bottom-left pad. The pad's arrows relabel themselves
   ("Pan camera up" instead of "Orbit camera up"), and dragging in the 3D view
   now slides the view sideways instead of rotating it. Tap `Orbit` to switch
   back.
   - **In `Pan`, the move and rotate handles step aside.** With a body selected,
     a drag that starts on one of its rings or arrows pans the view like any other
     drag, so you can't turn the body by accident. Tap `Orbit` (or `Select`) and
     the handles grab again. For example: select a cube, tap `Pan`, put a finger
     on the blue ring and drag. The scene slides and the Rotation fields don't change.
   - **With a mouse, you don't have to switch modes at all just to pan for a
     moment.** Hold Shift and drag with the left mouse button, or just drag with
     the right mouse button, to pan the camera without touching the `Orbit`/`Pan`
     toggle. Release Shift or the right button and a plain left-drag orbits
     again, following whatever the toggle is currently set to. This is purely a
     desktop shortcut — it doesn't change what the toggle does for touch or for
     the direction pad.

   ![A Shift-drag, then a right-button drag, sliding the scene sideways without rotating it.](./media/nav-pan.gif)
3. **Use the `+` and `−` buttons** to the right of the direction pad to zoom in
   and out. With a mouse you can also scroll the wheel over the view; on a touch
   screen, pinch with two fingers.

   ![Scrolling the mouse wheel to zoom in, then back out.](./media/nav-zoom.gif)

   The camera goes out as far as 100 m, and the model stays drawn all the way: a
   5 m frame is still there at 50 m. A model bigger than about 20 m on a phone, or
   40 m on a computer, may not fit in the view even from there. Opening it shows as
   much as it can; pan to see the rest.
4. **Tap the face marked TOP +Z** (the blue one) on the view cube in the top-right
   corner to snap the camera to the top view — looking straight down the Z axis,
   with Y running up the screen. The cube turns to show only its top. Now tap the
   face marked FRONT −Y for the front view, or the one marked RIGHT +X for the
   right view. The red face marked RIGHT +X points along the grid's red line, so
   after tapping it you are looking back toward the origin from the +X side.

   ![Clicking the view cube's top face, then (after Views) the front and right faces, the camera snapping to top, front and right views, then Home.](./media/orientation-gizmo-snap.gif)
5. **Tap `Home`** under the cube to return to the standard three-quarter
   (isometric) view. To look from underneath, tap **Views** and choose **Bottom**:
   the bottom face is hidden whenever the camera is above the grid.
6. **Read the scale off the bottom-right readout.** Each minor grid line is
   **10 mm** apart and each brighter major line is **50 mm** apart. The bar above
   the legend shows how long a round real-world distance — 100 mm, 200 mm, and
   so on — is at your current zoom, and it relabels itself as you zoom.

   ![The grid with fine 10 mm lines and brighter 50 mm lines, and the scale readout at the bottom right.](./screenshots/grid-major-minor.png)

---

## The navigation pad (bottom-left)

![The navigation pad: Orbit, Pan, Select and Section, the gear, four arrows, Home, and the plus and minus zoom buttons.](./screenshots/nav-chrome.png)

Pressing the pad's buttons does the same as the gestures above — no mouse drag needed:

![Tapping Pan, then the left and up arrows, then the plus button three times.](./media/nav-chrome-buttons.gif)

| Control | What it does |
|---|---|
| `Orbit` / `Pan` | Chooses what a drag in the 3D view does. The direction pad follows this choice too. |
| `Section` | Cuts the model open with a plane, so you can look inside a case (also **Shift+S**). It is a view control, not an edit, so it sits here beside `Select`. See [Cut the model open](./checking-fit.md#cut-the-model-open). |
| ▲ ▼ ◀ ▶ | Moves the camera one step in that direction — 15° of orbit, or a short pan, depending on the mode above. |
| `⌂` (centre of the pad) | Resets the camera completely: orientation, zoom, and the point it is looking at. |
| `+` / `−` | Zooms in and out one step. |

The buttons and the drag gesture are the same controls underneath, so the view
never ends up in a state you can only reach one way.

In a narrow window (a tablet, or a desktop window under about 860 px) the pad and the view cube
below keep their size or shrink to a compact form to leave room for the toolbar. On a touch tablet the cube is about 110 px wide: tap a face for a quick snap, or **Views** for the exact one. Every button is still there:

![The 3D view at tablet width, with the navigation pad and the view cube in their compact form.](./screenshots/viewport-chrome-compact.png)

### One button on a phone or tablet, ⌄ on a laptop

The full pad takes up about 230 by 190 pixels in the lower left of the 3D view, right where
placed shapes sit. So wherever the Library has stepped down to icons, launchers or a sheet (a
phone, a tablet, or a narrow desktop window), the controls start as **one button** in that
corner. Its picture shows the drag mode you are in (a circling arrow for Orbit, **✥** for Pan,
a dashed box for Select) with the mode's name under it, so you can read the mode without opening
anything.

Example: on a phone or tablet, tilt the view up and select a shape.

1. Tap the button in the lower-left corner. The Orbit, Pan, Select and Section buttons, the **⚙** settings,
   the arrow pad and the zoom buttons open as a popup above it, and the button turns highlighted.
2. Tap **▲** three times. The view tilts up and the popup stays open, so pressing an arrow
   several times is easy. Choosing Orbit, Pan or Select keeps it open too.
3. Tap the shape in the 3D view. The popup closes and the shape is selected, in one tap.
4. To close the popup without tapping the view, tap the button again or press Escape.

To cut the model open from the popup, tap **Section** (the button after Select). The panel with the
axis, slider and offset opens, and while the cut is on a small dot on the corner button says so even
with the popup closed. Details are in [Cut the model open](./checking-fit.md#cut-the-model-open).

Opening a Library or Operations pop-out closes the popup, and the other way round.

On a laptop (a window about 1024 px wide or more for the 3D view, Library and Inspector together) the Library has its
labels and the controls start open. To clear the lower-left corner, tap **⌄** at the
bottom-right of the pad, under the **−** button.

1. The pad folds into the same button. The corner is clear, and a tap where the pad used to
   be now goes to the 3D view.
2. A one-finger drag still orbits (or pans, in Pan mode) and a pinch still zooms.
3. Tap the button to open the popup. Its bottom-right button is now **⌃**: tap it to put the pad
   back in the corner for good.

WarpCad remembers which way you left it on this device, so a reload opens the controls as you
left them. The first time you open WarpCad on a laptop the pad is open.

![The tablet with the navigation controls as the single button in the lower-left corner.](./screenshots/nav-chrome-folded-tablet.png)

![The tablet with the button tapped: the full pad open above it.](./screenshots/nav-chrome-open-tablet.png)

**Mouse-only shortcuts**, on top of the `Orbit`/`Pan` toggle above:

| Gesture | Result |
|---|---|
| Shift + left-button drag | Pans, regardless of the toggle's current setting |
| Right-button drag | Pans, regardless of the toggle's current setting, no modifier needed |

Both are an *additional* way to reach the same pan the toggle already gives
you — a plain left-drag with no Shift held still follows whatever the toggle
currently says. Note that Shift plus a left-button **click** (no drag) still
adds the clicked object to the current selection instead — see
`docs/selection-and-inspector.md` — because a Shift+left press that never
turns into a real drag is a click, not a pan.

### Changing which mouse button pans (the gear icon)

The Shift/right-button shortcuts above are one convention, but not the only
one people are used to — some other tools put pan on the plain left button
instead. Click the **gear icon** next to `Orbit`/`Pan` in the navigation pad
to choose which one WarpCad uses:

1. **Click the gear icon** in the navigation chrome. A short list opens with
   the current choice already marked.
2. **Choose "Left-drag pans, right-drag orbits"** to switch — or choose
   "Shift+Left or Right-drag pans" to go back to the default.
3. Your very next drag in the 3D view already follows the new choice; nothing
   else needs a reload or a re-selection.
4. The choice is remembered: it's saved in your browser and is still active
   the next time you open WarpCad, even after closing the tab.

| Preset | Left-drag | Right-drag |
|---|---|---|
| Shift+Left or Right-drag pans (default) | Orbit, or pans if Shift is held | Pans |
| Left-drag pans, right-drag orbits | Pans | Orbits |

This only changes the *mouse* shortcuts above — the `Orbit`/`Pan` toggle, the
direction pad, and every touch gesture on this page work exactly the same
regardless of which preset is chosen, since there is no Shift key or right
mouse button on a touchscreen to remap.

![The gear's list open above the navigation pad, with "Shift+Left or Right-drag pans" marked as the current choice and the Show collisions switch on below it.](./screenshots/nav-mouse-mapping.png)

### Show collisions (the gear icon)

The same **⚙** list has one more switch, **Show collisions**, on to begin with. While it is on,
whatever a shape runs into turns red as you move it. Tap the switch to turn it off; the choice is
remembered in your browser. See
[Checking that parts fit](checking-fit.md#see-collisions-while-you-move-a-part).

## The view cube (top-right)

![The view cube: a solid cube seen corner-on, with TOP +Z in blue on top, FRONT −Y in green and RIGHT +X in red below, and Home and Views buttons under it.](./screenshots/orientation-gizmo.png)

The view cube shows which way the camera is currently pointing. It is a solid
cube drawn the way the 3D view sees the world: it turns as you orbit and stays
put when you pan or zoom. Each face names its view and the signed axis the camera
sits on when you tap it: **TOP +Z**, **BOTTOM −Z**, **FRONT −Y**, **BACK +Y**,
**RIGHT +X** and **LEFT −X**. The faces are coloured by axis, the same colours as
the grid's axis lines: red for X, green for Y, blue for Z. The two faces of one
axis are the same colour, and the shading is still lit from above, so the top is
the lightest face and the bottom the darkest. Dark edges outline each face, and
the small `az · el` caption underneath gives the exact azimuth and elevation in
degrees.

For example, tap the face marked **TOP +Z** to look straight down at the grid.
The red face marked **RIGHT +X** points along the grid's red line, so after
tapping it you are looking back toward the origin from the +X side. On a phone
the cube is small, but the names still fit; they are also in each face's tooltip
and screen-reader name.

The shades come from the same theme as the rest of the app, so the cube follows
Dark or Light. Choose System, Dark or Light in the Help sheet's footer
([Help](help.md)) and watch the cube: its shades re-colour at once, with nothing
to reload.

**Each face you can see is a button.** Click or tap one and the camera moves
**onto** that face's view, and the cube turns so that face looks straight at you.
Pointing at a face (or reaching it with the keyboard's Tab key) tints it with the
accent colour:

| Face | View you get |
|---|---|
| Top | Looking straight down the Z axis |
| Bottom | Looking up from underneath |
| Right | The right side |
| Left | The left side |
| Back | The back |
| Front | The front |
| `Home` button | Isometric three-quarter view |

**Views reaches the faces you cannot see.** A cube only shows three faces at a
time, and when you look straight at one face the others are edge-on and cannot be
tapped. The **Views** button beside Home opens a grid of all six faces (Top,
Front, Right, Bottom, Back, Left) plus `Home` and `Close`. Its title line shows
the current azimuth and elevation. Tapping a view closes the grid and snaps the
camera; **Close**, or a tap outside the grid, puts it away without changing the
view.

For example, to look at a part from underneath:

1. Tap the cube's **top** face. The camera looks straight down and the cube shows
   only its top face.
2. Tap **Views**. The six-view grid opens.
3. Tap **Bottom**. The grid closes, the camera looks up from underneath, and the
   caption reads `−45 az · −90 el` style values for the new direction.
4. Tap **Home** to return to the three-quarter view.

![The Views grid open over the top-right corner: Top, Front and Right on one row, Bottom, Back and Left on the next, with Home and Close below.](./screenshots/orientation-picker.png)

**On a touch tablet the cube is compact; a face is the quick target and Views
is the exact one.** With a touchscreen at tablet width and up, the cube is about
110 px wide, big enough that every face a three-quarter view shows is at least
44 px across, and small enough to leave your model in view. For example, on an
iPad tap the cube's face marked TOP +Z to look straight down. If your tap lands on the
neighbouring face, tap **Views** under the cube and choose **Top** from the grid.
The grid's buttons are large and never miss.

**On a phone the cube is small, so use Views when you need to be exact.** Beside
the Operations toolbar the cube is about 96 px wide. Tapping a face works, but a
fingertip can land on its neighbour about one time in eight, so for a precise
choice tap **Views** and pick from the large buttons.

Zoom and the point you are looking at are left alone by a snap — only the
direction changes — so you can line up a view without losing your place.

### Section (in the navigation pad)

The **Section** button in the navigation pad, after Select, cuts the model open with a plane you can drag. See
[Cut the model open](checking-fit.md#cut-the-model-open).

## Touch gestures

| Gesture | Result |
|---|---|
| One-finger drag | Orbit, or pan if `Pan` is selected |
| Two-finger pinch | Zoom in and out |
| Two-finger drag | Pan, whichever mode is selected |
| Tap a cube face or a pad button | Same as clicking it |
| Tap **⌄** on the pad, or the navigation button when it is folded | Folds the navigation pad into the one button, or opens it as a popup (remembered on this device) |

The 3D view claims your drags, so the page itself never scrolls or bounces while
you are moving the camera.

## Units

Everything on screen is in **millimetres**. The grid's minor lines are 10 mm
apart and its major lines 50 mm; the scale bar's label always names a real
distance, so you can judge size without opening any panel.

## If the view doesn't appear

If your browser can't start WebGL, the 3D area shows a short message explaining
that instead of a blank rectangle. The navigation pad and view cube keep working —
they drive the camera, not the renderer — so the app stays usable while you fix
the browser setting or move to another device.

## If the 3D view goes blank

Sometimes the system takes the graphics chip back from WarpCad: on an iPhone or iPad after
the app has been in the background, in a browser tab you left for a while, or when a graphics
driver resets. The 3D view then pauses and a banner appears over it. Nothing else is lost.
Your parts, the selection, the camera and the undo history all stay as they were, and the
page never reloads.

**Try it:**

1. Switch to another app for a few minutes, then come back to WarpCad.
2. If the 3D view shows *The 3D view was paused by the system. Restoring…*, wait a moment.
   The view usually comes back by itself within a second or two, and the banner goes away.
3. If the banner instead offers **Restore view**, tap it. WarpCad redraws the scene with the
   same camera, and whatever was selected is still selected, with its handles and the
   Inspector as you left them.
4. Tap **Undo** if you like. It still undoes your last change, because the undo history was
   never touched.

![The 3D view on a phone with the banner "The 3D view was paused by the system and has not come back on its own." and a Restore view button under it.](./screenshots/viewport-restore.png)

If **Restore view** fails twice, the banner says the view could not be restored and offers
**Save a copy**. That saves your project the same way **File ▾ → Save As…** (or
**Download copy**) does, so you can restart the app or browser and open the copy.

## While you are drawing a sketch

There used to be a **Sketch** button on the navigation pad. It is gone: a sketch is now a
shape you drag in from the Library, and the pad never starts one. See
[Sketch primitives](sketch-mode.md).

While the sketch editor is open, the camera stays square-on to the sketch, so the
navigation pad changes:

- the `Orbit` / `Pan` / `Select` row and the ⚙ settings are hidden, because a drag
  **draws** instead;
- the arrows **pan** across the sketch, and zoom works as usual;
- the view cube still turns to show where you are looking, but its faces, Home and Views are off.
  Snapping to Front mid-sketch would turn the sketch edge-on;
- wherever the controls are the one button (a phone or tablet), it keeps the drawing area clear.
  When the Slices or Extrude panel is open, the button sits just above it. Two fingers still pan
  and pinch-zoom.

Everything comes back when you tap **Done** or **Cancel**.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

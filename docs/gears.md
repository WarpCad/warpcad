# Gears

The Library's **Gears** section places involute gears that are ready to print: spur and helical
gears, ring gears, racks, bevels, worms, meshed pairs and planetary sets. You drag one in like any other shape,
then set its teeth, module and shaft in the Inspector. The gear rebuilds where it stands.

All sizes are millimetres and all angles are degrees.

## A worked example: a 36-tooth gear on a 4 mm shaft

1. Open the **Library**. On a phone, tap the **Library** tab at the bottom of the screen.
2. Tap **Gears** to unfold the section. (When the Library is a narrow strip of icons, the gear
   icons are already there; tap a **G** button if your window shows one button per section.)
3. Drag **Spur gear** into the 3D view and let go. The gear lands flat on the grid, axis up, and
   is selected. On a phone, close the Library to see the **Inspector**, and open the Inspector
   tab.
4. Set **Teeth** to `36`. Type the number, or use **−** and **+** to step a tooth at a time.
5. Set **Module** to `1.4`. Beside it the Inspector reads *circularPitch ≈ 4.398 mm*.
6. Set **Thickness** to `8`.
7. Tap **Shaft & hub** to open that group, and set **Bore** to `4`.

Under **Derived sizes** the Inspector now reads **Pitch Ø 50.4 mm**, **Outside Ø 53.2 mm** and
**Root Ø 46.9 mm**. The pitch diameter is the number to use when you space a mating gear.

## What you can place

| Row | What it is | Starts as |
|---|---|---|
| **Spur gear** | A straight, helical or herringbone gear | 24 teeth, module 2, 8 mm thick, 8 mm bore |
| **Internal (ring) gear** | Teeth on the inside of a rim | 48 teeth, module 2, 8 mm rim |
| **Rack** | A toothed bar | 12 teeth, module 2 |
| **Bevel gear** | A cone for shafts that cross; give it the mate's tooth count | 20 and 20 teeth, 90° |
| **Worm** | A threaded rod that drives a worm wheel | 1 start, 16 mm pitch diameter |
| **Worm wheel** | The gear a worm drives | 30 teeth, 10 mm face |
| **Gear pair** | Two spur or helical gears, already meshed | 24 and 18 teeth |
| **Bevel pair** | Two bevels, already meshed | 24 and 18 teeth, 90° |
| **Worm pair** | A worm and its wheel, already meshed | 1 start, 30 teeth |
| **Planetary gear set** | A sun, planets, a ring and a carrier with pins, already meshed | 12 and 18 teeth, 3 planets |

A placed pair is one body. It moves and rotates together, and its two gears are listed under
**Parts** in the Inspector. Tap a part there to read that gear's own sizes. The pair's numbers are
changed with the whole pair selected.

A bevel gear lands resting on its narrow end. Rotate it 180° to stand it on the wide end.

## Planetary gear set

A planetary set is a **sun** gear in the middle, **planets** round it on a **carrier**, and a
**ring** with teeth on its inside. You choose the sun and planet teeth; the ring always has
sun + 2 × planet teeth.

### A worked example: a 5 : 1 reduction

1. Open the **Library**, unfold **Gears**, and drag **Planetary gear set** into the 3D view. It
   lands flat on the grid, resting on its carrier, and is selected.
2. Open the **Inspector**. It starts with **Sun teeth** `12`, **Planet teeth** `18` and
   **Planets** `3`.
3. Under **Derived sizes** read **Ring teeth 48** and the three drive ratios:

   | Held still | You turn | It drives | Ratio |
   |---|---|---|---|
   | Ring | Sun | Carrier | 5 : 1 |
   | Carrier | Sun | Ring, backwards | 4 : 1 |
   | Sun | Ring | Carrier | 1.25 : 1 |

4. Type `5` in **Planets** and press Enter. The Inspector refuses: five of these planets would
   touch. It names the nearest set with five planets (a 17-tooth sun, 18-tooth planets and a
   53-tooth ring) and the counts your teeth do take. The set is unchanged.
5. Tap **4** under **Planets**. Only the counts that fit are offered.

### Which tooth counts work

Planets can only be spaced equally when **sun teeth + ring teeth** divides by the number of
planets. They also need room not to touch each other. The **−** and **+** buttons on **Sun
teeth** and **Planet teeth** jump by the amount that keeps the spacing equal: 3 teeth with 3
planets, 2 with 4. When you type a count that doesn't work, the refusal names the nearest one
that does. If you need to change both counts, pick a **Planets** count of 2 first: any teeth
take it.

### Parts, carrier and shaft

The set is one body, with its **Parts** listed in the Inspector: **sun**, **planet-1** and so
on, **ring**, **carrier** and **pins**. Tap a part to read its sizes.

- **Sun bore** and **Carrier bore** are under **Shaft & hub**.
- **Pin diameter** sets the pins and the holes the planets turn on (a loose fit). It starts at
  3 mm.
- **Carrier and pins** set to **No** leaves just the gears, for your own axles.
- A **helical** set gives the planets and the ring the opposite hand to the sun. The planets of a
  **herringbone** set can't be slid into place after printing, so print straight or helical sets
  if you plan to assemble them.

See [Printing pairs and sets](#printing-pairs-and-sets) to get the set onto the print bed.

The sun's shaft takes a plain bore only. D-flats, keyways, hubs and set screws on a planetary
sun are not available in the app yet.

## Printing pairs and sets

A **Gear pair**, **Bevel pair**, **Worm pair** or **Planetary gear set** exports as separate
pieces in one file, each [closed on its own](export.md#checking-a-file). To print the planetary set from the example above:

1. Select the set and choose **File ▾ → Export…**, then **STL** and **Export**.
2. Open the file in your slicer and split it into separate objects (often called **Split to
   objects**). You get nine: the sun, three planets, the ring, the carrier and three pins.
3. Lay each piece flat on the bed. In the file they sit in their assembled places, with the gears
   above the carrier, so they won't print as they arrive.

Straight from the Library, meshing teeth have no play between them. If your slicer joins two
touching gears into one object (most likely at a module of 1 or less), export each gear on its
own: drag single gears with the same teeth and module instead.

### Holes and extra shapes

You can drill one gear of a set and still print the pieces separately. To add a 2 mm hole to the
drive gear of a **Gear pair**:

1. Drag a **Gear pair** into the view, then drag a **Cylinder** onto the larger gear, away from
   its centre hole. Set the cylinder's **Diameter** to `2` and make it tall enough to pass right
   through.
2. Click the pair, then click the larger gear again, so only **drive** is selected.
3. Shift-click the cylinder and press **Subtract**. The hole is cut in the drive gear alone.
4. The result, `Subtract 1`, is selected. Choose **File ▾ → Export…**, **STL**, **Export**.
   Split it to objects in your slicer: there are two, the drilled drive gear and the pinion.

**Intersect** on one gear works the same way.

You can also **Group** a set with other shapes, leaving **Merge parts** ticked. Each gear is still
written as its own piece wherever no other shape overlaps it:

- A shape that overlaps a gear is joined to that gear only.
- A shape that touches a gear, such as a plate under the set, stays its own piece in the file, but
  prints stuck to it.
- Shapes whose faces match edge for edge, such as a gear stacked on an identical gear, are written
  as one piece.

These write the whole set as one combined shape, and gears that touch come out fused:

- **Union** of a shape onto one gear.
- **Union**, **Subtract** or **Intersect** with the whole set picked rather than one gear.
- **Group** with **Merge parts** unticked for the set.

## Straight, helical and herringbone

Beside the **Spur gear** row, choose a **Tooth style** before you drag: **Straight**,
**Helical 20°** or **Helical 30°**. In the icon strip, tap the Spur gear icon to reach the list.

After placing, **Helix angle** takes any value from 0° to 45°, **Hand** chooses which way the
teeth lean, and **Herringbone** turns the teeth back at mid-thickness. Two separate helical gears
mesh only with the same helix angle and **opposite** hands. A **Gear pair** sets the second hand
for you.

### Relief groove on a herringbone

A **relief groove** is a gap round the middle of a herringbone gear, where the two sets of teeth
meet. It cuts the teeth down to the root diameter, giving a cutter somewhere to run out and
sparing you a perfect seam at the point of the V.

There is no button that adds a groove. Ask the [Assistant](./ai-partner.md) for one, or add it to
the saved project file. Once a gear has one, you change it in the Inspector.

To have the Assistant give a gear a 2 mm groove:

1. Place a **Spur gear** and set **Thickness** to `10` in the **Inspector**. Leave it selected.
2. Open the **Assistant** and tap **Ask about Spur gear 24T 1**. After the reference it adds, type:
   *make it a herringbone with a 25° helix and a 2 mm relief groove*, and send.
3. The gear turns herringbone, with a 2 mm gap centred halfway up. Tap **Undo AI turn** to take it
   back.

An [MCP client](./mcp.md) does the same with `set_params`, naming `herringbone`, `helixAngleDeg`
and `grooveMm`.

To add the groove by hand to a 24-tooth, 10 mm thick herringbone gear:

1. Place a **Spur gear**, set **Thickness** to `10`, **Helix angle** to `25` and **Herringbone**
   to **Yes**.
2. Save the project, and open the file in a text editor.
3. Find the gear's line (it contains `"op":"gear.spur"`) and add `"grooveMm":2` inside its
   `params`, next to `"herringbone":true`:

   ```
   "herringbone":true,"grooveMm":2
   ```

4. Save the file and open it again with **File ▾ → Open…**.

The gear now has a 2 mm gap centred halfway up. Select it and the Inspector shows **Groove
width**: type `3` to widen it. Setting **Herringbone** to **No** removes the groove too.

- A groove is at least 0.01 mm and **less than half the thickness**: under 5 mm on this gear.
- The bore has to leave a wall at least one **Module** deep under the root diameter.
- Printed flat, the teeth above the groove start in mid-air and reach out about two modules. Check
  your slicer's preview and add supports there if it needs them.
- Only a **Spur gear** takes one. A ring gear, a pair or a planetary set does not.

## Module, pressure angle and mating gears

- Gears mesh when they have the same **Module** and the same **Pressure angle**.
- **Pressure angle** has one-tap buttons for 14.5°, 20° and 25°, and takes other values from 5°
  to 35°.
- Two gears you placed separately are put together with [**Mesh**](#meshing-two-gears). By hand,
  two straight gears' axes go (pitch Ø of one + pitch Ø of the other) ÷ 2 apart. A pair, or a
  worm wheel, reads this out as the **centre distance**.
- With few teeth the Inspector warns of **undercut**: the tooth roots come out thin. Add teeth or
  raise the pressure angle.

## Meshing two gears

**Mesh** takes two gears that are already in the scene and moves one against the other: the right
distance apart, with the teeth between each other. The button is **⚙ Mesh** on the Operations
toolbar, beside **Align**. On a narrow window it is inside **Arrange ▾**. It appears once your
project has a gear, and stays dimmed, with the hint *Select two gears*, unless exactly two gears
are selected.

The gear you select **first** stays where it is. The gear you select **second** moves.

### A worked example: a 3 : 1 pair

1. Open the **Library**, unfold **Gears**, and drag **Spur gear** into the 3D view. In the
   **Inspector**, set **Teeth** to `36` and **Module** to `1.4`.
2. Drag a second **Spur gear** into the view, anywhere. It starts with the sizes you just set, so
   the module already matches. Set its **Teeth** to `12`.
3. Click the 36-tooth gear, then Shift-click the 12-tooth gear. On a touch screen, switch the
   navigation controls (bottom-left) to **Select** and drag a box round both. A gear keeps the
   name it was placed with, so here the 36-tooth gear is listed as **Spur gear 24T 1** and the
   12-tooth gear as **Spur gear 36T 1**.
4. Tap **⚙ Mesh** on the toolbar. The panel names the gear that will move and the one that stays
   put, and reads **Centre distance 33.6 mm · Ratio −3 : 1**. If the names are the wrong way
   round, tap **⇅ Swap**.
5. Tap the panel's **Mesh** button. The small gear jumps beside the large one, and the panel reads
   *Meshed — nothing left to move*.
6. Press **Escape** or tap outside the panel. **Undo** once puts the small gear back where you
   dropped it.

The ratio is the turns of the moving gear for one turn of the other. A minus sign means they turn
in opposite directions, as two ordinary gears do. A pinion inside a ring gear has a positive
ratio.

Mesh does not lock the gears together. Dragging either one afterwards moves it on its own.

### The panel's options

| Option | What it does |
|---|---|
| **Backlash** | The play between the teeth, in millimetres. It starts at what the two gears are cut with. A larger number moves their shafts further apart; a smaller one is refused |
| **Keep direction** | Ticked, the gear slides along the line between the two centres, so it stays on the side you put it. Unticked, it goes to the other gear's +X side (in the YZ plane, the +Y side) |
| **Align phase** | Ticked, the gear also turns so a tooth meets a space. Unticked, it only moves, and the teeth may collide |

### What Mesh can place

- Straight, helical and herringbone **Spur gears**. A helical pair needs the same helix angle and
  opposite hands.
- A pinion inside an **Internal (ring) gear**.
- A pinion on a **Rack**. A rack has no ratio. **Keep direction** does not apply, and when the
  rack is the gear that moves, it slides along its own length.
- One gear of a **Gear pair** or **Planetary gear set**: drill into the set so only that gear is
  selected. The **whole set** moves with it, and Mesh does not check whether the set's other gears
  clear the gear you meshed to.

### When Mesh says no

The panel says why, and its **Mesh** button stays dimmed. For example, gears of module 2 and 1.5
read *Module 2 mm and 1.5 mm differ — gears only mesh with the same module.* Mesh also refuses:

- Bevel gears, worms and worm wheels. Use **Bevel pair** or **Worm pair** from the Library.
- Shafts that aren't parallel, or a gear tilted so its axis is not along X, Y or Z.
- Gears at heights where their faces don't overlap.
- A gear that has since been aligned to another shape, mirrored, or changed with **Enlarge** or
  **Fit**. Undo that step, or place a new gear. Editing its teeth or module, moving it, rotating
  it and **Align** to the **World origin** are all fine.
- Two parts of the same set, which already move together.

A line starting **Check:** is a warning. Mesh still works; test the fit before you rely on it.

## Shaft and hub

Open **Shaft & hub** in the Inspector. **Bore** is the hole's diameter; `0` leaves the gear solid.

On a **spur gear** and a **worm wheel** you can also set:

| Setting | What it does |
|---|---|
| **Bore fit** | **As drawn**, or a printing allowance added to the bore: **Close** (0.18 mm) or **Loose** (0.41 mm) |
| **Bore angle** | Turns the flat or keyway round the shaft |
| **D-flat** | A flat inside the bore for a D-shaped shaft; the number is how far it cuts in |
| **Keyway** | A slot beside the bore, by width and depth |
| **Nut trap** | A pocket in one face for a metric nut, hex or square |
| **Hub** | A round boss on the top face, the bottom face or both |
| **Set screw** | A screw hole through the hub, with an optional trapped nut. Add a **Hub** first |
| **Lightening holes** | A ring of holes through the web |

A **bevel gear** takes **Bore fit**, **Bore angle**, **D-flat**, **Keyway**, **Nut trap**, **Hub**
and **Set screw**, with these differences:

- The hub and the nut trap are always on the wide end, so there is no face to choose.
- **Hub length** gives a hub as wide as the root circle at the narrow end. Switch **Hub** on to set
  its diameter too: it starts at the same length and takes the **Hub length** field's place.
- A nut trap and a set screw can't both be used, because the set screw's hub covers the only face.
  To trap a nut for the screw itself, set **Trapped nut** to **Yes** under **Set screw**.
- Without a hub, a nut trap has to stay inside the teeth all the way down, and the gear gets
  narrower toward its point. A trap that is too deep or too wide is refused.
- There are no lightening holes.

Pairs take a bore for each gear (and a bevel pair a hub length for each).

### A worked example: a bevel gear with a set screw

1. Drag **Bevel gear** from **Gears** into the 3D view, and open the **Inspector**.
2. Tap **Shaft & hub**. **Bore** reads `6`.
3. Tick **Hub**, then set **Hub diameter** to `20` and **Hub length** to `10`. A round boss appears
   on the wide end, and the gear is 10 mm longer.
4. Tick **Set screw**. An M3 screw hole goes through the side of the hub into the bore.
5. For a screw that tightens against a nut, set **Trapped nut** to **Yes**. A slot for the nut opens
   in the end of the hub. If the Inspector says the hub is too small for the nut, make **Hub
   diameter** larger first.

Turning a feature on starts it at a size that fits the gear. If a size can't be built, the
Inspector says why under the field and leaves the gear as it was. For example, a bore that would
cut into the teeth is refused.

### Setting them through the Assistant or an MCP client

The [Assistant](./ai-partner.md) and an [MCP client](./mcp.md) set the same features on a **spur
gear**, a **worm wheel** and a **bevel gear** (which takes no lightening holes).

To have the Assistant give a gear a hub and a set screw:

1. Drag **Spur gear** from **Gears** into the 3D view, and leave it selected.
2. Open the **Assistant** and tap **Ask about Spur gear 24T 1**. After the reference it adds, type:
   *give it a 20 mm hub, 10 mm long, with an M3 set screw*, and send.
3. A round boss appears on the top face, with a screw hole through its side. In the **Inspector**,
   **Shaft & hub** shows **Hub** and **Set screw** ticked. Tap **Undo AI turn** to take both back.

An MCP client does the same with one `set_params` call, using the gear's id from `describe_scene`:

```json
{
  "id": "spur-abcdef-1",
  "params": [
    { "name": "hub", "value": { "diameterMm": 20, "lengthMm": 10 } },
    { "name": "setScrew", "value": { "spec": "m3" } }
  ]
}
```

A value of `null` removes a feature: `{ "name": "setScrew", "value": null }`. A hub can't be
removed while a set screw goes through it, so remove both in the same call.

| Setting | Name | Value |
|---|---|---|
| **Bore fit** | `boreFit` | `"close"` or `"loose"` |
| **Bore angle** | `boreAngleDeg` | degrees |
| **D-flat** | `dFlatMm` | how far it cuts in, mm |
| **Keyway** | `keywayMm` | `{ "width": 2, "depth": 1 }` |
| **Nut trap** | `nutTrap` | `{ "spec": "m8" }`, and optionally `shape`, `side`, `fit`, `depthMm` |
| **Hub** | `hub` | `{ "diameterMm": 20, "lengthMm": 10 }`, and optionally `side` |
| **Set screw** | `setScrew` | `{ "spec": "m3" }`, and optionally `angleDeg`, `nutTrap` (`true` or `false`) |
| **Lightening holes** | `lighteningHoles` | `{ "count": 4, "diameterMm": 6, "onRadiusMm": 14 }` |

A planetary set's sun takes only its bore this way.

## What carries over to the next gear

The Library remembers the sizes you last set for each gear row, so the next one you drag starts
the same way. The **↺** button beside the row goes back to the starting sizes. Of the shaft
settings only the **Bore** (and hub lengths) carry over; flats, keyways, nut traps, hubs, set
screws and holes start off.

A gear keeps the name it was placed with. A gear dropped as `Spur gear 24T 1` is still called that
after you change its teeth; rename it at the top of the Inspector.

## Porting a jscad-gears (V1) script

| V1 name | Field in WarpCad | Conversion |
|---|---|---|
| `circularPitch` | **Module** | module = circularPitch ÷ π |
| `toothCount` | **Teeth** | The same number. V1's negative count is the **Internal (ring) gear**; 0 was the **Rack** |
| `centerHoleDiameter` | **Bore** | The same number |
| `diametralPitch` | **Module** | V1's value is 1 ÷ module (not teeth per inch) |

V1's `pressureAngle` cut a slightly smaller angle than it named. To match a part already printed
with `pressureAngle: 20`, set **Pressure angle** to 18.88°. For new gears use 20°.

V1 added no root clearance unless asked, and WarpCad adds a quarter of the module, so a ported
gear has slightly deeper tooth spaces.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

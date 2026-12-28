# Strength checks for printed parts

WarpCad's strength checks estimate where a printed part is likely to break and how much margin it has,
from a table of plastic properties and the way the part sits on the print bed. This page covers the materials
the Assistant can quote, how to ask where a part breaks, what that check assumes, pressure parts, and how far to
trust the numbers.

## Materials

Ask the **Assistant** about a plastic and it reads the app's own material table, with its sources, instead
of recalling a number. The table covers PLA and PETG. Every figure comes with a range (a low and a high end)
and the datasheet or paper it came from, so the Assistant quotes ranges, never a single "exact" strength.

**Try it.** Open **Assistant** and type: *Compare PLA and PETG for a part loaded across its layers.*

1. Open **Assistant** in the header and type the question above, then press **Send**.
2. A row appears in the chat while the Assistant reads the table (it is named `list_print_materials`).
   Nothing in your project changes.
3. The reply lists strength, stiffness and softening temperature for both plastics as ranges, for example
   *PLA 25 to 49 MPa across the layers, softening at 55 to 60 °C*, and says which figure is least certain.

![The Assistant comparing PLA and PETG across the layers](screenshots/strength-materials.png)

A load across the layers is weaker than one along them, because each layer is a seam. Say which way the
part is printed and which way it is pulled, and the figures are adjusted for that. Strength and stiffness are
in MPa (1000 MPa is 1 GPa), temperatures in °C. No safety factor is applied: that is your call.

A name the table does not hold, such as *nylon*, is refused with the list of the materials it does know.

## Ask where a part breaks

Ask the **Assistant** how a part will do under a load and it runs a strength check on it: a hand calculation
from the part's own shape, the material table above, and the way the part sits on the bed. The reply gives the
highest stress, where on the part it is, how much margin PLA and PETG each have, and which way up to print it.

**Try it.** Place a cube, set it to 60 × 12 × 6 mm. Open **Assistant** and type: *This bar is clamped at one
end and a 2 kg weight hangs from the other. Will it hold in PLA?*

1. Drag a **Cube** into the 3D view. In the Inspector set its **Size** to X `60`, Y `12`, Z `6`, so it lies
   flat along X.
2. Open **Assistant** in the header, type the question above, and press **Send**.
3. A row named **Checked strength** appears while it works, with the peak stress on its second line. Nothing
   in your project changes.
4. The reply restates the load in newtons (*2 kg is 19.6 N*), gives the stress at the clamped end in MPa
   (about 16 MPa, on the top face), gives the margin in PLA and in PETG, and tells you to print it lying flat,
   as it sits.

![The Assistant's reply to a strength check on a clamped bar](screenshots/strength-check-reply.png)

The **margin** is the plastic's strength divided by the peak stress. A margin of 3 means about three times the
load would break it; 1 means it breaks at this load. No safety factor is applied, and the check never calls a
part safe: it gives you the numbers and you decide. The reply also gives a margin for a load left on for
months, which is much lower, because plastic creeps (PLA most of all).

### When a margin is below 1

A margin below 1 means the part would break at this load, and the card says so in a line of its own, outlined
in red. The same line is in the Assistant's answer and in what an agent gets from `check_strength` and
`analyse_stress`.

**Example.** Select the 60 × 12 × 6 mm bar, tap **Strength check** (see
[Strength check without the Assistant](#strength-check-without-the-assistant)), tap **−X**, type `10` in
**Load** with **kg** chosen, and tap **Check**. The margins are 0.64 in PLA and 0.575 in PETG, and the card reads:

> At this load the part would break, printed as placed (PLA margin 0.64 and PETG margin 0.575, below 1). Lower
> the load or make the part bigger.

At 6 kg only PETG is below 1, so the line names PETG alone and, in place of *make the part bigger*, gives the
other figure:

> At this load the part would break, printed as placed (PETG margin 0.959, below 1). Lower the load; PLA
> printed as placed has a margin of 1.07 (0.979 to 1.1), which goes below 1 at its low end and is not a pass.

The line judges the best figure of each margin, in the print orientation the card names. No line does not mean
the part is safe: a margin of 1.07 has no safety factor in it, its range can go below 1, and a load left on for
months breaks a part sooner. A snap-fit clip is told to bend less, or to have a longer or thinner arm.

A **Stress analysis** has one margin, across the print layers, so its line says *would break across its
layers* and it speaks only for them. Its card can show a peak stress far over the plastic's strength with no
line, when that stress runs along the layers: compare the peak with the hand formula's margins. The peak it
uses also grows with finer cells at a sharp inside corner or where the part is held.

You can give a load in kilograms, pounds or newtons. Say where the part is held and where the load acts. If you
leave either out, the Assistant asks rather than guessing.

| Ask about | What it works out |
|---|---|
| A hook, a shelf bracket, an arm held at one end | Bending at the held end (a cantilever) |
| A bar resting on two supports, with a load between them | Bending under the load (a beam) |
| A leg or a post pushed along its length | Crushing, and buckling for how each end is held; it asks you if you have not said |
| A snap-fit clip | How far the arm stretches when it bends, against how far the plastic can |
| A spur gear from the Gears library | Bending at the tooth root (the Lewis formula); a helical gear is not covered |
| A tube under pressure | The stress in its wall; see [Pressure parts](#pressure-parts) |

### Strength check without the Assistant

You do not need an Assistant, a key or a connection to check a bar. Select the part and the Inspector's **Analyse**
section has a **Strength check** button that asks the same question with choices instead of words, and gives the same
numbers and the same card.

**Example.** Drag a **Cube** into the 3D view and set its **Size** to X `60`, Y `12`, Z `6`, so it lies flat along X.
With it selected, scroll the Inspector to **Analyse** and tap **Strength check**.

1. The panel opens on its inputs. Leave **Held** on **Clamped at one end**, tap **−X** under **Held at**, type `2` in
   **Load** with **kg** chosen, leave **Direction** on **Down**, and tap **Check** (or press Enter in the load).
2. The panel gives a **Load** of 19.6 N and a **Peak stress** of about 16.3 MPa at the clamped end, on the top face:
   19.6 N × 60 mm, over the bar's section modulus of 12 × 6² / 6 = 72 mm³. Below are the margin in PLA and in
   PETG, the print orientation to prefer, and **Assumptions** and **Not checked**, folded.
3. Tap **Show on part**: a marker reading *16.3 MPa* sits on the top face at the clamped end. The panel folds to its
   title and buttons so it does not cover the marker; tap **See the figures** to open it again, or **See the part** to
   fold it. **Hide marker** takes the marker off. Every check in this panel folds the same way.
4. Tap **kg** to **N**: the answer greys out, because an input changed. Tap **Check** again for the new figures.

![The Strength check panel for the 60 × 12 × 6 mm bar clamped at −X with 2 kg](screenshots/strength-panel.png)

**Held** has three choices. **Clamped at one end** holds the side you tap under **Held at** and loads the far end.
**Resting on two supports** rests the part on the two ends of the axis you tap under **Supports along**, and puts the
load midway on the surface it arrives at. **Pushed along its length** stands the part on the side under **Base at**
and pushes it towards that base; it asks how its two ends are held under **Ends** and does not guess, so **Check**
stays off until you choose. Tick **Holds a person** or **Over a person** and the card adds the load-test line.

A load must be above zero (the field turns red and **Check** stays off until it is). Nothing in your project
changes, and an edit to the part runs the check again with the same inputs. A part that is not a closed solid gets a
sentence saying why. A snap-fit clip, a gear tooth and a pressure part are not offered here: ask the Assistant.

## Reading the result

After the reply, the Assistant shows a **card** under the **Checked strength** row. It repeats the numbers
with their units: the load in newtons, the peak stress in MPa, where on the part it is, and the margin in
each material. It gives no pass mark: a margin is a ratio, not a sign-off.

![The strength check card under the reply](screenshots/strength-card.png)

**Try it.** Run the clamped-bar check above, then:

1. After the reply, tap **Show on part** on the card.
2. The view frames the bar and a marker shows *16.3 MPa* on the top face at the clamped end, where it would
   crack. On a phone or tablet the Assistant sheet drops to **Half** so the marker stays above it.
3. Tap **Hide marker** to remove it.

![The marker at the clamped end of the bar](screenshots/strength-marker.png)

![Tapping Show on part, then Hide marker](media/strength-show-on-part.gif)

The marker is only a picture on the view. It does not select the part, change anything in your project or
enter History. It goes by itself when you edit or delete the part, and when you send the next message. A card
with no location in it has no **Show on part** button. A pressure result's warning is printed in full on its
card, and there is nothing on the card to fold it away.

When the Assistant takes a picture of the part with `capture_view`, it can ask for the same ring and label at the
point the check gave (a `marker` with the point in millimetres and a label such as *16.3 MPa*), so a picture the
Assistant looks at, or one an agent without a viewport asks for, shows where the part breaks.

## Reading the colours

When a check gives the stress across the whole part, not just one number, **Show on part** paints the part
with it. Blue is idle, red is where it is highest, with a scale in MPa beside it. (Today this view runs on a
stored example field; the Assistant tool that makes real ones is `analyse_stress`, still to come.)

**Try it.**

1. Tap **Show on part** on the card. The part turns blue to red, the other parts dim, and a small legend
   appears under the view cube (on a phone, a bar under the toolbar) with the lowest and highest value and
   **Peak** in MPa.
2. Red is the highest stress; the number beside **Peak** is that stress in MPa.
3. Tap **Deflection** to see the shape the part bends into, exaggerated so it is visible. Tap it again to
   straighten it.
4. Tap **Close** (or **Hide colours** on the card) to return to the part's own colours.

![A bar coloured by stress, with the legend](screenshots/strength-field-laptop.png)

![The same view on a phone, with the legend as a bar](screenshots/strength-field-phone.png)

While the colours are shown, the move and turn handles are hidden, because moving the part would make the
colours wrong. They come back on **Close**. The colours are a picture only: nothing is saved, undone or
changed in your project. A cell with no value is drawn grey. If you cut the part with a section plane, the
cut face shows the section colour, not the stress inside.

## What it assumes

Every reply lists what the check assumed and what it did not check. The main points:

- **The middle of an end.** In the panel, tapping a side (**−X**, **+Z** and the rest) holds or loads the middle of that end
  of the part: the middle, by area, of the flat face there, not a corner and not a point you typed. One rounded corner
  moves it only a little. An end that is a point or an edge has no flat face, so the middle of its corners is used.
- **The ends of a lightened mesh.** A mesh from [Lighten](#lighten-a-part) has lopsided ends, so the panel uses the
  middles the original's faces had, where it has them for **both** ends of the member. Lighten saves one for each flat
  face that was loaded or kept solid (a face that was only held is not enough). Moving, turning, resizing or mirroring the
  mesh carries them with it. With only one end's middle, or none (a mesh lightened before this was saved, or one you have
  since cut or joined to something), both ends are found from what is left, and a straight pull can then show as bending:
  use [Stress analysis](#full-analysis-where-a-part-is-stressed-and-how-it-vibrates) for it. Use Stress analysis too for a
  lightened **L-shaped or stepped part**, whichever middles it has: Strength check is a hand formula for a straight member.

  For example, **Cube** 80 × 30 × 10 mm, then in **Analyse → Lighten** choose **Held face** **−X**, **Load face** **+X**,
  **Force** `200` lb **+X**, **Keep solid** **−X**, **Keep** `40` %, **Lighten** and **Apply**. In **Strength check**
  leave **−X** held, enter `200` lb and **+X**: it says the load runs along the member, so nothing bends it, as it does for
  the plain bar. Choose **−Z** instead and it gives a stress.
- **A straight member.** The part between where it is held and where the load acts is treated as one straight
  bar. The check cuts sections across it along its length and uses the worst one, so a hollow part is read
  with its hole. It also looks between those sections for a narrow place, such as a groove, a notch or a cross hole,
  and cuts there too. When the line from the held point to the load is not square to the end of the part, the part is
  also cut parallel to that end, and **Assumptions** says so. A groove cut at an angle across the bar can still read
  low. An L-shaped hook is read correctly when it is held at the plate and loaded at the arm's tip; a line that
  wanders off the part is flagged in the reply.

  For example, **Cube** 80 × 30 × 10 mm at X `0`, Y `0`, Z `5`, then a second **Cube** 2 × 40 × 10 mm at X `-35`,
  Y `0`, Z `10`. Select the bar, then the small cube, and **Subtract**: a groove 2 mm wide and 5 mm deep, 5 mm from
  the −X end. In **Strength check** hold **−X** and put `200` lb **Down**: it gives about 1590 MPa at the inside
  corner of the groove, where the plain bar gives 142 MPa.
- **A part that is not straight.** A sideways load that acts above or below the middle of the held end also twists the
  part, and a bend in the part raises the stress at its inside corner. Strength check includes neither, so it can read
  low: about a third low on one Z-shaped part. Use
  [Stress analysis](#full-analysis-where-a-part-is-stressed-and-how-it-vibrates).
- **Inside corners.** Where the part steps in thickness, the stress is higher at the corner. The check finds a
  step, multiplies by a stress concentration factor, and says when the corner is sharper than its chart
  covers, which means the real stress is higher still. A fillet on that corner helps more than anything else.
- **Solid, and printed two ways.** The part is taken as solid (100 % infill). It is compared as it sits on the
  bed and turned 90°, because a print is weaker when the load pulls its layers apart.
- **A steady load.** The held end is fixed firmly, and the load is put on slowly and held still. Impact, heat,
  moisture, the screws or clamp, and twisting are not checked.
- **People.** If the part holds a person or hangs over one, say so. The reply then says that a printed
  prototype must be load-tested before use.

## Frames: stools, brackets and trusses

A frame is a part made of legs, struts and rails joined at corners. The Assistant can split a load between
them and tell you the force in each member, what each foot pushes back with, and whether a leg is close to
buckling (bowing sideways under a push along its length).

**Try it.** Place a four-legged stool in the project: one 20 mm round leg, 400 mm tall, stands in for each
leg. Open **Assistant** and type: *A 100 kg person sits on this. Do the legs buckle?*

1. A row named **Analysed frame** appears while it works, with the largest compression on its second line.
   Nothing in your project changes.
2. The reply restates the weight (*100 kg is 981 N*) and gives the load on each leg in newtons: 245 N, a
   quarter of the weight, since the four legs share it equally.
3. It gives a **buckling margin** for a leg **free at the top**, as on a stool with no stretchers, and for a
   leg **held by stretchers**. For a 400 mm leg of 20 mm round PLA the first is about 1.6 and the second about
   6.3, so the stretchers make a leg about four times harder to buckle.
4. It says which end condition it assumed for each member, and lists what it did not check.

![The Assistant's reply to a stool frame](screenshots/strength-frame-reply.png)

A margin is the load that would buckle the leg divided by the load it carries. A margin near 1 means it is on
the edge. The check applies no safety factor, so choose your own, and a printed part under a person must be
load-tested before use. A leg's end condition moves its buckling load by up to 16 times, so the Assistant
asks how the ends are held if you have not said. It also works for a bracket made of two bars, a roof truss or
any stick model: name the points where members meet, which ones are held (the feet, the wall) and where the
load lands.

It stops and tells you in a sentence when a model has no supports, when it can still move like a hinge (it
names the corner that is loose), when a member names a part that is not in the project, or when the model has
more than 50 corners or 100 members.

## Full analysis: where a part is stressed, and how it vibrates

The hand formulas above treat a part as a beam. When the shape is not a beam (a bracket with an inside
corner, a part with a hole), ask for a **full analysis**. The Assistant fills the part with small cubes,
solves the load on them in the background, and reports the peak stress and where it is. It never changes
your project.

**Before you start.** Connect the Assistant, and have exactly one solid body in the project. Say which face
is held and where the load goes: with no held face the part would simply fly away, and the Assistant will
tell you so rather than guess.

**Example.** Use an L-shaped bracket: a back plate with an arm sticking out of it, joined into one body (the
bracket from *Ask where a part breaks* works). Open **Assistant** and type:

> Fix the back face, put 222 N down on the top face, and show me the stress in PETG.

1. Press **Send**. A progress line under the tool's name counts up (*working 40 %*) while the solve runs.
   The viewport stays live: you can orbit and zoom meanwhile. **Stop** ends the solve at once.
2. When it finishes, the reply gives the peak stress in MPa and where it is, the largest movement in mm, the
   mesh size it used, and how close the answer is expected to be. It also compares itself with the hand
   formula when one fits, and says when they disagree by more than the stated tolerance.
3. On the result card, tap **Show on part**. The bracket is coloured by stress: the inside corner turns red,
   and the legend reads in MPa.

If you change the part while the solve is running, the result is thrown away (it would describe a part you
no longer have) and the Assistant says so. Ask again.

**Natural frequencies.** Ask *at what frequency does this arm ring?* and the Assistant runs the same part in
**modal** mode: the lowest natural frequencies in Hz and where each one moves most. A part whose frequency
is near a motor's speed will shake. On a laptop a small bracket takes about 5 to 15 seconds, and a thin-walled
box about 15 to 25 seconds. A thin part much larger than that can run past the two minutes a solve is allowed, and
the reply then says it ran out of time.

**What it does not do yet.** Heat (a part sitting near a hot end or in a car) is not available from the
Assistant yet, and asking for it gets a plain refusal. Parts over 100,000 cells are refused
with the size they would need, so reduce the cell count or ask about a smaller part.

**What to trust.** The stress is read at the middle of each cube, so a sharp corner reads low. In the
checked case, a clamped bar, the deflection and the first frequency came within a fraction of a percent of
the textbook answer, and the peak stress about 18 % under it. The result states its own accuracy; use the
hand-formula margin for a pass or fail, and the colours for *where*. A pressure part is still never signed
off, here or anywhere (see below).

### Stress and vibration analysis without the Assistant

The same full analysis is in the Inspector, with no Assistant, key or connection. Select the part and the **Analyse**
section has a **Stress analysis** button. It asks the same question with choices instead of words, runs the same solve
in the background, and gives the same card.

**Example.** Use the L-shaped bracket from the Assistant example above (a 40 × 20 × 4 mm arm with a 4 × 20 × 34 mm back
plate at its −X end, joined into one body). Select it, scroll the Inspector to **Analyse** and tap **Stress analysis**.

1. Leave **Stress** chosen at the top. Tap **−X** under **Held face**: the back of the plate is held still.
   Tap **+X** under **Load face**: the end of the arm takes the load. Type `222` in **Force** with **N** chosen, leave
   **Direction** on **Down**, tap **PETG**, and tap **Run** (or press Enter in the force).
2. **Run** becomes a bar that fills while the part is solved, with **Stop** beside it. The view stays live, so you can
   orbit and zoom meanwhile. **Stop** ends the solve at once and says *Stopped; nothing was changed.*
3. The panel gives a **Load** of 222 N and a **Peak stress** of about 135 MPa, and says where: a little over 4 mm
   from the held face, at the inside corner where the arm meets the plate. That is far over what PETG takes, which is
   the point of the example: a thin arm and a hard push. **Assumptions** and **Not checked** are folded below.
4. Tap **Show on part**. The bracket is coloured blue to red, red at the inside corner, and the legend reads in MPa.
   **Deflection** on the legend draws the bend exaggerated. **Hide colours** (or the legend's **Close**) brings the
   part's own colours back. The panel folds to its title and buttons while the colours are on, so the part and the
   legend are both in view; tap **See the figures** to read the numbers again.

![The Stress analysis panel for the bracket held at −X and loaded down at +X, coloured by stress](screenshots/stress-panel.png)

**Vibration.** Tap **Vibration** at the top and the load fields go away: it needs only the **Held face**. It gives the
lowest natural frequency in Hz and where the part moves most, and **Show on part** colours the first mode's shape. On a
laptop the example bracket answers in about 5 to 15 seconds. A thin-walled shape takes longer: a 60 × 40 × 30 mm box
with 2 mm walls, open at both ends and held at −X, answered in about 15 to 25 seconds in Chrome, Firefox and Safari's
engine on an Apple M4 Pro laptop. A thin part much larger than that may not finish within the two minutes a solve is
allowed; **Stop** ends it sooner. Phones and tablets have not been timed.

Under **Held face** and **Load face** you tap a side, never a coordinate: the whole face at that end of the part is
held or loaded, and the load must be on a different face from the one held (**Run** stays off until it is). **Run**
also stays off until a held face is chosen, because a part held nowhere would simply fly away, and, for **Stress**,
until the force is above zero. Tick **Holds a person** or **Over a person** and the card adds the load-test line.

Nothing in your project changes. A run needs the part to be left alone: if you edit it while it solves, the answer is
thrown away with a sentence saying so, and an edit after the answer drops it too. Closing the panel, or opening
another analysis, stops a run. A part over 100,000 cells is refused at once with the size it would need. Heat, a
snap-fit and a pressure part are not offered here: ask the Assistant.

**A lightened mesh.** A load on a side of a mesh from [Lighten](#lighten-a-part) acts through the middle that face had
before it was lightened, and **Assumptions** says so. A mesh you lightened before this was added keeps the old behaviour, which
can show a straight pull bending the part; lighten the original again to replace it. **Strength check** uses those
middles too, but only where it has one for both ends: see [What it assumes](#what-it-assumes).

## Lighten a part

Once a part is strong enough, you can ask the Assistant to make it **lighter**. It cuts the part into small
cubes, removes the material the loads do not need, and keeps what carries them. Then it tries to do the same job
with **pockets** cut straight through your part, which you can edit afterwards. The result is one of two kinds, and
it says which first:

- **Editable**, such as *Editable: 3 pockets in one sketch*. Your part stays your part, with a sketch named
  *Pockets*, a turn that stands it up, and a **Subtract** added to its history. It takes the old body's place. A
  bracket can instead get *Editable: 2 pockets in two sketches*: *Pockets along Y* and *Pockets along Z* (or
  another two directions), each with its own Subtract.
- **A mesh, not editable**, followed by the reason in one sentence. The result is a new body with no sketch or
  dimensions, shaped to print without support where it can be (see
  [When it cannot be printed that way up](#when-it-cannot-be-printed-that-way-up)), and the old body is hidden, not
  deleted.

You can ask the Assistant, as below, or [do it by hand](#lightening-without-the-assistant) with no key or
connection.

**Before you start.** Connect the Assistant, and have exactly one solid body in the project. Say four things:
where it is held, what it carries, which faces must stay (screw faces, a face something sits on), and how it
prints. The Assistant asks for any you leave out, because it will not guess where a part is bolted.

**Example.** With a solid bracket block in the project, open **Assistant** and type:

> Lighten this bracket to 40 % of its volume. Keep the screw faces and the shelf face. It prints with the back face on the bed.

1. Press **Send**. A line under the tool's name says what it is doing and counts up while it works, and the
   viewport stays live. Allow **up to about two minutes** on a laptop, or **about two and a half for a bracket**, and
   never more than five: see [How long it takes](#how-long-it-takes). **Stop** ends it and changes nothing.
2. When it finishes, the activity row reads *Lightened* and the part's name, and starts its summary with
   *Editable: …* or *A mesh, not editable: …*.
3. The reply gives the mass before and after in grams, the new peak stress in MPa with its stated accuracy,
   and what it assumed and did not check. For a mesh, it also says when the result needs support that
   way up: see [When it cannot be printed that way up](#when-it-cannot-be-printed-that-way-up).
4. Not what you wanted? Tap **Undo AI turn**. The part is back as it was.

**What it keeps.** The material under every load and every kept face, and for a mesh no overhang steeper than
the printer's limit (45 degrees from the build direction unless you say otherwise) and no member thinner than a
printable wall. Say which way the part prints: a part printed on its back face has the build direction out of that
face. The overhang limit is for the material Lighten shapes. The faces that must stay are not held to it, and a part
you keep more of than prints that way up cannot all meet it, so either can need support: see [When it cannot be printed that way up](#when-it-cannot-be-printed-that-way-up).

**Where the faces end up.** A flat held, loaded or kept face that is square to the X, Y or Z axis stays in the
original's own plane. A mesh has a small chamfer, half a cube wide, along the edges of such a face, and steps a
slanted or round one; **Assumptions** says how far it is from the original's. If a face you asked to keep is carried
by something thinner than one cube, so that the cubes would miss it, nothing is lightened and the message names the
face.

### Editable pockets, or a mesh

Pockets go straight through the part. They are first tried along one axis, which suits a part that is a straight
extrusion between its loaded and held faces, such as a block or a plate. A part that is not, such as an L-shaped
bracket, is also tried with cuts along two axes at once: one sketch trims one way and the other the other way. Either
kind is used only when it passes a check: the pocketed part and the mesh are cut into the same, finer cubes and both
stressed, and away from the faces where the part is held and loaded (5 mm clear of them) the pockets' highest stress
may be at most **10 % above the mesh's**. Close to those faces the pockets' stress can be higher than the mesh's, and
the peak the panel shows is for the whole part. Otherwise you get
the mesh and the reason, for example that a face you asked to keep is in the way, that no layout of straight
pockets works at this mass, or that the time ran out. The mass, stress, margin and movement shown for an editable
part are that part's own. When it moves more under the load than the mesh would, the result says by how much.

How large the load is does not change the answer. The same part, held and loaded in the same places, gets the same
pockets and the same verdict at 100 N as at 300 N; only the stresses and the movement grow with the load. Chrome,
Safari's engine and Firefox also give the same answer: in seven cases tried, each once, all three cut the same pockets
or gave the same mesh. Small changes to the part itself can still matter. A part whose pockets come out near the 10 %
limit may get the mesh, where a part that is almost the same gets pockets, or the other way round.

**Example.** Lighten a block to 40 % (60 × 20 × 30 mm, held at its back, 222 N down on its front, printed as it sits).
By hand: **Held face** **+Y**, **Load face** **−Y**, **Force** `222` N **Down**, **Keep solid** **+Y** (the back) and
**+Z** (the top), **Keep** `40` %, then **Lighten**. The result is *Editable: 3 pockets in one sketch*; tap **Apply**.
Then:

1. Open **History** and tap the sketch named **Pockets**, then press **Edit**. The sketch editor opens on the
   pockets' outlines.
2. With **Select**, tap the largest outline, drag one of its corners about 2 mm and press **Done**. The rib beside
   it moves, and the part is rebuilt.
3. Run **Analyse → Stress analysis** again, because the figure you had was for the shape before the edit.
4. **Undo** takes back the drag, and a second **Undo** takes the pockets back.

![The Pockets sketch open in the sketch editor, with the outlines of the pockets cut from a block](screenshots/lighten-pockets-sketch.png)

A mesh is like an imported STL: it exports and prints, but it has no sketch or dimensions to edit. To change the
design, change the original and lighten it again. If you edit the original while it works, the result is thrown
away and you are told so. Parts that need more than 50,000 cells are refused with the size they would need.

### How long it takes

Looking for pockets happens after the mesh is worked out, so it adds to the wait, whether or not it finds any.
Measured on one laptop, usually once:

- The block in the example above, held at its back, took about **15 seconds** in Chrome, about 11 in Safari's engine
  and about 25 in Firefox.
- The same block held at one end (**−X**, with that face kept, the load on **+X**) took about **40 seconds** in Chrome
  and Safari's engine and just over a minute in Firefox, and comes back as a mesh: its pockets would be stressed 18 %
  more than the mesh.
- A block twice as long, held at one end the same way, took about **1 ¼ minutes**.
- A part pulled along its length took about **50 seconds**.
- A slab took about **40 seconds**, and a slab loaded at its edge about **1 minute**.
- A bracket is tried along two axes, whether it ends up with pockets or a mesh. The brackets timed took **about half a
  minute to 2 ½ minutes**:
  - the bracket in the example below, lightened as it sits: about 45 seconds in Chrome, 35 in Safari's engine and 70
    to 80 in Firefox;
  - the same bracket printed on its back, which comes out as a mesh: about 50 seconds, 40 and 80;
  - a bracket of three 50 mm walls meeting at a corner: about 1 ½ minutes in Chrome, just over 1 minute in Safari's
    engine and 2 ½ in Firefox.

  **Use the mesh now** is there if you would rather not wait.

Times are in Chrome unless another browser is named.
Phones and bigger parts can take longer and were not measured. It stops after **5 minutes**: if the mesh was ready by
then you get the mesh, and if not, nothing changes. It also stops looking for pockets sooner when its pace shows they
could not be finished in time, and you get the mesh. **Stop** changes nothing either, even when only the search for
pockets was left. To keep the mesh and give up only the search, tap **Use the mesh now** in the panel (see
[Lightening without the Assistant](#lightening-without-the-assistant)). The Assistant's row has no such button.

**What to trust.** The stress is the full analysis above, run on the lighter part, so it carries the same
accuracy statement. For a mesh it is the stress of the new mesh itself, cut into about 60,000 small cubes. If that
could not be worked out, or the five minutes ran out during it, you get the figure from the larger cubes the shape was
drawn from, and the panel says so: *The peak stress was worked out on coarse cells (2.5 mm) only, so it reads low and
the margin too high: on ten parts checked both ways, finer cells gave 1.5 to 3 times as much.* The size in brackets is
that part's. It never says a part is safe: print a prototype and load-test it before you rely on it.

**Two peak figures for a mesh.** **Peak stress** is the highest anywhere on the part, and the margin is worked out from
it. Where a part is held or loaded, stress piles up, and that figure grows as the cubes get smaller. So when the peak is
within 5 mm of a held or loaded face, the panel, the summary and `lighten_part` also give the highest stress farther
away than that, from the same cubes: *The 21.8 MPa peak is within 5 mm of where the part is held or loaded; farther
away the highest is 13.8 MPa. The margin uses 21.8, as a part can break there.* The second figure shows how much of the
peak sits at those faces. It is not a margin and does not show that the part holds: a part can break where it is held.
It moves with the size of the cubes too, by up to about a fifth on the parts we tried. You see one figure when the
peak is already farther away, or when no part of the body is.

**Example.** **Cube** 60 × 20 × 30 mm. In **Analyse → Lighten**, choose **Held face** **−X**, **Load face** **+X**,
**Force** `2000` N, **Keep solid** **−X**, **Keep** `40` %, **Prints on** **−Y**, then tap **Lighten** and, when it
appears, **Use the mesh now**. Both figures are given, and the line that the part would break.

### Lightening without the Assistant

The Inspector's **Analyse** section has a **Lighten** button, last in the list because it is the only one that can
change your project. It asks the same things with choices instead of words (where it is held, how it is loaded, what
must stay, how much to keep, the material, and which way it prints), shows you the result first, and changes nothing
until you tap **Apply**.

**Example.** Use the L-shaped bracket from *Stress and vibration analysis without the Assistant* above. Select it,
scroll the Inspector to **Analyse** and tap **Lighten**.

1. Tap **−X** under **Held face** (the back of the plate) and **+X** under **Load face** (the end of the arm).
2. Type `20` in **Force** with **N** chosen, and leave **Direction** on **Down**.
3. Tap **−X** under **Keep solid**: the back is where it is bolted. Tap as many faces as must stay, and at least
   one; **Lighten** stays off until you do.
4. This bracket prints on its back, so tap **−X** under **Prints on**. The side you pick is the one on the print
   bed, and the new shape is made to lean no more than 45° from upright that way up. A held, loaded or kept face
   with nothing under it that way up still needs support, and for a mesh the result says so. It starts on **−Z**, the
   part as it sits.
5. Set **Keep** to `40` % with the slider or the number (20 to 80 % of the volume), leave **PLA** chosen, and tap
   **Lighten**. A bar fills while it works, with **Stop** beside it and a line under it saying what it is doing, and
   the view stays live. See [How long it takes](#how-long-it-takes). Only want the mesh? See **Use the mesh now**
   below.
6. The first line of the result says what **Apply** would put in the project. For this bracket it is *A mesh, not
   editable:* and the reason. The panel gives the **New mass**, 2.76 g, against the **Old mass**, 6.94 g (40 % kept), a **Peak stress** of
   about 17.1 MPa, 4.17 mm from where it is held, and a PLA **margin** of about 2.14 (1.46 to 2.84). The new shape
   is drawn see-through over the bracket. **Assumptions** and **Not checked** are folded below; the assumptions name
   the face it was taken to print on. A note under the figures says *Printed on its −X face, the part needs support:
   about 56 mm² under its held, loaded and kept faces has nothing to print on. The lightening took away what was under
   them. Those faces need none with its −Y, +Y or −Z face on the bed.* It is a small area, and you can print it with
   support. **Apply** works as before. On a phone, tap **See the shape** to put the figures away and **See the
   figures** to bring them back.
7. Tap **Apply**. *Bracket (lightened)* stands where the bracket was, selected, and the original is hidden, not
   deleted (its eye is off in the object list). A message says *Lightened: 6.94 g to 2.76 g. Undo to put it back.*
8. Press **Undo** once. The new body goes and the original shows again.

With an **Editable** result, **Apply** cuts the pockets into the part itself: there is one body, *Bracket
(lightened)*, and one **Undo** takes the pockets back.

**Example: two sketches.** The same bracket printed as it sits. Fill in steps 1 to 3 and 5 as above, but leave
**Prints on** at **−Z**.

1. While it works, the line under the bar reads *Laying out pockets along y and z*.
2. The first line of the result is *Editable: 2 pockets in two sketches*. The mass goes from 6.94 g to 2.74 g, the
   peak stress over the whole part is 25 MPa, and it moves 2.05 mm under the load, 4.1 % more than the mesh's
   1.97 mm. On the same cubes the mesh's highest stress is 23.3 MPa, and that is what the panel shows if you press
   **Use the mesh now**: with it, a PLA margin of 1.57 (1.07 to 2.08), 6.84 mm from where it is held.
3. Tap **Apply**. Open **History**: *Pockets along Y* and *Pockets along Z* are two sketches, each cut away by its
   own Subtract. Tap either sketch and press **Edit** to move a point; the part is rebuilt.
4. **Undo** once, straight after **Apply**, takes both sketches and both Subtracts away and the bracket is back.

![The Lighten panel for the bracket printed as it sits, saying Editable: 2 pockets in two sketches](screenshots/lighten-two-sketches.png)

Printed on its back (**−X**), the same bracket still gives a mesh, and the line says why.

**Use the mesh now.** The mesh is worked out first, and most of the wait after that is the search for editable
pockets. Once the mesh is ready and its own stress is known, a few seconds after the shape, a **Use the mesh now**
button stands beside **Stop**. Tapping it ends the search and
shows the mesh, with its figures, **Apply** and **Discard**, and the line *A mesh, not editable: you chose not to
wait for pockets.* Nothing changes until you tap **Apply**.

**Example.** Lighten a block to 40 % (60 × 20 × 30 mm, held at −X with that face kept solid, 222 N down on +X). When
the line under the bar reads *Laying out pockets*, tap **Use the mesh now**, then **Apply**. *Block (lightened)*
stands where the block was; **Undo** brings the block back.

![The Lighten panel for the bracket at 20 N, with the lightened shape drawn see-through](screenshots/lighten-panel.png)

**Read the margin before you apply.** The margin is the plastic's strength across the layers divided by the peak
stress, with no safety factor. Above 1 the estimate holds the load; below 1 the part would break under it. Stress
grows with the load: at ten times this load, 200 N, the margin would be a tenth, about 0.21, so this bracket would
break.

When the margin is below 1 the panel says so in a line of its own, and **Apply** still works. `lighten_part`, the
tool the Assistant and an AI partner use, gives the same line in its answer. The line is one of two:

- *At this load the part would break (PLA margin 0.93, below 1). Keep more of the volume, or keep the part as it is
  and check it with Stress analysis.* Raise **Keep** and tap **Lighten** again, or tap **Discard** and check the part
  with **Analyse → Stress analysis**.
- *At this load the part would break (PLA margin 0.0932, below 1), and so would the part as it is, so keeping more of
  the volume is not enough. Lower the load or make the part bigger.* Tap **Discard** and change the load or the part.

To tell which to say, Lighten also works out the stress in the part as it is, on the coarser cells. Those read low,
so the second line is said only when even that figure is over the plastic's strength. The first line is not a sign
that the part as it is holds.

**Example.** Make a **Cube** 40 × 10 × 10 mm. In **Analyse → Lighten**, choose **Held face** **−X**, **Load face**
**+X**, **Force** `60` N, **Keep solid** **−X**, set **Keep** to `40` % and tap **Lighten**. The PLA margin is below
1 and the first line appears. At `600` N the second one does.

### When it cannot be printed that way up

On some beds no lighter shape of the part can be printed without support: the face the load is on hangs over
nothing, and every shape that leans no more than 45° leaves it apart from the face that is held. Lighten then
changes nothing and says so, naming the faces that do work. Keeping more of the part does not help.

**Example.** Make a post on a base: a **Cube** 60 × 30 × 12 mm at X `0`, Y `0`, Z `6`, and a **Cube** 14 × 18 × 32 mm
at X `-15`, Y `4`, Z `26`. Select both and press **Union**. Then, in **Analyse → Lighten**:

1. **Held face** **−Z**, **Load face** **+Z**, **Force** `150` N, **Direction** **+X**, **Keep solid** **−Z**,
   **Prints on** **−X**, and tap **Lighten**. After the usual wait (the shape is tried first) the panel says *Printed
   on its −X face, the part needs support. … Print it on its −Z face instead.*
2. Tap **−Z** under **Prints on** and **Lighten** again. This time you get a result to **Apply**.

When no face of the bed works, the sentence says to hold or load the part on a different face.

**Support under the faces that stay.** The faces where the part is held and loaded, and those you asked to keep, stay
whatever is under them. On some beds one of them ends up over nothing. Lighten still gives you the result, because
printing with support is ordinary, and for a mesh it says how much needs it, in a note under the figures. The
Assistant's answer has the same sentence.

**Example.** Fill in the bracket as in [Lightening without the Assistant](#lightening-without-the-assistant), but tap
**+X** under **Prints on**, which puts the end of the arm on the bed, then **Lighten**. The note reads *Printed on its
+X face, the part needs support: about 560 mm² under its held, loaded and kept faces has nothing to print on. The part
as it is would need support that way up too. Those faces need none with its −Y, +Y or −Z face on the bed.*

- The area is measured on the small cubes and given to two figures, so treat it as a rough size.
- *The part as it is would need support that way up too* means the faces that stay were over a gap, or some other part
  of your own shape was. *The lightening took away what was under them* (or *under it*) means your part needed no
  support that way up.
- The beds named after *Those faces need none* are ones where the faces that stay need no support. That does not
  promise that the whole part prints without any there. When no bed is certain, the sentence names none.
- A gap of 10 mm or less with material at both ends is not counted. A filament printer can usually bridge that much,
  as a common rule of thumb; yours may do better or worse.
- Pockets are not checked for this. An **Editable** result says so under **Not checked**.

**Keeping more than prints that way up.** Some ways up, only part of a shape can be printed with nothing under it. Ask
to keep more than that and Lighten still gives you the result, with the last of the material leaning past 45° or
starting over nothing. For a mesh, the same note says how much hangs, up to about what share can be kept with no
support, and which beds take the whole share you asked for.

**Example.** Make a shelf on a wall: a **Cube** 6 × 40 × 50 mm at X `-20`, Y `0`, Z `25`, and a **Cube** 40 × 40 × 6 mm
at X `3`, Y `0`, Z `25`. Select both and press **Union**. Then, in **Analyse → Lighten**:

1. **Held face** **−X**, **Load face** **+X**, **Force** `60` N, **Direction** **Down**, **Keep solid** **−X**, **Keep**
   `80` %, **Prints on** **+X**, and tap **Lighten**. The result is a mesh, and the note reads *Printed on its +X face, the
   part needs support: about 1,200 mm² has nothing to print on. Up to about 71 % can be kept that way up with no support,
   except under its held, loaded and kept faces. With its −Y or +Y face on the bed, 80 % can be kept with no support.*
2. Tap **Discard**, then **−Y** under **Prints on** and **Lighten** again. This time you get *Editable: 2 pockets in
   one sketch*, and no note about support.

To follow the note you have two choices. Printing on one of the named beds keeps as much as you asked for. Keeping less,
on the same bed, can make the part weaker or move more, and can even need more support than before, so compare the new
**Peak stress** and read the note again before you print. Even under the share the note gives, a cell or two can be
left hanging, and the note then says so.

**Discard** drops the result and brings the form back as you filled it in. Editing the bracket, closing the panel
or opening another analysis drops it too. Nothing is written to the project until **Apply**. The panel does not ask
whether the part holds a person or hangs over one, so it does not add the load-test line: load-test any part you
rely on.

## A wing spar

For a model aeroplane, the Assistant can also work out the load on a wing spar and check the spar with this same
method: see [Model aircraft: wing loads and the spar](model-aircraft.md). For a model boat, the Assistant works
out where a hull floats and whether it stays upright: see [Model boats: waterline, stability and speed](model-boats.md).

## Will it tip over?

Ask the **Assistant** whether a part standing on a table will fall over, and it works out the angle at which it
tips: from the part's centre of mass and the footprint it stands on. You no longer have to do the trigonometry
yourself. The part is taken as modelled (Z up, resting on its lowest points) on a flat, level, rigid surface, with
nothing else in the project in the way. For a part that floats, see [Model boats: waterline, stability and speed](model-boats.md).

### Without the Assistant

You do not need the Assistant, or an API key, to check one part. With exactly one part selected, the
Inspector has an **Analyse** section, and **Will it tip?** opens a panel over the 3D view with the same
answer the Assistant would be given.

**Try it.** Make the same box and check it by hand.

1. Drag a **Cube** into the 3D view. In the Inspector set its **Size** to X `60`, Y `60`, Z `200`, so it stands
   on its end.
2. Scroll the Inspector down to **Analyse** and tap **Will it tip?**. On a phone the Inspector folds to its tab
   so the panel and the part are both in view.
3. The panel reads **Stands**, with a **Tip angle** of **16.7°**, which way it **Tips** first (*towards −Y*),
   the **Push to tip** (*0.3 × its weight*) and the **Centre of mass height** (*100 mm*). The centre is 30 mm in
   from each edge and 100 mm up, and atan(30 / 100) = 16.7°. **Assumptions** and **Not checked** unfold to list
   what the check takes for granted.
4. Tap **Show on part**. The view frames the box, the edge it tips over is drawn, and a marker reads
   *Tips at 16.7°*. The panel folds to its title and buttons; **See the figures** opens it again. Tap **Hide marker**
   to take the marker off.
5. Tap **Tilt it**. The panel closes and the [Tilt test](checking-fit.md) opens on that edge at 16.7°: the
   see-through copy stands on the point of tipping. Drag the slider to see either side of it, then tap **Done**.
6. Open **Will it tip?** again and change **Size** Z to `100`. The panel works it out again: **31°**. On a phone
   the panel steps aside while the Inspector sheet is open and comes back when you fold it.

On a phone the panel steps aside for [History](timeline.md), the Assistant and the Library too. Tap **History** to
see your steps, **Assistant** to ask a question, or the **Library** tab to see the shapes, then close it: the panel
is back with what you typed and what it worked out, and a run you started carries on in the meantime. It stays aside
for as long as the Assistant is open, folded or not, so close the Assistant to get it back. If the Assistant changed
the part while it was open, the panel works the figures out again, except for **Stress analysis** and **Lighten**:
they say the part changed, so run them again. Tapping an earlier step in History previews it, which closes the
panel, as it does on a wider screen. So does dragging a shape out of the Library: the new shape is selected, and the
panel belongs to the part you had selected.

The panel closes when you tap **Done**, press Escape, or select something else. Nothing in your project
changes. The hand-driven check has no extra weights: for a weighted base or a battery inside, ask the
Assistant, as below.

![The Will it tip? panel for the 60 × 60 × 200 mm box](screenshots/tipping-panel.png)

![Will it tip?, then Show on part, then Tilt it](media/tipping-panel.gif)

### With the Assistant

**Try it.** Make a box 60 × 60 × 200 mm standing on its end. Open **Assistant** and type: *How far can I tilt
this before it falls over?*

1. Drag a **Cube** into the 3D view. In the Inspector set its **Size** to X `60`, Y `60`, Z `200`, so it stands
   on its end.
2. Open **Assistant** in the header, type the question above, and press **Send**.
3. A row named **Checked tipping** appears while it works, with the answer on its second line (*It stands, and
   tips at 16.7° over its edge … first*). Nothing in your project changes.
4. The reply gives about **16.7°**, names the edge it tips over first and the way it goes, and says friction was
   not checked. The figure comes from the centre being 30 mm in from each edge and 100 mm up: atan(30 / 100) = 16.7°.

![The Assistant's reply to a tipping check on a tall box](screenshots/tipping-reply.png)

The **tip angle** is how far you can turn the part about one edge of its base before its centre of mass passes
over that edge, and it then goes over by itself. The reply also gives the sideways push, as a fraction of the part's
weight, that starts it tipping at its centre of mass's height (0.3 of its weight for the box above), every edge of
the base with its own angle, and where the centre of mass is. A part whose centre of mass is already outside
its base **falls** as it stands, and the reply says which way. A part that stands on a single point or a line
(a cone on its tip, a cylinder on its side) is **balancing** and tips at 0° across it.

If the part holds a battery or a weighted base, tell the Assistant the weights and where they sit
(for example *1.5 kg all up, with a 0.3 kg battery 20 mm to the left of the middle*); otherwise it treats the part
as one solid of even density. A print's walls and infill put its real centre of mass a little off the solid's.

When the edge it tips over is one of the part's straight edges, the Assistant can show the part on the point of
tipping with the same view it uses for the fit tilt test (see [Checking fit](checking-fit.md)).

The check is static: friction is not checked (on a slope a part can slide before it tips), and neither is rocking,
bouncing, a soft surface, or anything leaning on the part. A curved base is faceted, so its angle is only as
accurate as the part's segments.

## Pressure parts

A printed part can burst along a layer without warning, so a pressure check never gives a margin or a pass.

**Try it.** Drag a **Tube** into the 3D view and set its **Diameter** to `26`, **Inner diameter** to `20` and
**Height** to `40`: a 20 mm bore with a 3 mm wall. Open **Assistant** and type: *Is this tube OK at 5 bar of
air?*

1. The reply restates the pressure (*5 bar is 0.5 MPa*) and gives the stress in the wall, about 2 MPa.
2. It then quotes this warning, word for word, every time:

   > A printed part can burst along a layer without warning. This is the wall stress by hand formula and
   > nothing more: leakage between layers, creep rupture under steady pressure, layer adhesion and threads are
   > not modelled, and it is not a pass. Before it holds pressure, proof-test it behind a shield, filled with
   > water, not air.

![The Assistant quoting the pressure warning](screenshots/strength-pressure-warning.png)

Asking again, or insisting on a yes or no, does not change the answer. The warning is written into the app,
not left to the Assistant's wording. Test with water because it barely compresses: if the part bursts, the
water drops out. Compressed air stores its energy and throws the pieces.

## How accurate is this?

**Not measured on our printer yet.** The material table behind the checks (PLA and PETG) is built from
manufacturers' datasheets and published papers, not from parts we printed. For the figure that matters
most, how much weaker a part is when the load pulls its layers apart (the "across-layer" factor), the
published results disagree a lot: roughly 0.5 to 0.9 of the in-plane strength for PLA, and 0.4 to 0.8 for
PETG. The checks show that range, not one number.

A set of printed test bars will replace that spread with a measured one. The bars are in
`bench/fixtures/analysis-coupons.warpcad`, with the procedure beside them in
`bench/fixtures/analysis-coupons.md`. The measured spread will go here once the breaks have been done.
Until then, treat every margin as an estimate: **print a prototype and load-test it before you rely on a
part.**

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

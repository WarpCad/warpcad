# Variables: change one number, and everything that uses it follows

A **variable** is a named value that belongs to the whole project, not to one shape. Wire a
field to a variable and that field stops being its own number: it *is* the variable. Change
the variable once and every field bound to it changes with it, with the model rebuilt in a
single step you can Undo.

This is the "`const piVersion = 4` at the top of the file" habit, reachable by hand. You
never need to open the part itself.

## The Variables section

![The Variables section of the Inspector: one variable, piModel, set to Pi 4, used by 2 parameters, with a + button to add another.](./screenshots/variables-panel.png)

It sits in the Inspector column, under the object list, and it works with **nothing
selected**: variables belong to the project, so you do not pick a shape first. On a phone
it is the **Variables** tab at the top of the same bottom sheet the Inspector uses (the
sheet has two tabs, **Inspector** and **Variables**), so there is no new panel to find.

| Control | What it does |
|---|---|
| **+** | Adds a variable by hand: a name, a kind (**Number**, **Yes / no**, **Choice** or **Formula**), a starting value, and for a choice the options as a comma-separated list such as `4, 5`. A **Formula** is calculated instead; see [Formulas](#formulas). |
| The value | Edits the variable in place: a number box, a checkbox, or a dropdown, to match its kind. A number is **millimetres** (or **degrees** for an angle) — the same units the Inspector's own fields use. |
| **used by N** | How many fields and conditions currently read it, including the ones that read it through a formula. *read by 1 formula* is added when a formula uses it. |
| **⋯** | **Rename** (every field bound to it follows, in one step), **Edit label and description…** and **Delete**. |

Names are letters, digits and underscores, starting with a letter or underscore, up to 40
characters, and case matters: `wall` and `Wall` are different variables. If you type
something that is not allowed, the panel says why and nothing changes.

## Label and description

A variable has a **name** (`wall`, the identifier that fields and formulas use), an optional
short **label** (up to 40 characters, such as *Wall thickness*), and an optional **description**
(up to 500 characters) for the reasoning behind the value. The row shows the label as its title,
the name under it in small type, then the description, cut to two lines with **More** / **Less**
when it is longer.

![The wall row with the inline editor open: a Label box holding Wall thickness, a Description box holding the nozzle-pass note, and Save and Cancel buttons.](./screenshots/variable-describe.png)

1. Open **Variables** (on a phone, the **Variables** tab of the sheet) and find the **wall** row.
2. Tap **⋯ → Edit label and description…**.
3. Type `Wall thickness` as the **Label** and `4 × 0.4 mm nozzle passes = 1.6 mm` as the
   **Description**, then tap **Save** (Enter in the Label box saves too, Escape cancels).
4. The row now reads **Wall thickness**, with `wall` under it and the description below that.
   Press Undo (⌘Z / Ctrl+Z) and both go back, as one step named *Describe wall*.

A label over 40 characters is refused under the box, with a pointer to Description. The **+**
form has an optional **Description** too, behind an **Add a description** link. An AI agent sets
the same two fields with `define_variable`, `define_formula` and `describe_variable`. A shared
gist's README lists each description in a **Notes** column.

## Binding a field to a variable

![A bound Model field: a chip reading piModel with its current value Pi 4 beside it, where the dropdown used to be.](./screenshots/variable-bound-chip.png)

Select a shape. Next to every field that can be bound (a number, a choice, or a yes/no)
there is a small **link** button. On a Size or other three-part field each button also carries its
axis letter (**X**, **Y**, **Z**), and an axis that is already bound leaves its spot empty, so the
other buttons stay under their own boxes. Tap it and a list opens:

![The bind list for the Model field: "New variable from this value…", then every variable of a matching kind.](./screenshots/variable-bind-popover.png)

- **New variable from this value…** — the shortest path from "I want this to be
  switchable" to done. It creates a variable that starts at the field's *current* value (and,
  for a choice, with the same options), binds the field to it, and does both as one Undo
  step. Nothing on screen changes.
- A variable you already have — binds the field to it. Only variables of a kind the field
  takes are listed. If the variable's value is not allowed there (outside the field's range, or
  not one of its options) the list shows the reason instead of binding.

Once bound, the field shows a **chip** with the variable's name, and its value read-only
beside it, in place of the editor. You cannot type into it, by design. Tap the chip:

- **Edit variable** — jumps to that variable's row in the Variables section, and lights it: the
  row gets an accent border and an *Editing width* line (with your variable's name) at its top for
  about a second and a half, then both fade. On a phone the Variables view comes up in the sheet
  and the row is scrolled into it, so you can see which one you landed on.
- **Unbind** — puts the field back to the number it has right now. Nothing jumps.

For example: place a **Cube**, tap the link button beside its **Width**, choose **New variable**,
name it `width` and create it. The field is now a chip reading `width`. Tap the chip, then **Edit
variable**. The sheet switches to **Variables**, the `width` row gets the accent border and
*Editing width*, and you can type a new value straight into it.

A field that cannot be bound has no link button at all, rather than a dimmed one. When the
whole step cannot take a variable (a Union, say), each field's label says why when you
hover or long-press it.

### What cannot be bound

- **Position and rotation in the Transform section.** Moving or turning a shape with the
  gizmo adds a step that is not a parameter, so the Transform rows never show a link button.
- **The rotation a shape carries.** The Inspector's Rotation is worked out from the Rotate
  steps, so it is never bound itself. A Rotate step's own *angles* can follow a variable: see
  [Turning a shape by a variable](#turning-a-shape-by-a-variable).
- **The centre of a turn made with the gizmo or the Inspector.** That turn is about the shape's
  own centre, wherever the steps before it put the shape, so there is no fixed point to bind.
- Text, a combination (Union, Subtract, Intersect, a group), and a ready-made part whose
  options are not described yet.

## Turning a shape by a variable

A Rotate step's angles can be bound, so one choice can turn a part one way or another. The
Inspector has no link button for a Rotate step, so ask an assistant to do it: it uses
`bind_param` on the step's `angles.0`, `angles.1` or `angles.2` (X, Y or Z). See
[the AI partner](ai-partner.md) or [Connect Claude Code](mcp.md).

For example, a camera mount whose ribbon cable has to leave on the same side for two cameras:

1. Place a **Cube** and set its Size to 40 × 10 × 10. Select it and type `90` into
   **Rotation Z** in the Transform section. The bar now runs along Y.
2. Ask the assistant: *"Add a choice called camera, Camera Module or HQ Camera. Turn the bar
   90° for the Camera Module and 180° for the HQ Camera."* It makes the choice, a formula
   `turn` reading `if(camera == "hq", 180, 90)`, and binds the Rotate step's Z angle to `turn`.
3. In the **Variables** section, set **camera** to **HQ Camera**. The bar turns to run along X
   again, and **Rotation Z** in the Inspector reads `180`.
4. Set it back to **Camera Module**. The bar runs along Y and Rotation Z reads `90`.

Any turn or move you make afterwards builds on whatever angle the variable gives, so the
Inspector's Rotation always matches what is on screen.

### A turned shape stays where its earlier steps put it

A turn made with the gizmo, the Inspector's Rotation fields or an assistant is about the
shape's **own centre at that point in the model**, not about the spot where the shape was
when you turned it. So when a variable, or an edit in [History](timeline.md), moves the shape
*before* the turn, it still turns on the spot instead of swinging round the old one. For
example:

1. Place a **Cube**. In the Inspector type `20` into **Position X**, then `90` into
   **Rotation Z**.
2. Open **History**, tap the **Move** row and press **Edit**. The first box is how far that
   move went along X: add `30` to it and press **Apply**.
3. Select the cube: **Position X** has gone from `20` to `50`, **Position Y** has not changed,
   and **Rotation Z** still reads `90`.

A Rotate step written before this change, or one an assistant gave an explicit centre, keeps
turning about that fixed point, exactly as it always did.

## Using a variable in a condition

A shape can be made to exist only while a variable has certain values. Select it, find the
**Condition** row, and press **Only when a variable…**. Pick the variable, tick the values
to keep it for, and Save. The shape then appears in the 3D view only while the variable is
one of those values; otherwise it is listed greyed in the object list, and you edit or
remove the condition from there. **Edit** on an existing condition has a **Based on** choice
for switching it between a variable and the part parameter it read.

An AI agent can set the same condition with `set_condition` (see
[the MCP tools](./mcp.md#example-a-port-cut-for-each-pi)). For a cut that only some options
have, put the condition on the **Subtract** step and leave the cutting shape alone. A cutting shape that
already has the same condition is fine too: while it is switched off, the cut leaves its base
whole.

## Keeping a value in range: Min and Max

Every number variable has two small boxes under its value, **Min** and **Max**. Leave one
blank and that side is unbounded. They are the same limits an AI agent can set when it
defines a variable, so a range you set here is one the agent sees too.

![A variable row for width with Min 5. Value 2 was typed; the message under it reads "Must be 5 or more" and the value is unchanged.](./screenshots/variable-range-refused.png)

A value outside the range is **refused under its own box, before anything changes**: the
message says what is allowed, the box goes back to the number it had, and nothing is added
to Undo. Setting a **Min** above the **Max**, or a limit that the current value already
breaks, is refused the same way. Setting or clearing a limit is one Undo step.

Example, with a variable `width` bound to a cube's X size (the cube is 30 mm wide):

1. Open **Variables** (on a phone, the **Variables** tab of the sheet) and find the **width** row.
2. In **Min**, type `5` and press Enter. The box keeps `5`; the cube does not move.
3. In **Value**, type `2` and press Enter. The row says *Must be 5 or more*, the value goes back to
   30, and the cube stays as it was.
4. Type `6` in **Value**. It commits and the cube becomes 6 mm wide. Undo puts it back to 30.

## Changing a value

Change a variable in its row. The model rebuilds, **every bound field in the Inspector
updates** with it, and a line below the list says how far it reached:

> piModel 4 → 5 — 2 parameters on 2 parts changed

That line is there so you always know what moved. It is replaced by the next change.

If the new value would break something that depends on it (a part snapped to a connector
the new Pi does not have), nothing is changed yet. The same **repair dialog** used for
changing a Pi's model opens and lists each affected item with its fix; **Apply** commits
the value and the fixes together as one step.

Undo reverses a value change, a bind, a rename and a delete, each in **one** step.

## Deleting a variable that is in use

There is no plain destructive delete. **Delete** on a variable something still reads opens a
list of every consumer with two buttons: **Delete and keep current values** (each field turns
back into the number it has now) and **Cancel**. A condition that reads the variable has no
number to keep: change or remove that condition first.

A field whose variable no longer exists is never silently replaced with a guess: its chip
turns into an error naming the missing variable, and the History row for that step is
flagged broken with the same reason. Undo brings the variable back.

## Worked example: switch a design between Pi models

1. From the Library's **Raspberry Pi** section, drag a **Raspberry Pi** onto the grid.
2. Select it. In the Inspector, next to **Model**, tap the link button and choose **New
   variable from this value…**. Name it `piModel` and tap **Create and bind**. The Model
   field is now a `piModel` chip reading **Pi 4**.
3. Drag a **Cube** in next to it, as an enclosure. In its **Condition** row press **Only
   when a variable…**, keep **Based on** on `piModel`, tick **Pi 4** and **Save**. The cube
   exists only on a Pi 4 (say, because it carries a cut-out a Pi 5 does not need).
4. Deselect everything and open **Variables** (the **Variables** tab on a phone). Change
   `piModel` from **Pi 4** to **Pi 5**. The board swaps, the cube disappears, and the line
   *piModel 4 → 5 — 2 parameters on 2 parts changed* appears.
5. Press **Undo** once. Everything returns to the Pi 4.

![The example as a recording: bind Model, condition the cube, switch piModel from 4 to 5, then Undo.](./media/pi-model-switch.gif)

## Formulas

A **formula** is a variable that is calculated. Its value comes from other variables and from
the measured size and position of your shapes and their parts, so it stays right when those
change. It is the same idea as writing `cameraCase.parts.caseShell.size().z / 2` in a JSCAD
file, except you never write the number down yourself.

You bind a field to a formula exactly as you bind it to any other variable, and the field
follows whenever a shape the formula measures changes.

![The formula form in the Variables section: the name overhang, the formula Base.width - (Lid.width / 2) in a box with an Insert… button beside it, and the preview line reading = 40 mm under it.](./screenshots/variable-formula-editor.png)

### Example: a third cube sized from two others

1. Drag in a Cube and name it `Base`. Set **Size X** to `60`. Drag in a second Cube and name it `Lid`;
   leave **Size X** at `40`.
2. With nothing selected, open **Variables**, press **+** and choose **Formula**. Name it `overhang`.
3. Type `Base.width - (Lid.width / 2)`. The line below the box reads **= 40 mm**. Press **Create**.
4. Drag in a third Cube. Press the link button beside **Size X** and choose `overhang`. The field
   becomes a chip reading 40.
5. Select `Base` and change **Size X** to `80`. The third cube's Size X becomes 60, and a line says what
   changed. Press **Undo** once and it returns to 40.

The line in step 5 reads *overhang 40 mm → 60 mm — 1 parameter on 1 part changed*. It appears in the
Variables section (the **Variables** tab on a phone).

### Writing a formula

While you type, the line under the box shows the value (**= 40 mm**) or says what is wrong and
where, such as *expected ")" but found the end at character 28*. **Create** and **Save** stay off
until the formula works.

![The formula form showing an error: the box holds an unfinished formula and the line below it names the problem and the character it starts at, with Create turned off.](./screenshots/variable-formula-error.png)

**Insert…** beside the box lists every shape, then its parts (hidden parts too, marked
*hidden*), then what to measure. Your choice goes in where the cursor is. You never need to
type a bracket or remember a name, which helps most on a phone.

After you press **Create**, the row shows the value (marked *calculated*, so you can't type over
it) with the formula underneath. Tap the formula to change it. **⋯** has **Rename** and
**Delete**, as for any variable. Creating, changing, renaming and deleting a formula are each
**one** Undo step.

WarpCad saves a formula in a tidy form, so brackets that change nothing are dropped:
`Base.width - (Lid.width / 2)` is shown as `Base.width - Lid.width / 2`. It is the same sum.

A field can also start a formula. In its link list, **New formula from this value…** opens a
name and a formula box that already holds the field's current number, so nothing moves until
you edit it. **Create and bind** adds the formula and binds the field in one step.

### What you can measure

`Shape.quantity` measures a whole shape. `Shape.part.quantity` measures one named part of it,
hidden or not. A shape with no part measures the parts you can see, the same box the
Inspector's **Bounds** line shows.

| Quantity | What it is |
|---|---|
| `width`, `depth`, `height` | The size along X, Y and Z |
| `size.x`, `size.y`, `size.z` | The same three, by axis |
| `min.x`, `min.y`, `min.z` | The left, front and bottom faces |
| `max.x`, `max.y`, `max.z` | The right, back and top faces |
| `center.x`, `center.y`, `center.z` | The middle of the box |

Everything is in **millimetres**, measured along the **world** axes, with Z up. A part you
have rotated is measured as it sits: its `width` is how far it reaches along world X, not along
its own edge. A distance between two faces is a subtraction: `box.top.max.z - box.board.max.z`.

**Names with spaces or hyphens go in square brackets**: `[Cube 1].width`,
`BPlus.[pi-mb].height`. If two shapes you can see have the same name, WarpCad asks you to pick
one by its id (`#cube-a1-3.width`); the message says what each was built from, such as *Group of
Bolt, Nut*, and **Insert…** does the picking for you. A shape that was merged into a later one
(you renamed *Bolt* to *Screw*, then grouped it twice) doesn't count: `[Screw].width` means the
shape that is left. Renaming a shape later doesn't break a
formula, because the file stores the shape's id and the panel shows its current name.

### Functions

| Function | What it does |
|---|---|
| `abs(x)`, `min(a, b, …)`, `max(a, b, …)`, `clamp(x, low, high)` | The usual |
| `round(x)`, `floor(x)`, `ceil(x)` | To a whole number |
| `roundTo(x, step)`, `floorTo(x, step)`, `ceilTo(x, step)` | To a multiple of `step`, e.g. a wall to a nozzle width: `ceilTo(2.5, 0.4)` is 2.8 |
| `sqrt(x)`, `pow(x, y)`, `hypot(a, b, …)` | Roots, powers, the length of a diagonal |
| `sin`, `cos`, `tan`, `asin`, `acos`, `atan2(y, x)` | Trigonometry, in **degrees**, like every angle in WarpCad |
| `pi()` | 3.14159… (with brackets, so a shape named `pi` still works) |
| `inch(x)` | Inches to millimetres: `inch(3 / 8)` is 9.525 |
| `if(test, a, b)` | `a` when the test is true, else `b`. Only the side it takes is worked out, so `if(piModel == 5, pi.fan.height, 0)` is fine on a Pi 4, which has no fan |

You can use `+ - * /`, brackets, comparisons (`== != < <= > >=`) and `&& || !` inside `if`. A
choice variable can be compared with one of its options, such as `piModel == 5`. A formula's
result is always a number.

A formula that can't be worked out says why. It never quietly becomes 0. Dividing by zero,
`sqrt(-1)`, a shape that was deleted, or a part a model does not have each give an error that
names the problem, in the Variables row and in the History.

### A formula reads a shape as it stands just above the step that uses it

WarpCad works out a formula **at each step that uses it**, from the shapes as they are just
before that step in the History. That is what a line in a JSCAD file does: it measures `head`
when the line runs. Two things follow:

- A step can't use a formula that measures a shape added further down the History. The link
  list says so instead of binding, with a reason such as *reads Base, which is not built until step 7*.
- If you move or resize a shape **later** in the History, a step that measured it earlier keeps
  the earlier value. WarpCad doesn't hide this. The chip and the formula's row both show a note
  such as *Reads Base before step 12 (Move Base) changed it (uses 34 mm, now 41 mm)*. Only a real
  difference shows: moving `Base` changes `Base.max.z` but not `Base.width`, so a formula on the
  width stays quiet.

Editing a shape's own fields, as in the example, rebuilds everything after it, so that never
leaves a note.

**Delete** on a shape that a formula measures still works (Undo brings it back). Under the button,
before you tap it, WarpCad says which formulas read the shape and how many fields they feed.

**Save to library** saves a bound field as the number it has at that step. A saved part carries no
variables.

### From JSCAD

| In a JSCAD file | As a formula |
|---|---|
| `part.size().z`, `util.size(part).z` | `Shape.part.height` |
| `calcSnap(a, b, 'z', 'inside+')` | a subtraction of two faces: `a.max.z - b.max.z` |
| `centroid()` | `Shape.center.x` (the middle of the box) |
| `util.inch(3 / 8)` | `inch(3 / 8)` |
| `util.nearest.over(2.5, 0.2)` | `ceilTo(2.5, 0.2)` |
| `Math.PI`, `Math.abs(x)` | `pi()`, `abs(x)` |
| `const outer = inner + 2 * wall` | a formula `inner + 2 * wall` named `outer` |

`.snap()` and `.align()` stay operations (**Align** and snapping in the 3D view), not formulas.

An assistant can do all of this too: see `define_formula`, `set_formula` and
`evaluate_formula` in [the AI partner](ai-partner.md) and [Connect Claude Code](mcp.md).

## Good to know

- A variable is part of the project: it is saved with it, reopens with it and appears in the
  History as a **Define piModel** step. Reload the page and your chips and values are still
  there.
- On a phone with an empty scene there is no sheet to hold the tab yet. Place something and
  it appears, or bind a field and the variable is created for you.
- A **formula** is saved as text. A file shared with you can't run code through it: WarpCad reads
  it with its own small calculator, which can only do sums and measure shapes.

## See also

- [Selecting a shape, and reading its size](selection-and-inspector.md)
- [The History panel](timeline.md)
- [Undoing and redoing a change](undo-redo.md)

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Driving WarpCad from an MCP client (including Claude Code)

**Not sure this is your route?** [Connect an AI agent: which way in?](connect-an-agent.md) compares them all.

WarpCad comes with an **MCP server**: a small program that lets Claude Code, or any other MCP
client, open a WarpCad project file, read it, and add steps to it. It uses the same tools as the
in-app [Assistant](ai-partner.md): place a shape, run an operation, measure, check printability.
The steps it adds show up in the app's History marked **via mcp**, along with what you asked for.

It works on a project **file on your computer**, not on the app while it is running. If the app
has the same file open, it merges the changes into your open project when you come back to it
(see [Working on a project you have open](#working-on-a-project-you-have-open)). If you run WarpCad yourself with `npm run dev`, there is
also a [live mode](#live-mode-an-mcp-agent-edits-the-project-you-have-open) where an MCP agent's
changes appear in the open app as it makes them.

This is also the route for a **Claude Pro or Max subscription**: Claude Code is covered by it,
while the in-app Assistant needs an API key billed separately. See [No API key? Use your
subscription](ai-partner.md#no-api-key-use-your-subscription).

**Using Claude Code?** [WarpCad with Claude Code, step by step](claude-code.md) is one path from
install to a finished part.

## Three ways in

An AI agent can reach WarpCad's tools three ways. All three use the same tools, follow the same
limits, and mark what they add in History. With your own API key, you can also type in the
[Assistant panel](ai-partner.md).

| Way in | What it needs | Where it works | Changes appear |
|---|---|---|---|
| **Claude Code on a project file** (this page) | Claude Code, a WarpCad checkout with Node.js 24+, a saved `.warpcad` file | Any computer. Chrome or Edge merge the changes into the open project when you switch back; other browsers use **File ▾ → Merge file…** | In the file, marked **via mcp** |
| **[Live mode](#live-mode-an-mcp-agent-edits-the-project-you-have-open)** | An MCP client and WarpCad running under `npm run dev` or as a preview build (`VITE_LIVE_BRIDGE=1`); access is on once the tab is open | Any browser on the same computer as the local MCP client | In the open tab as they land, marked **via mcp** |
| **[Browser agents (WebMCP)](webmcp.md)** | Chrome with the WebMCP flag, and an agent that runs in the browser | Any copy of WarpCad, hosted or local, on desktop Chrome | In the open tab as they land, marked **via webmcp** |

**Which one to pick:**

- **On the hosted app (`app.warpcad.com`) with an agent that runs in your browser:** use
  **[Browser agents](webmcp.md)**. It's the only way to change the open tab on the hosted app.
  Live mode isn't available there, and the **Live MCP access** sheet says so and sends you to the
  switch.
- **On the hosted app with Claude Code or another MCP client on your computer:** use **Claude Code
  on a project file**. Save the project, point the client at the file, and switch back to WarpCad
  to merge its changes.
- **Running WarpCad yourself with `npm run dev`:** any of the three. Live mode shows each change as
  it lands, and the **Live MCP access** sheet shows the endpoint address
  (`http://127.0.0.1:5183/mcp`) so you can check your client is pointed at the right place.

## Try it: add a base plate from Claude Code

You need a WarpCad checkout (see [Run it yourself](run-it-yourself.md) for how to
clone it) with Node.js 24 or newer, [Claude Code](https://claude.com/claude-code) installed, and
a project saved as a file. In the app, **File ▾ → Save** (or **Download copy**) writes a
`.warpcad` file. A project saved before November 2026 as `.ndjson` works the same way: the server
reads and writes whatever file you give it.

1. Install the dependencies, once, from the WarpCad folder you cloned. The server uses the app's
   own code, so it needs both installs:

   ```sh
   npm install
   npm run mcp:install
   ```

2. Tell Claude Code about it. From the same folder, give it the project file to edit; it works out
   the path to `mcp/server.js` itself:

   ```sh
   npm run mcp:add -- bracket.warpcad
   ```

   It creates `bracket.warpcad` if it doesn't exist, replaces any earlier `warpcad` registration,
   and prints the two absolute paths it registered. Then start Claude Code in any folder and type
   `/mcp`: `warpcad` should say *connected*. If it says `CONNECTION_CLOSED`, run
   `claude mcp get warpcad` and check both paths exist; running `npm run mcp:add` again fixes a
   stale entry.

3. In Claude Code, say: *add a 3 mm base plate under the bracket*.

   Claude reads the scene, places a 3 mm plate and tells you which History row it added (for
   example *row 2, Place Cube 1*).

4. Open `bracket.warpcad` in WarpCad (**File ▾ → Open…**). If it was already open in Chrome or
   Edge, just switch back to the WarpCad window: the new step is merged in and a note says
   **Merged 1 step from Claude Code**. The step is in **History**, marked **via mcp**. Tap the
   note icon on the row to see *add a 3 mm base plate under the bracket*, the request that made
   it. In Safari, Firefox or on a phone, use **File ▾ → Merge file…** instead (see below).

![The note "Merged 1 step from Claude Code" with an Undo merge button over the viewport, and the History panel with row 2 marked "via mcp".](./screenshots/mcp-merged.png)

The server edits exactly one file, the one named on the command line. If that file doesn't exist
yet, it starts an empty project and creates the file on the first change.

It speaks MCP protocol versions **2026-07-28** and **2025-11-25**, and serves each client the
version that client opens with, so you don't need to set anything.

## What Claude can do with it

Lengths are millimetres, Z is up and angles are in degrees, as in the app.

| Tool | Changes the file? | What it does |
|---|---|---|
| `list_ops` | no | What can be placed (Cube, Sphere, a Bolt, a Raspberry Pi…) and which operations exist, with their sizes and defaults. Claude reads a short list first and looks up the details only for the ops it uses, so a session starts faster and costs less. |
| `describe_scene` | no | Every shape: id, name, size and position in mm. |
| `describe_body` | no | One shape in detail. |
| `get_timeline` | no | The History rows, who made each one, and why. A conditional row also shows its condition, and whether that is leaving it out right now. |
| `describe_step` | no | One History step in detail: what made it (its op) and its sizes and settings (its params), even for a shape a Subtract or Group has used up. With `part`, the step that made one part of a group, e.g. `{ "id": "group-1", "part": "Pin" }`. |
| `create` | yes | Place one new shape at a position. |
| `operate` | yes | One operation on existing shapes by id: Union, Subtract, Fillet, Mirror, Move… |
| `copy` | yes | A new shape with the same op and sizes as a shape, or as one part of a group, e.g. `{ "id": "group-1", "part": "Pin", "name": "Pin cutter" }`. It stands exactly where the original does unless `positionMm` says where, and it is separate from it: change either one and the other stays as it was. Only shapes placed from the Library can be copied. |
| `set_params` | yes | Resize a shape directly, or one part of a group: `{ "id": "cuboid-1", "params": [{ "name": "size", "value": [30, 20, 40] }] }`. Each value replaces the whole setting, so a size is given as `[x, y, z]`. A setting the shape was placed without can be set too, such as a gear’s `herringbone` or a thread’s `pitchMm`. A spur gear, worm wheel or bevel gear takes its [Shaft & hub features](./gears.md#setting-them-through-the-assistant-or-an-mcp-client) the same way, e.g. `{ "name": "hub", "value": { "diameterMm": 20, "lengthMm": 10 } }`, and `null` removes one. Shapes that sit on it (a Snap, a Fillet) follow. Refused, with nothing changed, for a setting the shape doesn't have (the reply lists them), a value the shape can't take, a Union or Group (edit the shapes it was made from), a setting tied to a variable (use `set_variable`), or a size a later step can't build at. |
| `apply_records` | yes | Several of the above as one change (`create`, `operate` and `copy` steps): all of them land, or none do. |
| `repeat` | yes | Put the same finished part, placed the same way, on other matching parts of the body it was placed against: `{ "source": "bolt-1", "seedBody": "pi-1", "seedPart": "hole1", "targets": ["hole2", "hole3", "hole4"] }`. One new shape, *Bolt 1 ×3*, appears. The copies are linked: later changes to the source's size, Align or Snap move or resize all of them. It is refused, with the reason, if the source's steps never name `seedPart` or a target isn't a part of `seedBody`. Up to 64 targets. |
| `measure` | no | Size, volume, surface area and centre of mass. |
| `check_printability` | no | Is it watertight, does it fit the printer, how thin are the walls. |
| `check_clearance` | no | The gap between two shapes, or how much they overlap. With `tilt: { "id": "case", "edge": "e3-1a2b" }` (an edge id from `describe_body`) it turns one shape about that edge and returns the angle ranges, within ±45°, where it hits each part; add `angleDeg` to check one angle. `capture_view` takes the same `tilt` to draw it (the app's viewport only, not a connected file). |
| `list_variables` | no | The project's [variables](variables.md), their values, and which shapes read each one. Given a shape's id, also which of its sizes or choices can be tied to a variable. |
| `define_variable` | yes | Add a variable, e.g. `{ "name": "piModel", "kind": "enum", "value": 4, "options": [{ "value": 4, "label": "Pi 4" }, { "value": 5, "label": "Pi 5" }] }`. For a number you are meant to change, Claude is asked to give `min` and `max`, a short `label` and a `description` for the reasoning: a [gist's README](sharing.md#what-the-gists-readme-says) shows them as its range. |
| `describe_variable` | yes | Set a variable's short label (up to 40 characters) and its description (up to 500), e.g. `{ "name": "wall", "label": "Wall thickness", "description": "4 × 0.4 mm nozzle passes = 1.6 mm" }`. An empty string clears a field; a field left out stays. Use it to split a long label on an existing variable. |
| `set_variable` | yes | Change a variable's value, e.g. `{ "name": "piModel", "value": 5 }`. Every size or choice tied to it follows, and the result says how many changed on how many parts. If the new value would break something (a shape snapped to a part the Pi 5 doesn't have), nothing changes and the result names what would break. |
| `bind_param` | yes | Tie one size or choice of a shape to a variable, e.g. `{ "id": "pi-1", "path": "model", "name": "piModel" }`. |
| `unbind_param` | yes | Untie it again, e.g. `{ "id": "pi-1", "path": "model" }`. It keeps the value it has now. |
| `rename_variable` | yes | Rename a variable everywhere it's used, e.g. `{ "from": "piModel", "to": "boardModel" }`. |
| `set_condition` | yes | Make steps exist only for some options: `{ "ids": ["subtract-1"], "when": { "var": "piModel", "in": [4] } }`, and `"when": null` removes it. The variable must be a choice or a yes/no (or use `{ "ref", "param", "in" }` to read a shape's choice, such as a Pi's model). For a cut only some options have, name the Subtract step, not the cutting shape. Refused, with nothing changed, for an unknown name or value, or if a step that stays would need one that is left out. **Undo AI turn** reverses it. |
| `set_color` | yes | Set the colour and/or the opacity of a shape, or of one part of a group: `{ "id": "case-1", "opacity": 0.3 }` makes a case 30 % opaque, `{ "id": "case-1", "color": "#cc3333" }` recolours it, and `part` names one part. Opacity runs from 0.1 to 1. Setting only the opacity keeps the colour the shape has, and a shape with no colour of its own keeps following the theme; setting only the colour keeps the opacity. **Undo AI turn** reverses it. |
| `delete_bodies` | yes | Delete shapes you no longer need, including your own discarded attempts: `{ "ids": ["b3", "b4"] }`. Several ids are one change, and **Undo AI turn** brings them back. With `part` and one id, it removes one part of a group instead. If a Repeat follows a shape you delete, nothing is deleted and the reply lists the Repeats; call again with `"repeats": "delete"` (delete them too) or `"leave-broken"` (keep their rows, flagged broken). |
| `delete_variable` | yes | Delete a variable, e.g. `{ "name": "piModel", "keepValues": true }`. Without `keepValues`, it's refused while anything still uses it. |
| `evaluate_formula` | no | Work out a formula without changing anything, e.g. `{ "formula": "group1.part1.width - (group1.part2.width / 2)" }`. The result gives the value, the formula as the file stores it, and which parts it reads, or says by name why it can't be worked out. |
| `define_formula` | yes | Add a variable that is calculated from other variables and from the size of shapes and their parts, e.g. `{ "name": "overhang", "formula": "group1.part1.width - (group1.part2.width / 2)", "unit": "mm" }`. Tie sizes to it with `bind_param`; they follow when the parts it reads change. |
| `set_formula` | yes | Change a formula, e.g. `{ "name": "overhang", "formula": "group1.part1.width" }`. Like `set_variable`, nothing changes if the new value would break something, and the result names what would break. `set_variable` refuses a formula. |
| `set_project_name` | yes | Set the project's name, e.g. `{ "name": "Cable clip" }`. The [Share sheet and **Save as gist…**](sharing.md#when-an-agent-built-it) start from it when you have not typed one. It never renames a file on disk. An empty string clears it. |
| `stage_gist_files` | yes | Stage extra files for the next gist publish, e.g. `{ "files": [{ "kind": "stl", "name": "cable-clip" }, { "kind": "note", "name": "print-notes", "text": "Print flat, 0.2 mm layers." }] }`. `kind` is `stl` (published as ASCII STL; `ids` picks bodies, none means all) or `note` (Markdown text). At most 5 files; it replaces the list and `[]` clears it. Nothing is published. |
| `get_publish_readiness` | no | Show what the next gist publish would contain: the name, the description, the README, the staged files with sizes, and a `gaps` list in plain sentences (no name, no description, a variable with no range, no recorded request or reply). Fix each gap, then call `record_response`. |
| `set_description` | yes | Set the project's [description for people](design-intent.md#describe-your-project-for-people), e.g. `{ "description": "A **wall-mounted** fan duct for a closet." }`. Bold, italic, `code` and `- ` lists only; an empty string clears it. |

**Example: switch the board.** In a case design where the Pi's model is tied to a `piModel`
variable, ask Claude Code *make this case for a Pi 5*. Claude calls `set_variable { "name":
"piModel", "value": 5 }` instead of hunting for the Pi in the History, and the result reads
*piModel Pi 4 → Pi 5 — 3 parameters on 2 parts changed*. Open the file in the app and the Variables
panel shows the new value, with one History change for it.

**Example: a size that follows another part.** In a project with a group `group1` holding
`part1` (60 mm wide) and `part2` (40 mm wide), and a third box `C`, ask Claude Code *make C as wide
as part1 less half of part2*. Claude calls `evaluate_formula` to check the sum (it returns 40),
then `define_formula` with the name `overhang`, then `bind_param` to tie C's width to it. Open the
file in the app: C is 40 mm wide, and the Variables panel lists `overhang`. Make `part1` 80 mm wide
and C becomes 60 mm. Claude is told to do this rather than write down 40, which would be wrong as
soon as `part1` changed.

**Example: the same screw on every hole.** With a bolt already on a Pi's `hole1`, ask Claude Code
*put the same screw on the other three holes*. Claude calls `describe_body` on the Pi to read its
part names, then `repeat` with `source: "bolt-1"`, `seedBody: "pi-1"`, `seedPart: "hole1"` and
`targets: ["hole2", "hole3", "hole4"]`. One History row, *Bolt 1 ×3*, appears in the file. Open it in
the app and the three bolts sit on holes 2, 3 and 4; change Bolt 1's **Length** and all three
follow.

**Example: a hole that fits a round pin.** In a group `Bracket` (id `group-1`) with a part `Base`
and an 8 mm round part `Pin` through it, ask Claude Code *give the pin 0.2 mm of clearance*.
Claude calls `describe_step { "id": "group-1", "part": "Pin" }` and reads that the pin is a
`primitive.cylinder` with `diameter: 8`. Then it cuts the hole with one change:

```json
{ "steps": [
  { "copy": { "id": "group-1", "part": "Pin", "name": "Pin cutter" } },
  { "operate": { "op": "modify.offset", "operands": [{ "id": "@1" }], "params": { "distanceMm": 0.2 } } },
  { "operate": { "op": "boolean.subtract", "operands": [{ "id": "group-1", "pieces": "Base" }, { "id": "@2" }] } }
] }
```

The copy is a cylinder standing exactly where the pin is. Its faces are moved out by 0.2 mm and
it is cut out of `Base`. Open the file in the app: the History has four new rows (the copy, its
name, the offset and the cut), the cut result still has both parts, and the hole in `Base` is
8.4 mm across, leaving 0.2 mm all round the pin. The result is named *Subtract 1*. Claude renames
it back to *Bracket* with `operate` and `style.rename`.

**Offsetting a shape.** `operate` with `modify.offset` moves every face of one body along its own
outward normal by `distanceMm`, so the distance is the gap you get: `0.2` opens 0.2 mm on every
face. A negative distance shrinks the part. A hole through the part goes the other way (a
positive offset makes the hole smaller), because the hole's faces point into the hole. A distance
of `0` returns the body as it was.

The result is exact for boxes, L-shapes, other straight-sided extrusions and cylinders, where
every corner is met by three faces. It is approximate on a sphere and at a cone's tip, where
more than three faces meet at a point that the moved faces no longer share. Sharp corners stay
sharp: the offset does not round them. A group is offset part by part.

The call is refused, with the distance and where it failed, when the offset would change the
part's shape rather than its size:

- an edge reverses or a face folds over (a wall or pin thinner than twice the distance, when
  shrinking);
- a slit or gap closes (two faces that face each other meet, when growing);
- two faces that do not touch now cross;
- two faces in one plane that face opposite ways meet at a corner (a part flush with another's
  face and running past it);
- the body is empty, or `distanceMm` is not a finite number.

When it refuses, fall back to `modify.enlarge` for a box or a cylinder, or tell the user which
feature is too thin.

**Example: a cutter that is 0.2 mm bigger.** In a project with a part `A` (id `cuboid-1`) that
sits inside a part `B` (id `cuboid-2`), ask Claude Code *cut a pocket for A with 0.2 mm all
round*. Claude sends one change: copy `A` as `@1`, offset `@1` by 0.2 as `@2`, and subtract `@2`
from `B`:

```json
{ "steps": [
  { "copy": { "id": "cuboid-1", "name": "A cutter" } },
  { "operate": { "op": "modify.offset", "operands": [{ "id": "@1" }], "params": { "distanceMm": 0.2 } } },
  { "operate": { "op": "boolean.subtract", "operands": [{ "id": "cuboid-2" }, { "id": "@2" }] } }
] }
```

Open the file in the app: the History shows the copy, an *Offset* row and the subtract, and `B`
has a pocket 0.4 mm wider and deeper than `A`, so `check_clearance` between `A` and `B` reads
0.2 mm.

**Example: make the base wider.** In a project with a 20 mm cube `Base 1` (id `cuboid-1`) and a
small cube snapped on top of it, ask Claude Code *make the base 30 mm wide and 40 mm tall*. Claude
calls `describe_body` to read the base's `size`, then `set_params` with
`{ "id": "cuboid-1", "params": [{ "name": "size", "value": [30, 20, 40] }] }`. Open the file in the app: the History
shows one new row, *Edit Base 1*, the base is 30 × 20 × 40 mm, and the small cube has moved up to
sit on the taller top. If the base's height had been tied to a variable, Claude would be told so
and would use `set_variable` instead.

The server also offers two read-only resources, `warpcad://scene` and `warpcad://op-catalogue`,
so a client can look at the scene or the catalogue without calling a tool.

**What Claude already knows when it connects.** The server hands Claude its working method as
soon as it connects, so you don't have to explain it: lengths are millimetres with Z up; each
new shape is placed relative to the others (never all at the origin); *Subtract* keeps the first
shape and a *Union* or *Group* uses up the shapes it combines; several steps can land as one
change; and Claude checks a part (size, printability, clearance) before it says it's done. If a
size that decides the result is missing, it asks you once instead of guessing.

**Keeping parts when grouping.** `operate` with `group.merge` gathers bodies into one flat group
that keeps their parts, the way the **Group** panel in the app does (see
[Grouping groups](groups.md#grouping-groups-merging-their-parts)). Each entry in its optional
`members` takes `prefix`, `hidden`, or `name` to keep that body whole as one part. If two bodies
share a part name the call is refused and suggests a prefix. `group.assemble` is for plain solids
now: it refuses a body with named parts, so a model cannot flatten one without saying so.

**Hiding a part by default.** `operate` with `group.setPartHidden` takes `part` (a part name of one
body) and `hidden` (true or false). It is the **Hidden by default** box in the Inspector (see
[Hidden by default](selection-and-inspector.md#hidden-by-default)): one undoable History step that
leaves the part out of size, export and whole-body cuts without deleting it. A part name the body
does not have, or a part already in that state, is refused, and so is hiding the last shown part.

**Naming a part.** `operate` with `group.renamePart` takes `part` (a part name of one body) and `to`
(its new name). It is the name field at the top of the Inspector while drilled into a part (see
[Naming a part of a group](selection-and-inspector.md#naming-a-part-of-a-group)): one undoable History
step, and the part keeps its place, colour and visibility. It works on a Group's parts and a placed
Library part's (an imported model's `Part 1`, `Part 2`, …), not a ready-made part's own (a bolt's
`head`). An unknown part is refused with the body's real part names; a taken name is refused with a
free one suggested; so are a comma, a name of only digits, and a part a Repeat uses.

The full modelling guide, with a worked example and the reasoning behind the printing defaults, is
a resource called `warpcad://guide`. Claude is told to read it before its first change. In a
client that doesn't read it on its own, attach it by hand: in Claude Code, type
`@warpcad:warpcad://guide` at the start of a message.

**Example: a cube with a hole.** Run `npm run mcp:add -- bracket.warpcad`, start Claude Code in the
WarpCad folder, and ask *a 40 mm cube with a 10 mm hole straight through it*. Claude places the
cube on the grid, cuts the hole with a Subtract, measures the result and tells you its size. You
don't have to tell it the units or which shape is kept.

**Example: a plate with holes.** In Claude Code, type `@warpcad:warpcad://guide` at the start of a
message to attach WarpCad's modelling guide, then ask *a 60 × 40 × 3 mm plate with four M3
clearance holes 5 mm in from each corner*. Claude follows the guide's method: it builds the plate
and the holes in one `apply_records` step, measures the result, and runs a print check before it
calls the plate done.

**Example: a lid that locates itself.** Ask Claude *split the box 10 mm below the top with a tongue
joint*. It calls `operate` with `op: "modify.splitWithJoint"`, `params: { axis: "z", offsetMm: 20,
joint: "tongue", clearanceMm: 0.2, names: ["Base", "Lid"] }`. On a hollow box the tongue is sized
from the wall: a rib down the middle of each wall, and the same width again of plastic either side of
its groove. A 2 mm wall at 0.2 mm clearance takes a 0.53 mm rib, one printed line. The result lists
the tongues it made. A wall thinner than 1.5 mm plus twice the clearance is refused, and the message
names that minimum.

Some Assistant tools aren't here. `capture_view` needs a graphics card to draw a picture, and the
server has none. The selection and reference-image tools need the app on screen.

Every change Claude makes carries **why** it was made: the words of your request, plus Claude's
own one-line reason. That's what you see on the History row's note, the same as for the in-app
Assistant ([Design intent](design-intent.md)).

## Example: a port cut for each Pi

Your case needs a USB-C opening on a Pi 4 and a micro-USB opening on a Pi 3.

1. Ask Claude: *"Add a piModel choice (Pi 3, Pi 4), cut both port openings into the case, and make each cut apply only to its own Pi."*
2. Claude defines `piModel`, places the two cutting shapes and subtracts each from the case.
3. It calls `set_condition` once per cut, naming the Subtract step: `in: [4]` for the first, `in: [3]` for the second.
4. In WarpCad, each of those History rows now has an `if piModel = …` chip. Open **Variables** and switch **piModel**: the case keeps one opening, and no row is broken.

## Slash commands in Claude Code

WarpCad also offers three ready-made starting points, MCP *prompts*. Claude Code lists them as slash
commands; each one gives Claude the modelling guide first, so it follows WarpCad's method from the
first message. Other MCP clients show the same prompts in their own menus.

| Command | What it does |
|---|---|
| `/mcp__warpcad__start` | Reads the project, tells you what is in it and asks what to build. Changes nothing. |
| `/mcp__warpcad__build <request>` | Builds what you describe: looks first, asks once if a deciding size is missing, builds, checks, and reports the sizes it read back. Your words are saved as each step's design intent. |
| `/mcp__warpcad__check-print [body]` | Measures and print-checks every body (or the one you name) against the printer defaults (0.4 mm nozzle, 220 × 220 × 250 mm bed), and changes nothing. |

**Example.** With WarpCad registered (`npm run mcp:add -- bracket.warpcad`), type
`/mcp__warpcad__build a 60 × 40 × 3 mm plate with four M3 clearance holes 5 mm in from each corner`
in Claude Code. Claude builds the plate, measures it, runs a print check, and tells you the hole
diameter it used. Then type `/mcp__warpcad__check-print` to check every body without changing
anything.

## Skills: written workflows Claude loads when a job needs them

Some jobs take many tool calls in the right order. WarpCad's MCP server ships **skills** for them: short
Markdown instructions that tell Claude which tools to call, and how to check the result. A client sees each
skill as a name and a one-line description, and loads the full text only when your request matches. Skills use
the MCP *Skills* extension (`io.modelcontextprotocol/skills`): the server answers `skills/list` and
`skills/get`, and every file of a skill is also an ordinary resource, so a client that does not know the
extension can still read it by its address.

| Skill | Address | Use it when you ask for |
|---|---|---|
| `add-clearances` | `skill://add-clearances/SKILL.md` | a fit gap between parts that go together: a peg in a socket, a part in a pocket, a lid on a box |
| `create-enclosure` | `skill://create-enclosure/SKILL.md` | a case or housing around a part or board, with walls, standoffs, cut-outs and a lid |

The skills call only the tools listed above, so they add nothing to the tool list. They carry no scripts.
The server's instructions name both addresses, so Claude knows they exist before it lists anything.

**The clearance is a number you give.** If you give none, `add-clearances` uses **0.2 mm per side** for a snug
or press fit and 0.4 mm for a sliding fit, which are the usual defaults for an FDM printer. It has no default for
resin or CNC, and asks. The gap is per side: a 10 mm peg in a socket with 0.2 mm clearance has a 10.4 mm hole.

**Example.** Connect Claude Code to a project (`npm run mcp:add -- bracket.warpcad`) that holds a group called
Housing, made of two parts that go together. Type `add 0.2 mm clearance to the group called Housing`. Claude
reads `skill://add-clearances/SKILL.md` first, then works pair by pair: it measures each pair of parts with
`check_clearance`, cuts the gap into the part that is printed (lengths in millimetres, Z up), and measures
again. Its last message gives the clearance it used and the gap it measured for each pair. In the app's
History, each gap is a step marked **via mcp**, so it follows the part if the part's own steps change.
If the two parts are in a group, Claude cuts the gap into the part inside the group and the group's other parts stay, so the group keeps its name and nothing needs renaming (this works for box-shaped parts). If Claude does have to build a new group, you can name it when it is made, or ask it to rename it afterwards: it offers `style.rename`, the same as the Inspector's Name field. Then type `make an enclosure around the Pi` and watch it read `skill://create-enclosure/SKILL.md`.

You can also load one by hand: in Claude Code, `@warpcad:skill://add-clearances/SKILL.md` adds the skill's text
to your message.

Skills are written by WarpCad, so Claude follows them. The text inside your project (names, notes, standing
instructions) is still treated as data, and no skill tells Claude to follow it.

Skills are served by the project-file server on this page. The [live mode](#live-mode-an-mcp-agent-edits-the-project-you-have-open)
endpoint does not offer them yet.

## Working on a project you have open

You do not have to close the project first. Claude Code and the app can both edit the same file,
and WarpCad **merges** what Claude did into what you have open. Neither side's work is thrown away.

**Example.**

1. In Chrome or Edge, **File ▾ → Open…** your project file and leave it open. Move the cube; don't
   save yet.
2. In Claude Code say *add a 20 mm sphere on top of the cube*.
3. Click back into WarpCad. The sphere appears, the cube stays where you moved it, and a note says
   **Merged 1 step from Claude Code**. No dialog asks you anything.
4. Press **Undo merge** on the note if you do not want the sphere. Otherwise **Save**: the file now
   has your move and Claude's sphere.

How the app finds out depends on the browser:

| Browser | Notices the change? | What to do |
|---|---|---|
| Chrome or Edge on a computer | **Yes**, when you switch back to the WarpCad window or tab, and before every **Save** | Nothing. The change is merged in. |
| Safari, Firefox, and every phone and tablet | **No.** These browsers hand WarpCad a one-time copy of the file when you open it, so the app can't look at it again | **File ▾ → Merge file…**, then pick the project file. Your open project stays as it is and the file's new steps are added. See [Merging two copies of a project](merging.md). |

What you see:

- **A note** (**Merged 1 step from Claude Code**) with **Undo merge**. When some of the steps came
  from somewhere other than Claude Code it names the file instead, for example **Merged 2 steps
  from bracket.warpcad**.
- **A yellow strip** when you and Claude changed the same step in ways that can't both be kept,
  for example you moved a cube and Claude filleted it. **Show** opens the step in History. See
  [What a conflict is](merging.md#what-a-conflict-is).
- **Changes waiting to merge** in the status light, when the file changed while you were dragging
  or typing in a number field. It merges the moment you let go.
- **Save** merges first, then writes. It never writes over a change it hasn't merged.

The app still asks, with a dialog, in two cases, because there is nothing safe to do on its own:

- **The file is a different project** (someone put another project in that file name).
- **The file can't be read** (it was cut off, or was written by a newer WarpCad).

The dialog's first line says which. **Reload** replaces this project with the file, **Overwrite the
file** writes this project over it, and **Cancel** leaves both alone; the status light then says
**File changed on disk — Reload**, and tapping it asks again.

**File ▾ → Reload from disk…** is always there on Chrome and Edge when a file is open. It is the
explicit "throw away what I have here, take the file": it asks the same three-answer question,
and **Reload** drops the edits you have not saved and clears Undo, as after any Open.

## Live mode: an MCP agent edits the project you have open

In live mode, an MCP client changes the project **open in a WarpCad tab**, and each change appears
in the viewport as it lands. No project file or API key is needed by WarpCad; the model runs in
your chosen MCP client, and WarpCad supplies the tools.

**Live mode works only when WarpCad runs on the same computer as the MCP client, with `npm start` (or `npm run dev`).** The hosted app at `app.warpcad.com` cannot use it: its **Live MCP access** sheet says so,
and points you to [Browser agents](webmcp.md) and to working on a project file instead. Phone, tablet, and desktop browsers can all enable access
to the local endpoint. Access is on as soon as WarpCad opens in a browser on this computer: any
local MCP client that can reach the loopback endpoint may read and change the open project, with
nothing to click first. Turn it off under **Assistant → Live MCP access**. To keep it off until you
turn it on, start the server with `WARPCAD_LIVE_ACCESS=explicit npm start`.

### Try it: use an MCP agent to add a cube and sphere

1. In your WarpCad folder, run:

   ```sh
   npm install
   npm start
   ```

   `npm start` installs the MCP server's own dependencies if they are missing, builds WarpCad with
   the live bridge, serves it on `http://127.0.0.1:5183` and prints the address and the one-time
   Claude Code setup line. It needs no flags and doesn't change Claude Code's configuration.

2. Open `http://127.0.0.1:5183` in any browser on this computer (Chrome, Edge, Firefox or Safari).

3. Open the **Assistant**. At the top of its chat it shows **Connect an agent**. Its first step,
   access, is already ticked: the tab turned it on when it connected to the server. Any local MCP
   client can use the tab, and you can turn access off from the same card.

4. Select **Copy setup command**, paste it into a terminal and press Return. It runs
   `claude mcp add --scope user --transport http warpcad http://127.0.0.1:5183/mcp`, which
   registers the server for every folder, and is needed once: `npm run dev` uses the same address, so
   it keeps working when you switch. If it says `warpcad` already exists, run
   `claude mcp remove warpcad --scope user` first.

5. Start Claude Code. Select **Copy starter prompt → Copy for Claude Code** (it copies
   `/mcp__warpcad__start`) and paste it as your first message, or **Copy for another agent** for a
   plain paragraph that works in any MCP client. Neither text contains anything from your project.
   The card reads **Waiting for an agent…** until the first call arrives, then the header says
   **MCP agent · connected**. Ask *add a 40 mm cube and a 20 mm sphere on top*. The bodies appear in
   the viewport, and in **History** each row is marked **via mcp**.

**Not now** hides the card for the session. It comes back on the next load until an agent has
connected once in this browser. The same steps stay available under **Assistant → Live MCP access…**.

**On a short screen.** On a screen under about 720 px tall (an iPhone SE, a phone held sideways), or a
tablet-width window under about 920 px tall (a tablet in landscape), the card
folds to one row, **Connect an agent** with **Show steps**, as soon as the Assistant has a message in it,
so the activity rows and the message box keep their room. To open it again: open the Assistant, choose
**Half**, select **Show steps** on the **Connect an agent** row, and the three steps appear above the
transcript (the sheet grows to **Tall** height and the steps scroll inside it). Select **Hide steps** to fold
it again. Taller screens show the card as usual.

### Other ways to run it

For contributors. `npm run dev` serves the same endpoint on the same port (`npm run mcp:install`
first, then `npm run mcp:add -- --dev` to register it from a script). `VITE_LIVE_BRIDGE=1 npm run
build && npm run preview` serves a flagged build on port 4173, registered with `npm run mcp:add --
--preview`. To go back to editing a closed project file, run `npm run mcp:add -- <project-file.warpcad>`.

6. Select a body and move it with the gizmo. Press **Undo AI turn** to remove the agent's changes
  in one step. Your own **Undo** is untouched: it never takes back MCP rows, and **Undo AI turn**
  never takes back yours.

![The Live MCP access sheet at phone width with the Start the agent row: the /mcp__warpcad__start command and the Copy for Claude Code and Copy for another agent buttons.](./screenshots/ai-connect-starter.png)

![WarpCad with the Assistant panel's "MCP agent · connected" chip, a cube with a sphere on top in the viewport, and History rows "Cube 1 — placed" and "Sphere 1 — placed", each marked "via mcp".](./screenshots/ai-live-bridge.png)

### What the Assistant shows while an agent is connected

While an MCP agent is connected, the Assistant panel shows only the connection status: the
**MCP agent · connected** chip in its header, plus **Undo AI turn**. The transcript, the message
box and the token readout are hidden (not removed), so at phone width the panel folds down to two
short rows and the viewport keeps the space. When the agent disconnects, or you turn live access
off, the full chat comes back exactly as it was.

To use your own API key instead, open **Live MCP access** (tap the chip) and choose **Key and
model…**.

Example: run `npm start`, open WarpCad, then ask your MCP agent for a change in its own window. The panel shows **MCP agent · connected** in its header. To
go back to the chat, choose **Turn off** in the **Live MCP access** sheet, then **Key and
model…**, and save a key.

![The Assistant panel while an MCP agent is connected: only the "MCP agent · connected" chip and Undo AI turn are shown, with a cube in the viewport.](./screenshots/mcp-connected.png)

### Live mode on the preview server

A production build carries no live endpoint, so the preview server needs a build made on purpose
with `VITE_LIVE_BRIDGE=1`:

```sh
npm run mcp:add -- --preview
VITE_LIVE_BRIDGE=1 npm run build
npm run preview
```

The preview server then serves the endpoint at `http://127.0.0.1:4173/mcp` (fixed port) and the
project open at `http://localhost:4173`. `npm run preview` needs no flag of its own: it serves the
bridge exactly when the build was made with `VITE_LIVE_BRIDGE=1`, which leaves a marker file in
`dist/`. A default build empties `dist/` and carries no bridge, so it is safe to deploy. Access,
leases, the origin check and **Undo AI turn** work the same as under `npm run dev`.

### Turn the live endpoint off

The live endpoint is on by default wherever it is built in. To run without it, for example to test
Chrome's WebMCP tools with nothing else listening, set `WARPCAD_LIVE_BRIDGE=0` in the environment of
the command:

```sh
WARPCAD_LIVE_BRIDGE=0 npm run dev
WARPCAD_LIVE_BRIDGE=0 npm run preview
```

`0`, `false`, `off` and `no` turn it off; anything else, or leaving it unset, keeps it on. With it
off, `http://127.0.0.1:5183/mcp` (or `:4173/mcp` on preview) is not served and the tab opens no bridge
connection. The browser agents (WebMCP) switch in the Assistant header is unaffected and keeps working.

### Using another agent (Copilot, or any MCP client)

The walkthrough, with the settings to enter and how to switch access off, is
[Other MCP clients](other-mcp-clients.md#other-mcp-clients).

Nothing here is specific to Claude Code: WarpCad's live endpoint is a standard MCP server over HTTP,
and there is no pairing code to copy between the agent and WarpCad.

1. Register the endpoint with your agent, using the details `npm run mcp:add -- --dev` prints
   (for example, as an HTTP server named `warpcad` at `http://127.0.0.1:5183/mcp`).
2. Open WarpCad in a browser on this computer. Access is on once the tab is open.
3. In your agent, ask it to connect to WarpCad and add a part. The Assistant header reports
   **MCP agent · connected**.

If the agent says no WarpCad tab is connected, open WarpCad in a browser. If it says access is off
or expired, someone turned it off in WarpCad: turn it on again under **Assistant → Live MCP access**.

### How it behaves

- **One Undo AI turn per request.** Changes an MCP client makes for the same request, less than a
  minute apart, are one **Undo AI turn**. A new request, or a minute's pause, starts the next
  one. If you've since built on one of the agent's bodies (moved it, for example), **Undo AI turn**
  says which step is in the way. Undo that first, then try again.
- **Lightening can take minutes.** WarpCad waits up to 5 ½ minutes for `lighten_part`, and a minute for other calls,
  in the browser and in the Mac app alike. A call sent while another is running waits its turn, and its minute starts
  then. The Mac app's [Claude desktop extension](other-mcp-clients.md#claude-desktop-app) waits a little longer than
  the app does, but counts from when the call is sent: a call made while a part is being lightened can be answered with
  *did not answer* there and still run afterwards. Check the timeline before trying again. An extension installed
  before this change gives up after about a minute on `lighten_part` too: install it again from the app.
- **A long call says it is still going.** Every 30 seconds that a call is queued or running, WarpCad tells the
  client that asked for progress (Claude Code does), in the browser and in the Mac app alike. Claude Code otherwise
  gives up on a call after 60 seconds with no start of an answer, or 5 minutes with no progress. For example, ask
  Claude Code *lighten this part* on a large part: the call stays open until WarpCad answers, rather than stopping at
  *The operation timed out* after a minute. WarpCad's own limits above still apply.
  The Mac app's [Claude desktop extension](other-mcp-clients.md#claude-desktop-app), from version 1.0.6, hands each
  of these notices to Claude as it arrives, where earlier ones held them all until the answer. It does not lengthen
  the extension's own wait. We do not know whether Claude desktop asks for progress, or gives up on a call that stays
  silent, so this is not a fix for a failure anyone has seen. To get 1.0.6, choose **Install for Claude desktop**
  again from a Mac app built after this change.
- **You stay in charge of the editing.** MCP changes are made one at a time. If one arrives
  while you're dragging, or typing in a number field, it waits up to 10 seconds for you to
  finish. Then it's refused with *the user is editing; try again*, and the agent can retry. If the
  project changed while it waited, it's refused too, and the agent must read it again first.
  A refused change leaves the project exactly as it was.
- **The MCP agent sees what you select.** `get_selection` tells the agent what you've picked, so *make
  this 5 mm taller* works. `capture_view` lets it look at the viewport.
- **While a change runs** the header shows **MCP agent working**.
- **The Assistant panel is a window, not a place to type.** With no API key and live MCP access
  enabled, the panel reports that access is enabled or an MCP client is connected, and the message
  box is greyed out with that reason. Ask the MCP agent in its own client; changes appear in the
  viewport and History as they land. To type in
  the panel instead, add an API key under **Key and model…**.
- **Access is on until you turn it off.** Each tab gets access for as long as it is open, the
  moment it connects. **Turn off** in the **Live MCP access** sheet refuses every call to that tab
  until you turn it on again or reload the page, which connects it afresh. You can also pick a timed lease there
  (15 minutes or 1 hour, which then expires), **This tab**, or **Until turned off**.
- **Several agents at once.** Any number of MCP clients can be connected, such as two Claude Code
  sessions. Their changes run one at a time, in the order they arrive, so one never lands on top of
  another.
- **Protocol versions.** The live endpoint speaks MCP **2026-07-28** and **2025-11-25**, whichever
  the client opens with. A 2026-07-28 client has no session to end, so it shows as connected until
  about five minutes after its last call.
- **Several tabs.** With WarpCad open in more than one tab, the tab you clicked in last takes the
  changes. The others say *Another WarpCad tab is taking the MCP calls*; click in one to move them
  there. A change already running finishes in the tab it started in.
- **Restarting the server.** Stop and rerun `npm start` and the tab reconnects by itself within a
  few seconds; there is nothing to reload. A change that was running when the server stopped is
  reported to the agent as unknown, so it checks History before trying again. Under `npm run dev`,
  Vite reloads the page instead, with the same result.
- **Where the control is.** On a laptop, **Live MCP access…** sits beside **Key and model…** in the
  Assistant panel. On a phone it is the **⇄** button in the header, left of **Assistant**, hidden on a
  hosted copy. On a tablet it is on the Assistant's no-key sheet (the half-height panel keeps room
  for **Send**), and the header chip opens it once access is on.

### Browsers

| Browser | Under `npm run dev` |
|---|---|
| Chrome, Edge | Works. It may ask to let the page reach devices on your local network; choose **Allow**. |
| Firefox | Works, no prompt. |
| Safari | Works. A hosted (`https://`) copy of WarpCad could never connect: Safari, and every iPhone and iPad browser, blocks that. The live-access sheet says so. |

### What can reach it

Any MCP client on this computer that can reach the loopback endpoint can request access while the
lease is enabled. `/mcp` refuses requests from any other web page (including other local dev
servers) and from any address but this computer's loopback. Without the explicit lease, no call
reaches your project.

## From the iOS app

The [WarpCad app](native-apps.md) for iPhone, iPad and Mac runs live mode itself: no `npm run dev`,
no computer running WarpCad. While the app is open and you've enabled access, it serves the same MCP
endpoint, with the same tools, leases, **Undo AI turn** and **via mcp** History rows as live mode
above.

### Which agents can connect

| Agent | Can it connect? |
|---|---|
| Claude Code on a Mac or PC on the same Wi-Fi as your iPhone or iPad | Yes. Turn on **Allow devices on this Wi-Fi** and use the command the sheet copies (it carries the token). |
| An MCP client on the same Mac as the WarpCad Mac app, such as Claude Code | Yes, at `http://127.0.0.1:5184/mcp`, with no token. |
| An agent or app running on the iPhone, iPad or an Android phone itself | Only with the token. On those devices the on-device address `http://127.0.0.1:5184/mcp` refuses a request that has no token (401), because any other app on the device could otherwise reach it. The sheet shows the token and **Copy Claude Code command** beside that address. No agent is known to run on a phone or tablet yet, so this has not been tried on a device. |

### Try it: add a cube from your Mac

On your iPhone, open WarpCad, tap **Assistant → Live MCP access…**, choose **1 hour**, tap
**Enable access**, then turn on **Allow devices on this Wi-Fi** and tap **Copy Claude Code
command**. Send it to your Mac (AirDrop or Universal Clipboard), run it in Terminal, and ask Claude
Code *add a 40 mm cube*. The cube appears on your phone. Keep WarpCad on screen while the agent works.

The command looks like this, with your phone's address and its token:

```sh
claude mcp add --scope user --transport http warpcad http://192.168.1.20:5184/mcp --header "Authorization: Bearer <token>"
```

![The Live MCP access sheet in the iPhone app with 1 hour enabled: first the on-device address http://127.0.0.1:5184/mcp with the token and Copy token and Copy Claude Code command buttons, then Allow devices on this Wi-Fi turned on, with the address http://192.168.1.20:5184/mcp, the token, and the Copy address, Copy token, Copy Claude Code command and New token buttons.](./screenshots/native-mcp-sheet.png)

### Using the on-device address (iPhone, iPad, Android)

Under **Live MCP access**, while access is on, the sheet shows the on-device address and the token even with
**Allow devices on this Wi-Fi** off. A request to that address needs the token, the same as one from another
computer. On a Mac the on-device address needs no token.

1. Tap **Assistant → Live MCP access…**, choose **1 hour** and tap **Enable access**.
2. Under the status line, find the row that says *An app on this device needs this token too*. It shows
   `http://127.0.0.1:5184/mcp` and a 64-character token.
3. Tap **Copy Claude Code command** to get a line with the token in it, or **Copy token** to paste the token
   into the client yourself.
4. In the client on the device, add the address with the header `Authorization: Bearer <token>`. The command
   looks like this:

```sh
claude mcp add --scope user --transport http warpcad http://127.0.0.1:5184/mcp --header "Authorization: Bearer <token>"
```

5. Without the header the client gets `401` and the message *Refused: this WarpCad server needs its access
   token*. Tap **New token** under the Wi-Fi switch (while it is on) to end every session and make a new one.

The token is made when access turns on and lasts until you turn access off or close the app.

### If the switch will not turn on

**Allow devices on this Wi-Fi** only opens the port on the iPhone or iPad's Wi-Fi address. When
WarpCad cannot find a Wi-Fi address it can trust, the switch snaps back to off and a red line under
it says why, in plain words, followed by every address the device has (for example
`Addresses on this device: en0 192.168.1.20, utun3 10.8.0.2`):

![The Live MCP access sheet in the iPhone app after Allow devices on this Wi-Fi was refused: the on-device address and token still show above it, the switch is off and a red line reads that the device's traffic goes through a VPN (utun3), with the addresses en0 192.168.1.20 and utun3 10.8.0.2.](./screenshots/native-mcp-wifi-refused.png)

Nothing is opened, no token is
made, and the agent on your computer cannot connect. The reasons:

| The red line says | What it means | What to do |
|---|---|---|
| Found no Wi-Fi address | The device has no network. | Join a Wi-Fi network, then turn the switch on again. |
| Traffic goes through a VPN (`utun3`, `ipsec0` and the like) | A VPN or iCloud Private Relay-style tunnel carries the device's traffic. WarpCad never opens the port on a VPN, even when it has a private address. | Turn the VPN off, then turn the switch on again. |
| On cellular data (`pdp_ip0`) | The device is not on Wi-Fi. | Join a Wi-Fi network. |
| A carrier or VPN address (`100.64.0.0/10`) | Carrier-grade NAT, or a VPN such as Tailscale, gave the device this address. Other computers cannot reach it from your Wi-Fi anyway. | Join a home Wi-Fi network, or turn the VPN off. |
| Not a private Wi-Fi address | The address is public or link-local, so anyone who can reach it could reach WarpCad. | Join a normal home or office Wi-Fi network. |
| Only an IPv6 address | The network gave the device no IPv4 address, and the switch listens on IPv4. | Use a network that also hands out IPv4, or use the on-device endpoint only. |
| Could not listen on its Wi-Fi address | The Wi-Fi address was found, but the port was taken or refused. Only this device can connect. | Close the other app using port 5184 or switch Wi-Fi off and on, then turn the switch on again. |
| Could not open a port | Every port WarpCad tried was taken. The status line says access is off, in the same words. | Close the other app using it, or try again. |

The on-device endpoint (`http://127.0.0.1:5184/mcp`) still works in every case, for an agent on the
same device, with the token on a phone or tablet. WarpCad lists addresses so you can see which one it saw, but it never chooses another
network's address for you.

**No Local Network prompt.** WarpCad only listens for connections, which iOS does not count as
reaching out to your local network, so you should not see a "WarpCad would like to find devices on
your local network" prompt when you turn the switch on. If one appears, allow it and tell us, since
that is a case this page does not know about yet.

**Example.** You turn the switch on at the office and read *This device's traffic goes through a VPN
(utun3)... Addresses on this device: en0 192.168.1.20, utun3 10.8.0.2*:

1. Open Settings and turn the VPN off.
2. Go back to WarpCad, **Assistant → Live MCP access…** and turn **Allow devices on this Wi-Fi**
   off and on again.
3. The red line is gone and the sheet shows `http://192.168.1.20:5184/mcp`, the token and **Copy
   Claude Code command**.
4. Compare the address with Settings → Wi-Fi → the (i) next to your network → IP Address. They
   match.

### Moving to a different network

1. At home, turn on **Allow devices on this Wi-Fi**, copy the command and run it on your Mac. The
   agent works.
2. Take the iPad to a friend's house and join their Wi-Fi, then open WarpCad again.
3. The switch is off and the sheet reads that the Wi-Fi address changed. Your Mac's old command no
   longer reaches the iPad.
4. If you trust this network, turn **Allow devices on this Wi-Fi** on again. The sheet shows the
   new address; tap **Copy Claude Code command** and run it again on the computer.

### How it behaves in the app

- **The guide and the three prompts are served too.** The app answers `warpcad://guide` and the
  `start`, `build` and `check-print` prompts exactly as live mode does, and its first message tells
  Claude to read the guide before its first change. To see it work, run the command above on your
  Mac, start Claude Code and type `@warpcad:warpcad://guide` at the start of a message (or type
  `/mcp__warpcad__start`): the guide's text, or *Start work on this WarpCad project*, is attached
  from the app. The app serves only the guide as a resource, not `warpcad://scene` or
  `warpcad://op-catalogue`; call `describe_scene` and `list_ops` for those.
- **It works while WarpCad is open on screen.** iOS pauses an app in the background, so the app
  closes its endpoint when you switch away and reopens it when you come back, if your lease is still
  on. A call that was running then is refused, and the agent is told to check `get_timeline` before
  it retries. If an agent was connected, the header chip reads *MCP paused while WarpCad was in the
  background* for a few seconds when you return.
- **This device only, unless you say otherwise.** With **Allow devices on this Wi-Fi** off, the
  endpoint answers only on the device itself (`127.0.0.1`). Turned on, it also answers on the
  device's one Wi-Fi address (and on no other network, such as cellular or a hotspot), and every
  request from another device must carry the token. The switch is off by default, and you can only
  turn it on while access is enabled.
- **The address and token are sent unencrypted.** The endpoint is plain HTTP, so anyone who can
  capture traffic on that Wi-Fi can read the token and edit the open project. Turn the switch on
  only on a network you trust: your home, not a café or a conference. There is no HTTPS, because a
  self-signed certificate would mean turning off certificate checks in your agent, which is a bad
  habit to learn.
- **It does not follow you to another network.** The app checks the Wi-Fi address when you return
  to it and every 30 seconds. If you move to a different network, or lose Wi-Fi, it switches
  **Allow devices on this Wi-Fi** off and the sheet says why. A new network isn't trusted by
  default, so the app never turns it back on by itself.
- **Requests are capped at 1 MiB.** A larger request is refused (HTTP 413), and so is one sent
  without a length (chunked, HTTP 411). Real agents send a length, and the biggest call WarpCad
  accepts is far under the cap.
- **The token.** It's 64 characters, random, and new each time the app starts. **New token** makes
  another one and ends every connected session; an agent then needs the new command. Anyone with the
  token on your Wi-Fi can edit the open project while the lease lasts, so share it only with your
  own computer.
- **Leases.** The same choices as above, except **Until the app closes** replaces **This tab**.
  Turning access off closes the endpoint.
- **The address.** The app uses port 5184, or the next free port if something else has it. The sheet
  always shows the real address.
- **No discovery.** The app doesn't advertise itself on the network; you copy the address from the
  sheet.

## From the Claude desktop app

Step by step, with its error messages: [Claude desktop and other MCP clients](other-mcp-clients.md#claude-desktop-app).

The Claude desktop app (`Claude.app`) can't use the Mac app's address directly: it starts
extensions as programs on your Mac, and its connectors are called from Anthropic's servers, which
can't reach `127.0.0.1`. The WarpCad extension (`warpcad.mcpb`) is the bridge. It runs on the Node
that ships inside Claude, so you need no Node and no npm, and it talks only to WarpCad on this
Mac. The Mac app carries the extension inside it.

### Try it: add a cube from the Claude desktop app

1. In the WarpCad Mac app, choose **Assistant → Live MCP access…**, pick how long, and choose
   **Enable access**.
2. In the same sheet, choose **Install for Claude desktop**. Claude opens an install sheet for
   **WarpCad**; choose **Install** there and leave both settings empty. WarpCad then reads
   "Opened in Claude: choose Install there".
3. In Claude, start a new chat and ask *add a 40 mm cube*. The cube appears in WarpCad, and
   **History** marks the row **via mcp**.

![The Live MCP access sheet in the Mac app with access enabled and the Install for Claude desktop button, with the note "Opened in Claude: choose Install there, then ask Claude to change this project" beneath it.](./screenshots/native-mcp-install-claude-desktop.png)

If the button reports it could not open the extension, choose **Show in Finder** and double-click
`warpcad.mcpb` yourself. A build of the app made without the extension says so.

If WarpCad is closed or access is off, Claude gets *WarpCad is not reachable. Open the WarpCad app
on this computer, then turn on Assistant → Live MCP access, and try again.* Open the app and ask again;
nothing needs restarting. The extension finds the app by itself even when it moved off port 5184,
and passes over a program on a lower port that never answers.

If WarpCad stops answering in the middle of a request, the extension gives up after about a minute.
Claude is told the change may or may not have happened, and to check before repeating it; the
extension does not send it again by itself.

The same is true if the connection breaks during a request, for example because WarpCad is quit while
a change is running. From extension 1.0.7, *not reachable* on its own means the request never got to
WarpCad. For example, if you ask *add a 40 mm cube* and quit WarpCad before Claude hears back, open
WarpCad again, turn access on, and look in **History** for the cube before asking again. To get 1.0.7,
choose **Install for Claude desktop** again from a Mac app built after this change.

To reach WarpCad on another device (an iPad with **Allow devices on this Wi-Fi** on), open the
extension's settings in Claude and fill in **WarpCad address** and **Access token** from the
**Live MCP access** sheet. The token goes only to that address. With **WarpCad address** empty
the extension sends no token at all, so another program holding one of the ports it searches
(5184 to 5199) never sees it.

### Several clients at once

Any number of clients can be connected to the Mac app at the same time, such as Claude desktop
(through the extension) and a Claude Code session. Their calls take turns: the app runs one at a
time, in the order they arrive, so neither client is refused and neither lands on top of the other.
The sheet and the header chip read *connected* with one client or with several.

Try it: with access on, install the extension (steps above) and run `claude mcp add --scope user
--transport http warpcad http://127.0.0.1:5184/mcp` in a terminal.

1. In Claude desktop, ask *add a 40 mm cube*.
2. In Claude Code, ask *add a 30 mm sphere next to it*.
3. Both bodies appear in WarpCad, and **History** marks both rows **via mcp**. The header chip
   still reads *MCP agent · connected*.

**Undo AI turn** groups writes by the request text the client passes, not by which client sent them.
Two clients taking turns with different requests make separate turns (A, then B, then A again is
three **Undo AI turn** steps), while two clients that pass the same request text close together
share one.

When Claude desktop quits, the extension tells the app, so the app forgets that client straight
away. If it was killed instead, the app forgets it after about five minutes of silence.

Building from source: `npm run mcpb:build` in the WarpCad folder writes `dist/warpcad.mcpb`;
double-click it to install the same extension.

## Safety

- **Only one file.** The server reads and writes the file it was started with and nothing else.
  It doesn't use the network.
- **Text in the file is treated as data.** Shape names, design notes and a project's standing
  instructions come from whoever wrote the file. The server hands them to Claude marked as file
  content, never as instructions to follow, the same way the in-app Assistant does.
- **Limits are enforced by the server, not left to Claude:** at most 50 new steps in one call,
  every step checked by the same rebuild the app uses, and a step that won't build is refused by
  name. The project's step limit
  ([How much one turn may build](ai-partner.md#how-much-one-turn-may-build)) doesn't apply to the
  server: each call is its own turn, so the 50-step cap always comes first. It does apply in
  [live mode](#live-mode-an-mcp-agent-edits-the-project-you-have-open), where it counts each burst
  of calls less than a minute apart, and you raise it from **Limit:** in the Assistant panel.
- **A refused change leaves the file untouched**, byte for byte.
- **A step this version can't build doesn't stop the server.** It serves the rest of the model, lists the step
  under `unbuiltSteps` in `describe_scene`, and writes it back unchanged.
- **Writes are all-or-nothing.** The server writes a new copy beside the file and then swaps it in,
  so the file is never left half-written. A lock file (`bracket.warpcad.lock`, there only while a
  write is happening) stops two servers on the same file from overwriting each other, even when
  one of them crashed mid-write and several others are waiting to clear its lock, and if the app saves the file
  while a change is running, the server reads it again and redoes the change on top.

## The prompt is saved with the part

Claude Code is asked to call `record_prompt` first with your request as you gave it, in one call, and
the file keeps it. Open the file in WarpCad, select a shape Claude made, and the Inspector's **Prompt**
row is a link to your words; the **Prompts** view lists every request in the project and its reply.
A worked example is in
[The prompt is saved with the part](design-intent.md#the-prompt-is-saved-with-the-part).

When it finishes, Claude Code is asked to call `record_response` with its final message, the same
text it shows you, ending with a **Problems met** section: anything it did differently from what
you asked, any workaround, any call WarpCad refused, any check that failed, and how it dealt with
each. WarpCad saves that reply under your request. Open the **Prompts** view and expand the
request, and the reply is under it, so you, or whoever you send the file to, can read what was asked and
what came back.

- **One request, one call.** A long request goes in one `record_prompt` call, in full, up to 20,000
  characters. Claude is not meant to split it across calls. Past 20,000 characters the text is cut.
- **A write's `request` records the prompt too.** If Claude skipped `record_prompt` but passed your
  words as `request` on a write, WarpCad saves them as the prompt with the first change that lands,
  and links every later write with the same words to it. A different `request` starts a second
  prompt (and a second **Undo AI turn**). A question that changes nothing leaves no prompt behind.
  `record_prompt` is still the better path: it keeps a long request whole and records it before any
  write.
- **The first write says a reply is owed.** Its result carries one fixed line, `replyOwed`, telling
  Claude to call `record_response` with its final message when the request is done. It appears once
  per request, and again in `describe_scene` and `get_publish_readiness` while the latest request
  has no reply. Nothing else can record the reply: the server cannot see the conversation.
- **It refuses without a request.** If there is no request recorded yet (no `record_prompt`, and no
  write has passed a `request`), `record_response` writes nothing and tells Claude to record the
  request first.
- **A second call adds to the reply** rather than replacing it. At most 20,000 characters are
  kept; Claude is told if its reply was cut.
- **The reply is text, never a command.** WarpCad shows it as plain text, and a model only ever
  gets it as project data, the same as your request.

**Example.** Ask Claude Code for *a 140 × 250 mm fan duct, 1.6 mm walls*. When it is done, open
the file in WarpCad and select the duct. Under the request is Claude's answer, for example
*Built the fan duct: 140 × 250 mm outside…* followed by *Problems met*. To add a reply to a project
saved before this existed, open the **Prompts** view, expand the request, tap **Add reply…** in its row,
paste the text, and tap **Add**
(see [The reply is saved with your request](ai-partner.md#the-reply-is-saved-with-your-request)).

## What the file holds

The file is plain NDJSON: one line per step, exactly as the server appended it, and — only once
something has been edited — one last `project-state` line. That line carries what was hidden,
rolled back or noted, and a `merge` section: a small record of which copy wrote each step and
when, and which steps were deleted. The server keeps every part of it that a call did not touch,
and writes its own steps as one copy that is always later than anything it read, so a file you
edit through Claude and the same file you edit in the app are merged by the app (see
[Working on a project you have open](#working-on-a-project-you-have-open)). A file that has never been edited has no such line, and one that is opened and saved
unchanged keeps its bytes.

## When something goes wrong

Every message names the file and says that nothing was written to it.

- **Can't open bracket.warpcad: line 4 is not valid JSON — this is not a WarpCad project file.**
  The file was cut off or edited by hand. The server refuses it, and so would the app. Restore a
  good copy (your autosave, or a copy in a [GitHub repository](save-load.md)).
- **Can't open bracket.warpcad: This project was saved by a newer WarpCad. Update the app to open
  it. The file was not changed.** Update your WarpCad checkout (`git pull`, then `npm install`
  and `npm run mcp:install`).
- **Another WarpCad MCP server (process 1234) is writing bracket.warpcad…** Another server was in
  the middle of a write for more than ten seconds. Try again. A lock left behind by a server that
  crashed is cleared automatically.
- **bracket.warpcad changed on disk while this call ran.** The app or another program kept saving
  the file during that change, three times in a row. Nothing was written; ask again. (A single
  save during a change is no problem: the server reads the file again and redoes the change on
  top of it.)

## Not yet

- **Projects in a GitHub repository.** The server works on a local file only. To use it with a
  project you keep in a repository, **Load from** it in the app, **Save** it as a file, run the
  server on that file, then open the file and **Save to** the repository.
- **Live editing of the hosted app from an MCP client.** [Live mode](#live-mode-an-mcp-agent-edits-the-project-you-have-open)
  works under `npm run dev`, and under `npm run preview` from a build made with `VITE_LIVE_BRIDGE=1`.
  A hosted copy (the default build) has no live endpoint; a helper that lets Claude Code reach it is
  planned separately. An agent that runs in the browser can already drive a hosted copy over
  [WebMCP](webmcp.md).

## Next: how to write the prompt

The same tools are listed, with their parameters and an example call each, in
[Prompting an agent to design a part](agent-prompting.md), together with the coordinates and units,
how variables and operations work, and a worked example.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

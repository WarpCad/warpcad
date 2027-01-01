# WarpCad

[![CI](https://github.com/WarpCad/warpcad/actions/workflows/ci.yml/badge.svg)](https://github.com/WarpCad/warpcad/actions/workflows/ci.yml)
[![Code: AGPL-3.0-or-later](https://img.shields.io/badge/code-AGPL--3.0--or--later-blue)](LICENSE)
[![Docs and prompts: CC BY-SA 4.0](https://img.shields.io/badge/docs%20%26%20prompts-CC%20BY--SA%204.0-lightgrey)](LICENSE-DOCS)

**A parametric CAD program that runs in a web page. Drag shapes in, combine them, cut them, and export them for printing.**

WarpCad is for people who make physical things: enclosures for a Raspberry Pi, brackets, gear
trains, 3D-printable parts. It keeps the part of CAD that matters here, which is solids you
combine and cut into a finished shape. Nothing has to be installed, because it runs in your
browser, and it works on a phone, a tablet or a laptop. Your model is a list of steps rather
than a lump of mesh, so you can go back to step 3, change a number, and watch everything after
it rebuild.

![WarpCad with a cube selected: the Library on the left, the 3D view with gizmo and dimension lines, the Operations toolbar, and the Inspector on the right](docs/screenshots/cube-selected.png)

![A 17 second tour: drag a Cube and a Cylinder in, press Subtract, nudge the result with the gizmo, and export an STL](docs/media/tour.gif)

New here? [Getting started in five minutes](docs/getting-started.md) walks through that tour step by step.

## Launch WarpCad

> **▶ [Open WarpCad at app.warpcad.com](https://app.warpcad.com)** · [Home page at warpcad.com](https://warpcad.com)
>
> It runs in your browser, so there is nothing to install. On a phone, tablet or computer you can
> add it to your home screen or dock as an app, and it keeps working offline after the first visit.
> To run your own copy, see [Run it yourself](#run-it-yourself).

## Why it exists

Most CAD tools make you choose between two ways of working:

- **Click-and-drag programs** are quick to start but awkward to repeat. Changing a hole size
  on part 7 of 12 means redoing the work by hand.
- **Code-based programs** (OpenSCAD, JSCAD) are precise and repeatable, but you can't see
  anything until you run the script, and you can't grab a part and nudge it.

WarpCad aims to give you both. You place and move parts by hand with real 3D handles. Every
action is also recorded as a numbered step, so the model stays editable and reproducible.
The same step list is what an AI assistant will read and write, so you and an AI partner
can work on the same part.

WarpCad is also a test of how to build a whole application with AI tools on a modest budget
(the Claude Pro plan), as a follow-on to the author's
[PiPiece](https://johnwebbcole.gitlab.io/pipiece-ui) project. The
[story below](#where-warpcad-came-from) covers what that has taken, including the two attempts
that failed.

A few rules shape the design:

| Principle | What it means in practice |
|---|---|
| **Place things by dragging** | Nothing appears at a hidden origin. You drag a shape out of the Library, a ghost preview follows your pointer, and it lands where you drop it. |
| **Buttons say what they need** | Union, Subtract and Intersect stay greyed out until you've selected two shapes, so the toolbar never offers something that can't work. |
| **History is the document** | Every step is kept. You can inspect, retune, switch off, reorder or branch from any past step. Meshes are never saved. They are rebuilt from the steps. |
| **Phones are a target, not an afterthought** | Orbit, pan and zoom have on-screen buttons, and the panels collapse into sheets at phone width. |
| **Every control is documented** | A feature is not finished until it has a docs page with a worked example and generated pictures. |

## What it looks like

Drag any shape out of the Library into the 3D view. A snap guide appears when the new shape
lines up with one you've already placed.

![Dragging a cube out of the Library and dropping it in the 3D view](docs/media/primitive-drag-cube.gif)
![Dragging two shapes into the scene; snap guides show them lining up](docs/media/placement-snap-guides.gif)

The basic solids, ready-made fasteners, kit parts, real Raspberry Pi boards and accessories,
and a 3D text label are all in the Library:

![A row of the basic solids: cube, cylinder, cone, hexagon, triangle, tube and sphere](docs/screenshots/primitive-gallery.png)

Moving around has its own on-screen controls, so a phone doesn't need a keyboard. There is an
orbit/pan/zoom pad, plus an view cube you can tap to snap to a standard view.

| Orbit | Pan | Zoom |
|---|---|---|
| ![Orbiting the view](docs/media/nav-orbit.gif) | ![Panning the view](docs/media/nav-pan.gif) | ![Zooming the view](docs/media/nav-zoom.gif) |

![Clicking the view cube to snap the camera to a standard view](docs/media/orientation-gizmo-snap.gif)

The grid shows minor lines every 10 mm and major lines every 50 mm, with a scale bar, so you can
read real sizes off it without opening a panel.

![The grid with minor and major lines and the scale readout](docs/screenshots/grid-major-minor.png)

## What works today

Everything below is built, tested against the running app, and documented. Select a row's
link for the page that explains it, with a step-by-step example.

| Area | What you can do | Docs |
|---|---|---|
| **Placing shapes** | Drag Cube, Cylinder, Cone, Hexagon, Triangle, Tube, Sphere and 3D Text into the scene, with snap guides against what's already there | [Placing a shape](docs/primitive-placement.md) |
| **Real parts** | Bolts and screws, nuts, washers, bearings, Board, Board Frame and Anchor blocks, and real Raspberry Pi boards and accessories, descended from the author's `jscad-hardware` and `jscad-raspberrypi` libraries | [Hardware, kit parts and Raspberry Pi parts](docs/hardware-library.md) |
| **Gears** | Spur, helical, herringbone, ring, rack, bevel, worm and planetary gears, and meshed pairs, with shaft and hub options | [Gears](docs/gears.md) |
| **Threads** | A printed threaded rod, a cutter that taps a thread into your own part, a nut and a matching pair | [Threads](docs/threads.md) |
| **Hinges** | Print-in-place or bolted butt hinges and clevis pivots, or hinge two shapes together in one step | [Hinges](docs/hinges.md) |
| **Importing** | Bring an STL or 3MF model into the project, then move, measure, combine and cut it like any other shape | [Importing a model file](docs/import.md) |
| **Selecting and sizing** | Click to select, move and rotate with 3D gizmos, read dimension lines, and edit exact values in the Inspector. The Inspector can also reach shapes buried inside others | [Selection and the Inspector](docs/selection-and-inspector.md) |
| **Combining** | Union, Subtract and Intersect, plus Group to keep shapes together without merging them | [Booleans](docs/booleans.md), [Groups](docs/groups.md) |
| **Precise placement** | Align moves one shape to an exact position against another, or onto the grid's origin | [Align](docs/snap-align.md) |
| **Shaping** | Fillet and Chamfer a face's rim, Enlarge, Fit to an exact size, Bisect into two parts (including at an angle), Mirror across a plane | [Fillet and Chamfer](docs/fillet-chamfer.md), [Resize and Bisect](docs/resize-bisect.md), [Mirror](docs/mirror.md) |
| **Checking fit** | Parts that collide turn red as you move them; **Overlap** and the **Tilt test** show where they hit; see-through and **Section** let you look inside | [Checking that parts fit](docs/checking-fit.md) |
| **Sketches** | A Sketch is a Library item. Draw lines, rectangles, circles and polygons, mark each Solid or Hole, stack slices, and turn the result into a solid by Linear, Revolve, Helical, Outline or Loft | [Sketch primitives](docs/sketch-mode.md) |
| **Tracing a photo** | Load a photo onto a sketch's slice, set its real scale from a ruler in the photo, and trace over it. The photo is re-saved from its pixels alone, so its location data never travels with the project | [Tracing a photo](docs/sketch-tracing.md) |
| **History** | A step list for the whole model: look at any past step, change its numbers, switch it off, reorder, or branch from it | [History](docs/timeline.md) |
| **Undo and redo** | Ctrl/Cmd+Z that never undoes someone else's change | [Undo and redo](docs/undo-redo.md) |
| **Saving** | Autosave, save or open a file, or keep a copy in a GitHub repository, a gist or a GitLab snippet | [Save and load](docs/save-load.md) |
| **Sharing** | Send a whole project as a link; the other person can look at it and make their own copy, with nothing to install and no account | [Sharing a project by link](docs/sharing.md) |
| **Variables** | Name a value once (`wall = 2`) and bind any field of any part to it; change it and everything that uses it rebuilds in one undoable step | [Variables](docs/variables.md) |
| **My parts** | Save a group you built to the Library and drag it into any project like a built-in part | [Saving your own parts](docs/user-library.md) |
| **Printing big parts** | Set your printer's bed size, Split a part that doesn't fit with a matching joint, and export every piece laid flat | [Printing a part bigger than your printer](docs/print-prep.md) |
| **The Assistant** | Chat with an AI partner about your model using your own Anthropic key, straight from the browser. Its changes land as one step you can take back with **Undo AI turn** | [The Assistant](docs/ai-partner.md), [Design intent](docs/design-intent.md) |
| **Claude Code (MCP)** | Let Claude Code read a project file and add steps to it with the Assistant's tools, or, when you run WarpCad yourself, edit the project open in your browser; changes arrive in History marked *via mcp*, with the request that made them | [Driving WarpCad from Claude Code](docs/mcp.md) |
| **Browser agents** | An agent running inside a browser that supports WebMCP gets the same tools, with no key or helper program | [Browser agents (WebMCP)](docs/webmcp.md) |
| **Merging** | Bring two copies of a project back together, say one edited on a phone and one on a laptop, without replacing either | [Merging two copies](docs/merging.md) |
| **Help** | Every page here is also inside the app, opens offline, and each tool's **?** jumps straight to its section | [Using the built-in help](docs/help.md) |
| **Exporting** | STL, OBJ, glTF and 3MF (with each part's colour) for the whole scene or just your selection, at a resolution you choose | [Export](docs/export.md), [Resolution](docs/resolution.md) |
| **Bill of materials** | A running tally of the bolts, nuts, boards and parts you've placed, by size | [Bill of materials](docs/bill-of-materials.md) |
| **Navigation** | Orbit, pan, zoom, view cube, touch gestures | [Moving around the 3D view](docs/viewport-navigation.md) |
| **Phones and tablets** | Every tool works by touch; panels become sheets at phone width | [Using WarpCad on a phone or tablet](docs/mobile.md) |
| **Appearance** | Dark, light or follow the system, and six whole styles | [Appearance](docs/appearance.md) |

The complete list of pages is in [docs/README.md](docs/README.md).

## What's coming

The open work in [TODO/ROADMAP.md](TODO/ROADMAP.md), as of 2026-12-18. Gears, threads, hinges and
the other areas in the table above have shipped.

| Area | What it would deliver | Status |
|---|---|---|
| **Native apps** (M19) | WarpCad installed on iPhone, iPad, Mac, Android and Windows | 🔶 Not in any app store yet; you can [build them yourself](docs/native-apps.md). Signing and store releases are on hold |
| **After the first app release** (M19, 1.1) | Scanning an object with an iPad Pro's LiDAR into **My parts**, and share links that open in the installed app | ⬜ Planned |
| **Project file** (M15) | Keeping a much-edited file small, bringing another project's parts into this one, and fewer "try again" refusals when an agent and you edit at once (merging two copies already works) | ⬜ Planned |
| **Claude Code and the hosted app** (M15) | An MCP client on your computer editing the tab open at `app.warpcad.com`. Today that needs WarpCad run on your own computer with `npm start`, or the Mac app; a [browser agent](docs/webmcp.md) can already drive the hosted app | ⬜ Planned, not started |
| **Kernel upgrade** | Moving the geometry kernel from `@jscad/modeling` 2.x to the 3.x release line | ⏸️ Deferred, no date |
| **STEP files** | Reading STEP directly. For now, [convert them first](docs/import.md) | ⏸️ Deferred, no date |

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'lineColor': '#8b949e', 'fontSize': '15px'}}}%%
flowchart LR
    A["You: drag, click, type"] --> B["Step list<br/>(the document)"]
    AI["AI partner<br/>(Assistant, Claude Code)"] --> B
    B --> C["Geometry worker<br/>@jscad/modeling"]
    C --> D["Meshes<br/>(rebuilt, never saved)"]
    D --> E["3D view<br/>three.js"]
    B --> F["Save: browser, file, GitHub"]
    D --> G["Export: STL, OBJ, glTF, 3MF"]

    classDef input fill:#1f6feb,stroke:#0b3d91,stroke-width:2px,color:#ffffff
    classDef doc fill:#8250df,stroke:#4c2889,stroke-width:2px,color:#ffffff
    classDef work fill:#1a7f37,stroke:#0f4d22,stroke-width:2px,color:#ffffff
    classDef out fill:#bc4c00,stroke:#7a3000,stroke-width:2px,color:#ffffff
    class A,AI input
    class B doc
    class C,D work
    class E,F,G out
```

## Where WarpCad came from

![A montage of models built with JSCAD v1 over the years: a Raspberry Pi parts library, a rabbet box, a spur gear, bolts and washers, Pi cases, a light clamp, a K-cup dispenser and a Bahtinov mask.](docs/images/jscad1-montage.jpg)

WarpCad has two roots. The first is about ten years of designing parts in code with JSCAD v1.
The author's first helper library, `jscad-utils`, appeared in February 2016 to make JSCAD scripts
less repetitive. `jscad-raspberrypi` followed in July 2016, with accurate Raspberry Pi boards and
cases, and `jscad-hardware` in March 2017, with bolts, nuts, washers and bearings. A desktop
app, `jscad-desktop`, was started in December 2017 and deprecated by April 2018. `jscad-gears`
came in December 2018, and in December 2022 the author was experimenting with the JSCAD 2
renderer. The work was always the same: write a script, reload, look at the result, change a
number, repeat. It produced real enclosures, gear trains and clamps, and it was slow whenever the
shape you wanted to change was one you could already see on screen. WarpCad is the CAD that
works the way those scripts do, without the reload.
The tables and fixtures ported from those libraries are listed, with their provenance, under
[Ported code and data](LICENSING.md#ported-code-and-data).

The second root is about learning to build whole applications with AI tools, not only parts.
Earlier in 2026 the author built [PiPiece](https://johnwebbcole.gitlab.io/pipiece-ui), a
Raspberry Pi camera controller with a Vue touchscreen UI (451 commits and counting), mostly with
Claude Code. That project is where the working method came from. An AI told the author two
misaligned buttons were fixed, twice, when they weren't, and the cure turned out to be writing
down how the author works as slash-command files: ask clarifying questions first, write tests
first, keep one finding per TODO file, and tag each with the cheapest model that can do it. The
write-ups are [Your AI Doesn't Know How You Work](https://johnwebbcole.gitlab.io/articles/ai-workflows),
[A Side Effect I Didn't Expect](https://johnwebbcole.gitlab.io/articles/ai-workflows-part2) and
[Out of Claude Time? Write It Down.](https://johnwebbcole.gitlab.io/articles/todo-backlog). WarpCad
is the harder test of that method. A camera controller's screen is a few buttons. A 3D viewport
with gizmos, selection rules and a geometry kernel is a place where "the tests pass" and "a
person can use it" can be a long way apart. It is also being built on the Claude **Pro** plan,
with its five-hour session window and weekly cap, and that has turned out to be difficult. A big
build doesn't fit the windows, a cold session has to be able to resume without being re-briefed,
and a loop that keeps firing on a schedule burns the weekly budget without noticing. Making the
process work inside those limits is part of what this project is for, so its failures are
recorded here along with its features.

The first attempt at a browser CAD started on 28 August 2026, from a single prompt asking for
Vue, a CRDT, CSG and a PWA, plus "ask a lot of questions". It was shelved two days later, after 38
commits and 33 of 44 planned tasks. Every component worked in isolation, but nobody had
assembled them. The editor screen still showed placeholder text left from its first scaffold, the
whole 2D-to-3D sketch pipeline could not be reached from the running app, and the boolean
operations menu was a flat list of every feature type, including Union, with no way to say which
two shapes it applied to. Most of its end-to-end tests drove Storybook rather than the real app,
so "the tests pass" never meant "a person can use it". It also ran its task loop on a fixed
two-hour timer and used roughly half a week of the plan's tokens in two days. The full story is in
[PREVIOUS-ATTEMPT.md](PREVIOUS-ATTEMPT.md).

The second attempt began on 30 August and fixed exactly those problems: the app was assembled
early, every control needed a spec for its trigger and feedback, and a recurring audit checked
that everything was reachable. It was stopped on 5 September after 231 commits and 57 finished
tasks, and it failed in a harder way. The author's note was that adding an item overwrote the
previous one, the scene was too dark to see, sketch mode never opened, and dragging in the
viewport just rotated the grid. Two of those had been fixed days before and had quietly come
back. The checklist of things to verify had grown to about 2,000 lines no human could work
through, and passing tests proved the code matched its own test script, not that a person could
use it. The loop that paced the work against the Pro plan's limits estimated its own token use
and was off by between 1.2x and 40x, so it had to be re-tuned by hand twice in three days. See
[SECOND-ATTEMPT.md](SECOND-ATTEMPT.md).

This third attempt started on 5 September, and its process is built from both failures.
[TODO/ACCEPTANCE.md](TODO/ACCEPTANCE.md) holds a small fixed set of use cases, such as "add a
cube and a sphere and subtract one from the other", that are re-driven by hand in the running
app, not just replayed from a script. Every control must be reachable from the real app, run
on phone, tablet and laptop sizes, and have documentation before it counts as done. The backlog
runner now does a small fixed batch of tasks and then stops to ask whether to continue, instead
of guessing at a budget it can't read. It's the first attempt where a box dragged out of the
Library lands where it's dropped, and the whole account is in
[Third Time's the Charm](https://johnwebbcole.gitlab.io/articles/third-times-the-charm).
The app is usable, if only just, and getting it there on a Pro plan is the real story.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '15px', 'cScale0': '#1f6feb', 'cScale1': '#8250df', 'cScale2': '#1a7f37', 'cScale3': '#bc4c00', 'cScale4': '#cf222e', 'cScaleLabel0': '#ffffff', 'cScaleLabel1': '#ffffff', 'cScaleLabel2': '#ffffff', 'cScaleLabel3': '#ffffff', 'cScaleLabel4': '#ffffff'}}}%%
timeline
    2016 : jscad-utils (Feb)
         : jscad-raspberrypi (Jul)
    2017 : jscad-hardware (Mar)
         : jscad-desktop started (Dec)
    2018 : jscad-desktop deprecated (Apr)
         : jscad-gears (Dec)
    2022 : JSCAD 2 renderer experiments (Dec)
    2026 : PiPiece and the Claude Code skill files (from Feb)
         : WarpCad attempt 1, 28-30 Aug, shelved
         : Attempt 2, 30 Aug to 5 Sep, shelved
         : Attempt 3 starts 5 Sep
         : Initial version published at app.warpcad.com (17 Oct)
```

## Documentation

- **[User documentation](docs/README.md)**: how to use each feature, with pictures and GIFs.
- **[Roadmap](TODO/ROADMAP.md)** and **[acceptance scenarios](TODO/ACCEPTANCE.md)**: what's planned and how it's checked.
- **[Design decisions](docs/decisions/)**: why `@jscad/modeling`, three.js and no CRDT, with the options that lost and why.
- **[Project brief (CLAUDE.md)](CLAUDE.md)** and [Initial design.md](Initial%20design.md): the rules the project is built under.
- [PREVIOUS-ATTEMPT.md](PREVIOUS-ATTEMPT.md) and [SECOND-ATTEMPT.md](SECOND-ATTEMPT.md): the retrospectives.

The pictures in the docs are generated by Playwright specs in `e2e/docs/` (`npm run docs:media`)
and checked by `e2e/docs-media.spec.js`, so they stay in step with the app.

## Run it yourself

You don't need this to use WarpCad: the hosted app is at [app.warpcad.com](https://app.warpcad.com).
Run your own copy to work on the code, or to use the live link to Claude Code, which needs
`npm start` on the same computer. [Run it yourself](docs/run-it-yourself.md) has the full page:
updating, and how your copy differs from the hosted app.

Requires Node 24+ and [Git LFS](https://git-lfs.com) (the animated help pictures are stored
there). Install Git LFS and run `git lfs install` once per machine **before** you clone;
without it the Help pages show broken GIFs.

```
git clone https://github.com/WarpCad/warpcad.git
cd warpcad
npm install
npm run mcp:install   # MCP server dependencies, needed to build (npm install also runs this)
npm start
```

`npm start` builds the app and serves it at `http://127.0.0.1:5183`, with the live link to Claude Code
ready: open it and follow the **Connect an agent** card in the Assistant. For development with hot
reload use `npm run dev`, which serves the same port (a dedicated, strict port; see `vite.config.js`).

### Test

```
npm run typecheck          # vue-tsc --noEmit
npm run test:unit          # Vitest, a single pass
npm run test:e2e:headless  # Playwright, against a real running app
npm test                   # all three, in order, single-pass
```

### Other commands

```
npm run storybook      # component workshop
npm run build          # production build
npm run preview        # serve the production build locally
npm run docs:media     # regenerate every docs screenshot and GIF
```

## Built with

Vue 3, Vite and Vitest for the app. [three.js](https://threejs.org) draws the 3D view, and
[`@jscad/modeling`](https://github.com/jscad/OpenJSCAD.org) (JSCAD V3) does the solid geometry in a web worker, so the page
never freezes while a boolean runs. Playwright tests the running app and produces the
documentation pictures.

## License

WarpCad is copyleft. The code is [AGPL-3.0-or-later](LICENSE); the prompts, TODO specs,
slash commands and docs that were used to build it are [CC BY-SA 4.0](LICENSE-DOCS). If you
modify or build on either and share the result, you share it under the same terms. See
[LICENSING.md](LICENSING.md) for the path-by-path map and [CONTRIBUTING.md](CONTRIBUTING.md)
for the sign-off every contribution needs. Product and service names used in WarpCad belong to their
owners and imply no affiliation or endorsement; see
[Trademarks and names](LICENSING.md#trademarks-and-names). The running app links to this repository from the
bottom of every Help page.

Contributions are accepted under a [contributor licence agreement](CLA.md) as well as the DCO, so the owner can also distribute an App Store build; see [the dual-licensing note](docs/decisions/app-store-licensing.md).

Found a security problem? Please report it privately; see [SECURITY.md](SECURITY.md).
Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

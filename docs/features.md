# What WarpCad can do

One short section for each part of WarpCad, with a link to the page that explains it. To try it
first, start with [Getting started in five minutes](getting-started.md).

## Shapes and placement

Drag a Cube, Cylinder, Sphere, another basic solid or a line of 3D Text from the Library into the
3D view, with a mouse or a finger. Select it to move or turn it with the gizmo, and type exact sizes
in the Inspector.

![Basic solids in a row on the grid: a cube, a cylinder, a hexagon, a triangle and two tubes.](./screenshots/primitive-gallery.png)

[Placing a shape](primitive-placement.md)

## Hardware and Raspberry Pi parts

The Library has bolts, screws, nuts, washers and bearings, board and anchor blocks, and phones at
their sizes. It also has Raspberry Pi boards and accessories, so you can design a case around the
real board.

![A Raspberry Pi board placed in the 3D view, with its ports, header and chips.](./screenshots/rpi-board-placed.png)

[Hardware, kit parts and Raspberry Pi parts](hardware-library.md)

## Gears

Place spur, helical, ring, bevel and worm gears, racks, planetary sets and pairs that are already
meshed. Set the teeth, module, shaft and hub in the Inspector and the gear rebuilds where it stands.

![Two meshed spur gears of different sizes lying flat on the grid.](./screenshots/features-gears.png)

[Gears](gears.md)

## Threads

Place a printed threaded rod, a nut, or a cutter that taps a thread into your own part. Pick the
size, pitch, hand and clearance in the Inspector.

![A threaded rod standing beside its matching see-through thread cutter.](./screenshots/features-threads.png)

[Threads](threads.md)

## Hinges

Place a butt hinge or a clevis pivot, printed already assembled or held by a bolt you buy. The Pose
field turns one half so you can see what it clears.

![A butt hinge lying flat on the grid, its two leaves joined by alternating knuckles.](./screenshots/features-hinges.png)

[Hinges](hinges.md)

## Combining shapes

Union merges shapes, Subtract cuts one out of another and Intersect keeps only what they share.
Group, Align, Mirror, Fillet and Chamfer are on the same toolbar.

![A blue block with a round hole cut through it by Subtract.](./screenshots/boolean-result.png)

[Combining shapes: Union, Subtract and Intersect](booleans.md)

## Sketches and photo tracing

Draw lines, rectangles, circles and polygons on a flat plane, then extrude, revolve or loft them
into a solid. To copy a broken part, put a photo of it under the sketch, set its scale from a ruler
and trace it.

![A sketch over a photo of an L-shaped bracket and a ruler, with the traced outline and its two holes.](./screenshots/sketch-trace-auto.png)

[Sketch primitives](sketch-mode.md) · [Tracing a photo](sketch-tracing.md)

## Variables

Name a value once, such as a wall thickness or a Raspberry Pi model, and link any field to it.
Change the variable and everything that uses it rebuilds.

![The Variables panel with one variable, Pi model, set to Pi 4 and used by 2 fields.](./screenshots/variables-panel.png)

[Variables](variables.md)

## History

Every change is a step you can return to, edit, switch off or reorder, and the later steps rebuild.
Nothing in the History panel deletes a step.

![The History panel listing the steps of a model: a cylinder placed, a subtract, a mirror and a colour change.](./screenshots/timeline-panel.png)

[The History panel](timeline.md) · [Undo and redo](undo-redo.md)

## Checking the fit

Overlap shows in red where parts hit, and the Tilt test rocks a part into place to see what it
catches. You can also make a case see-through or cut the view open with Section.

![A Raspberry Pi board with a cube overlapping its network port, the shared space drawn in red.](./screenshots/checking-fit-overlap.png)

[Checking that parts fit](checking-fit.md)

## Printing

Export STL, OBJ, glTF, or a 3MF that keeps each part's colour, and split a part that is too big for your printer into pieces with pins or
a tongue and groove. You can also import an STL or 3MF and change it.

![The Split panel cutting a long tray into two pieces that each fit the printer.](./screenshots/3d-printing-split.png)

[3D printing: from model to slicer](3d-printing.md) · [Importing a model file](import.md)

## Sharing

Send the whole project as a link, and the other person sees the model with nothing to install and
no account. A project too big for a link can be published as a GitHub gist.

![A shared model open on a phone, with a button to make your own copy to edit.](./screenshots/shared-view.png)

[Sharing a project by link](sharing.md)

## AI partners

Ask the built-in Assistant for a part using your own Anthropic API key, or connect Claude Code,
another MCP client or a browser agent. Every route uses the same modelling tools, and its changes
are steps in your History.

![The Assistant panel adding standoffs to a model, step by step, beside the 3D view.](./screenshots/ai-watch.png)

[Connect an AI agent: which way in?](connect-an-agent.md)

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

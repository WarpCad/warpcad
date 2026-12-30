# What's new

What each release lets you do, newest first. The web app [updates itself](help.md#updating-warpcad). Every change, fixes included, is in the
[full changelog](https://github.com/WarpCad/warpcad/blob/main/CHANGELOG.md).

## 1.38.0 (30 December 2026)

- Capture_view draws analyse_hull's waterline
- Lighten_part and Analyse -> Lighten land editable pockets
- Hold the topology optimiser to straight-through cuts
- Lighten cuts a bracket along two axes
- Trace a cut layout into a sketch of pockets
- Add Lighten to the Analyse section
- Add Wing loads to the Analyse section
- Ask which way a lightened part prints
- Compress exported 3MF files
- Export a 3MF that keeps each part's colour
- Add Use the mesh now to end Lighten's pocket search

Also 85 fixes.

## 1.37.0 (24 December 2026)

- Analyse_tipping, the angle a standing part tips over at
- Add Stress analysis with progress and Stop
- An Analyse section in the Inspector, starting with Will it tip?
- Strength check in the Analyse section
- Where does it float? in the Analyse section

## 1.36.0 (23 December 2026)

- Analyse_frame splits a load between legs, struts and rails
- Analyse_hull gives a model boat's waterline, stability and speed
- Analyse_stress runs a full stress or vibration analysis of a body from the Assistant
- Analyse_wing gives a model wing's lift and what the spar carries
- Capture_view draws a strength check's marker for agents without a viewport
- Check_strength reports where a body breaks, by hand formula, with assumptions
- Lighten_part makes a body lighter while it still carries its loads
- List_print_materials, so the Assistant quotes sourced strength figures
- Creep allowable and fatigue-life band for printed parts, each a range with its source
- Frame solver, beams and truss bars joined at nodes, with loads, reactions and buckling margins
- Hand strength formulas for printed parts, with worked examples
- Hydrostatic float position, righting arm and rough hull resistance
- Linear static stress solver for a whole voxel body, with the stress across the print layers
- Measure a body's mass properties and a section's properties
- Natural frequencies and mode shapes of a voxel body, with point masses and rigid-body modes
- SIMP topology optimisation for printing, with an overhang filter and a watertight mesh result
- Sourced material and print model for PLA and PETG, with orientation and infill
- Sparse CSR matrices and a Jacobi conjugate-gradient solver in typed arrays
- Steady heat conduction through a voxel body, with the region above the softening temperature
- Vortex-lattice solver for a model wing's lift and bending loads
- Voxel mesh of a watertight body, with node numbering and surface-node lookups
- Colour a body by an analysis result, with a legend
- Printable test coupons, break procedure and strength script
- Strength check card in the Assistant, with a marker on the critical point

Also 4 fixes.

## 1.35.0 (22 December 2026)

- Offer WarpCad for .warpcad and .ndjson files on Android
- Offer WarpCad for .warpcad files in Finder and File Explorer
- Collapse the navigation controls to one popup icon below the labelled Library
- Collapse the Operations toolbar to group launchers on phones and narrow panes
- The Section button joins the navigation controls

Also 18 fixes.

## 1.34.0 (21 December 2026)

- Claim backlog tasks through files
- Create isolated lanes for backlog agents
- Find the agents workspace and identify processes
- Land lane work on main one task at a time
- Land website and step23mf tasks
- Pick the next unclaimed backlog task
- Queue heavy npm scripts for the slot
- Read the website's and step23mf's backlogs
- Run one heavy job at a time
- Start lanes in auto mode with Remote Control by default
- Write lane.sh to start an agent in a lane
- Tell new failures from known ones
- Open a pasted WarpCad link from the File menu

Also 55 fixes.

## 1.33.0 (14 December 2026)

You can now see inside a model with [Section](checking-fit.md#cut-the-model-open), find where parts
hit with [**Overlap**](checking-fit.md#find-where-parts-hit) and the
[**Tilt test**](checking-fit.md#check-a-part-that-tilts-into-place), and see collisions in red
[while you move a part](checking-fit.md#see-collisions-while-you-move-a-part). A rotation can
[follow a variable](variables.md#turning-a-shape-by-a-variable), a gist can
[carry STL files](sharing.md#include-stl-files-in-a-gist), a cut that
[leaves a thin skin](booleans.md#a-note-when-a-cut-leaves-a-thin-skin) says so, and the Mac app, not
yet in the App Store, can [connect Claude desktop](other-mcp-clients.md).

## 1.32.0 (6 December 2026)

You can now make a body or part [see-through](checking-fit.md#see-through-a-case) with the
**Opacity** slider. An [AI partner](connect-an-agent.md) can find overlaps, test a tilt and set
colours, and one `npm start` serves WarpCad to an [agent on your own computer](mcp.md).

## 1.31.0 (6 December 2026)

You can now [save a project as a GitLab snippet](sharing.md#save-a-project-as-a-gitlab-snippet). A
project opened from a gist link has [**View on GitHub**](sharing.md#if-someone-sent-you-a-gist-link)
to go back to that gist.

## 1.30.0 (4 December 2026)

Nothing new to use. The [load times](privacy.md#load-times) WarpCad reports now name the browser
engine.

## 1.29.0 (4 December 2026)

You can now [hinge two selected bodies in one step](hinges.md#example-3-hinge-two-shapes-together-in-one-step)
with **Hinge between**, and [download STL files from a shared link](sharing.md#download-parts-to-3d-print)
without making a copy first. Hinges, threads and gears got fixes so they export and print cleanly.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: The Analyse panel can cover the marker Show on part just drew
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found landing ui-211)
depends: [ui-211]
status: done
---

**Shipped 2026-12-24: the fold, for every Analyse kind and at every width.** While a marker or colours are on the part,
the panel folds to its title row and its buttons (**See the figures**, **Hide marker** or **Hide colours**, **Tilt it**,
**Done**); **See the part** folds it again. From tablet width up the folded panel is a 200 px column with the buttons
stacked; on a phone it stays a strip along the bottom. It replaces the two phone-only folds (`ui-209`'s and `ui-211`'s
title row) and Lighten's `ui-210` tuck with one.

**Why fold and not frame.** Stress colours never move the camera, so framing would not have helped them; framing into the
free part of the view needs an off-centre view that an orbit would then swing around; and the free part is a narrow strip
on a tablet and about 200 px on a phone. Folding leaves the camera where the person put it. A wide, short folded strip was
tried first and still covered the *16.3 MPa* label at 1440 × 900 when the Operations toolbar ran to three rows, which is
why it is a column. The panel does not measure where the marker is, so a person who orbits or pans can move the marker
under it, as with any panel.

Found while driving it: on a phone the panel covers the navigation toggle, folded or not, as before this task
(`TODO/done/ui-215-phone-nav-toggle-under-the-analysis-panel.md`).

## Problem

**Show on part** in the Analyse panel draws its ring under the panel when the panel is large or the point is low on the part.
Seen landing `ui-211` with **Wing loads**: at 820 × 1180 with a spar chosen the ring is wholly behind the panel, and at
1440 × 900 the "Wing root" label is cut off at the panel's right edge. The button changes to **Hide marker** and nothing
else is seen. `ui-211` folds the sheet for its own marker at phone width only, as `ui-209` does for stress colours. The
**Strength check**, **Where does it float?** and **Will it tip?** panels share the sheet and do not fold at any width.

## Affected files

- `src/components/viewport/AnalysisPanel.vue`, or the camera framing behind `src/stores/analysisMarker.js`

## Proposed fix

Choose one for every Analyse kind: fold the sheet to its title row while a marker or colours are shown, at every width where
the panel reaches the framed body; or frame the body into the part of the view the panel leaves free.

## Effort

M

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js`: after **Show on part**, the marker's box does not overlap the panel's, at all
  three viewports, for Strength check and Wing loads.
- **Acceptance scenarios this could break:** 38, 40, 7.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

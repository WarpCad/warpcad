---
title: The Analyse panel can cover the marker Show on part just drew
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found landing ui-211)
depends: [ui-211]
status: open
---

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

---
title: Show on part leaves the marker behind the Assistant sheet at phone and tablet width
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by ai-082)
depends: []
status: done
---

**Shipped 2026-12-25.** `frameBounds` takes a covered fraction and a point: it fits the body to the uncovered part of the view and moves the target so the body's centre lands in the middle of it. `Viewport.vue` reads the covered height from a hidden element sized by `--layout-viewport-bottom-inset`, two frames after **Show on part**, so a sheet that drops to Half or folds is measured at its new height. The **Analyse** panel's **Show on part** uses the same framing; it was already clear of the marker before, and the body now sits higher above it. Laptop and the Overlap check are unchanged. The words in `docs/strength-checks.md` needed no change. Orbiting afterwards turns about a point below the body's centre (OWNER.md Q314).

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ui: Show on part leaves the marker behind the Assistant sheet at phone and tablet width"):

> Found by `ai-082` driving scenario 38. **Show on part** on a strength-check card frames the body about its centre
> (`orbit.frameBounds`, `src/components/viewport/Viewport.vue` watch on `analysisMarker.frameRevision`) without allowing for
> the Assistant sheet, which covers the lower half of the viewport at Half. For a short bar the marker lands just above
> the sheet (scenario 35's bar: marker bottom at y 392, the sheet's top at 422 on chromium-phone), but for a tall body
> whose marker is low (a 500 mm spar standing along Z, marker at its root) it is behind the sheet: the marker box is at y 553
> on chromium-phone (sheet top 422) and y 761 on webkit-tablet (sheet top 755). Fold shows it. Repro: scenario 38 steps 1 to 3
> at 390x844. Fix idea: frame into the part of the viewport the sheet leaves, and make sure the marker point is inside it.

## Affected files

- `src/components/viewport/Viewport.vue` (the watch on `analysisMarker.frameRevision`, which passes the whole viewport's aspect)
- `src/render/camera.js` (`frameBounds`) and `src/render/camera.spec.js`
- `src/stores/analysisMarker.js`, which holds both the bounds and the marker's point
- `src/views/AppView.vue` holds the sheet's height as `--layout-viewport-bottom-inset` (read, probably not changed)

## Proposed fix

Frame into the part of the viewport the sheet leaves: work out the fit from the uncovered height, and move the target so the
body's centre lands in the middle of that part. Then check that the marker's point projects inside it, and pull back or shift
if it does not. The covered height already exists as `--layout-viewport-bottom-inset`, but only in CSS; measuring the sheet
or reading that property are both open. Do not add a second copy of the heights in JavaScript.

`frameBounds` has other callers (the Overlap check in `Viewport.vue`): with no inset it must behave as it does now.
`ui-218` has the same cause and is checked against this fix. `ui-215` moves the navigation controls above the Analyse
panel, which covers the view in the same way; whether **Show on part** from that panel needs this too was not checked.

## Interaction model

- **Precondition:** a result card with a **Show on part** button, and the Assistant sheet open. **Trigger:** unchanged.
- **Feedback:** the body and the whole marker, ring and label, are in the uncovered part of the view.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is a phone and tablet fix. At laptop width the Assistant is a column and nothing changes.

## Documentation

- **Page:** `docs/strength-checks.md` already says the marker stays above the sheet; the fix makes that true. Change the
  words only if the behaviour ends up different. **Example:** the one there. **Media:** none expected.

## Effort

M

## Testing

- **Unit:** `camera.spec.js`: with a bottom inset, the eight corners of the bounds and a point at the bottom of a tall body
  project inside the uncovered part, at phone and tablet aspects; with no inset, the result is the one there is today.
- **E2E spec:** `e2e/ai-wing.e2e.js`, navigating to `/`: scenario 38 steps 1 to 3 with the 500 mm spar, then the marker's box
  is wholly above the sheet's top at Half.
- **Viewports and engines:** phone and tablet, with laptop as the no-change case; all three engines.
- **Acceptance scenarios this could break:** 7, 35, 37, 38, 39.
- **Closed findings re-run:** `ui-205` (the marker), `ai-082` (this repro).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

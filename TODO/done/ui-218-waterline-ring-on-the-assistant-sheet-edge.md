---
title: The waterline's ring sits on the Assistant sheet's edge at phone width
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by ai-083)
depends: []
status: done
---

**Closed 2026-12-25 by `ui-217`'s fix**, with no code of its own, as **Proposed fix** allowed: the ring was y 421 to 443 against a sheet top of 422 on all three phone engines before, and is y 211 to 233 after. The check this task asked for is in `e2e/ai-hull.e2e.js` (ring and draught label wholly above the sheet); it failed on the three phone projects without the fix and passes with it.

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ui: the waterline's ring sits on the Assistant sheet's edge at phone width"):

> Found by `ai-083` driving scenario 39. On chromium-phone and firefox-phone the ring's box is at y 421 to 443 against a sheet top of 422, so half of it is behind the sheet at Half (the outline itself is on screen); Fold shows it all. Same cause as the `ai-082` item above: the camera frames the body without allowing for the sheet.

The "`ai-082` item above" is now `ui-217`.

## Affected files

- The files `ui-217` lists; `e2e/ai-hull.e2e.js` for the check

## Proposed fix

Run `ui-217` first (Next up row 307): it frames into the part of the view the sheet leaves, which should move this ring clear
as well. That is expected, not measured. If the ring is then clear, this task adds the check below and closes with no other
change. If not, the cause is something else about the waterline: its ring is a point on the outline, not at the body's centre.
Allow for the ring's radius and label, not only its point.

## Interaction model

- **Precondition, trigger:** unchanged (**Show on part** on a hull card).
- **Feedback:** the ring, its label and the outline are all above the sheet at Half.
- **Placement, selection response, selection count:** n/a. **Small-screen behavior:** phone only; the others are fine today.

## Documentation

None needed: `docs/model-boats.md` describes the button and nothing about it changes.

## Effort

S

## Testing

- **E2E spec:** `e2e/ai-hull.e2e.js`, navigating to `/`: after **Show on part** at Half, the ring's box is wholly above the sheet's
  top (today it is y 421 to 443 against 422).
- **Viewports and engines:** the phone projects in all three engines, with tablet and laptop as the no-change case.
- **Acceptance scenarios this could break:** 39.
- **Closed findings re-run:** `ai-083` (this repro).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

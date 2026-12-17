---
title: Keep the header buttons still when the AI working chip appears or disappears
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: []
status: done
---

> **What shipped (2026-12-17):** measured first: `undo-button` moved 22 px and 158 px when the chip mounted. Cause as suspected, plus the save status, which sat after the buttons in the cluster. Fix: `AiWorkingChip` and `SaveStatus` now sit at the left end of `.app__document-bar`, before History, so the right-anchored buttons never move and the hint absorbs the width; no CSS change. New `e2e/header-buttons-still.e2e.js`; three older specs' order assertions (`export-ui`, `save-load-ui`, `local-persistence`) and the header snapshots and docs stills updated for the new order.

> Filed 2026-12-13 from a `/run-todos` batch drive.

## Problem

When the *MCP agent working* chip appears or disappears, the header buttons move sideways under the pointer. An
agent driving the production build over the live MCP bridge (chromium 1440x900) saw the **File** button at
x = 898, 846 and 1004 px. Scripted clicks aimed at **File** landed on **Help** twice, so a person could mis-click
too.

Likely from the source, not confirmed by measurement: `AiWorkingChip` is mounted only while a turn or a call runs,
after `.app__document-bar` in the header row, and the cluster is right-aligned with `margin-left: auto`, so
mounting the chip pushes the whole cluster left. The save-status chip's changing text is in the same cluster and may
account for some of the movement.

Related: `ui-169` (the header at 641–1100 px with the AI working chip).

## Affected files

- `src/views/AppView.vue` (header row, `.app__document-bar`)
- `src/components/display/AiWorkingChip.vue`
- `src/components/storage/SaveStatus.vue`

## Proposed fix

Make the buttons' positions independent of the status chips: for example put the chips on the far side of the
buttons from the right edge, where the hint can absorb their width, or reserve their space. Keep `ui-169`'s budgets
at 641–1100 px and at phone width.

## Interaction model

- **Precondition:** nothing.
- **Trigger:** none new; an Assistant turn or an agent call starting and ending.
- **Feedback:** the working chip appears and disappears while the header buttons stay where they are.
- **Small-screen behavior:** the chip stays a dot below 1100 px.

## Documentation

No new control. Check `npm run docs:media` pictures that show the header if the order changes.

## Effort

S.

## Testing

E2E on `/`: read the **File** button's box before, during and after an agent call that shows the chip, and with the
save chip's text changing; x stays within 1 px. All three viewports with a snapshot at each; layout only, so the
rotating pair covers the engines.

**Acceptance scenarios:** the live-bridge scenario. **Closed findings to re-run:** `ui-169`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

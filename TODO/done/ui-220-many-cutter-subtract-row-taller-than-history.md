---
title: A Subtract with many cutters makes a History row taller than the panel
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by step2warpcad's wcad-002)
depends: []
status: done
---

**Shipped 2026-12-25.** A History row with more than three names prints the base and two more, then "+ 58 more", and the
selected row lists them all in a block that scrolls inside itself (four lines, three on a phone). The 60-hole row went from
124 px to 44 px at 1440 x 900 (220 px at 820, 300 px at 390, both also 44 px now). Shortened: Union, Subtract, Intersect,
Group, both forms of Merge, a Repeat's targets, and the two other places that quote a row (a refused row action's message
and the Repeat panel's step list). `describeRow` still names everything by default, because `src/ai/agent.js` puts its
labels into what the Assistant is told. At 820 px the open list leaves the second row of buttons below the fold of the
178 px list, a scroll away (Q315).

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ui: a Subtract with many cutters makes a History row taller than the panel"):

> Found by step2warpcad's `wcad-002`, WarpCad 1.36.0, Chromium at 1440 x 900. The row names every operand. With 60 holes it is 124 px of the list's 178 px, and with 96 cutters it no longer fits, so the rows around it are
> hard to find. Repro: open a project of one cuboid, 60 cylinders named `Plate hole 1` to `Plate hole 60` and one `boolean.subtract` that takes them all, open **History** and scroll to the last row. Fix idea: name the
> first two or three, then "+ 57 more", with the full list in the title or when the row is selected.

## Affected files

- `src/core/timelineLabel.js` (joins every operand's name with " + ") and `timelineLabel.spec.js`
- `src/components/timeline/TimelineRow.vue` (`row.text`)
- Any other reader of the label: the preview strip and the messages that quote a step ("conflicts with step 6 (…)")

## Proposed fix

Name the base and the first two or three operands, then "+ 57 more". Keep the full list within reach. A `title` alone does
not work on a touch screen, so show it when the row is selected, in a block that scrolls inside itself and does not push the
row past the panel again. Union, Intersect and Group rows go through the same join; check which of them it changes.

Shorten only when there are more names than the limit, so a Subtract of two or three shapes reads as it does now.
Shortening in the label or only in the row is open: check whether anything outside History needs the full text.

## Interaction model

- **Precondition:** a step with more operands than the limit. **Trigger:** none for the short text; selecting the row shows
  the full list.
- **Feedback:** the row is no taller than two or three lines until it is selected.
- **Placement, selection count:** n/a. **Selection response:** the row's action bar as today, plus the list.
- **Small-screen behavior:** same rule; the phone's History list is short, so the open list needs its own height limit.

## Documentation

- **Page:** `docs/timeline.md`, a sentence where it describes the rows.
- **Example:** "A Subtract with 60 holes reads `Subtract Plate + Plate hole 1 + Plate hole 2 + 58 more`. Tap it to see them all."
  **Media:** none needed.

## Effort

S

## Testing

- **Unit:** `timelineLabel.spec.js`: at the limit, one over, and 60 operands; a renamed operand is still named correctly.
- **E2E spec:** `e2e/timeline-panel.e2e.js`, navigating to `/`: the 60-cylinder project; the last row fits in the list with the
  row above it in view, and selecting it shows `Plate hole 60`.
- **Viewports and engines:** three viewports with a snapshot at each; Chromium only (text layout).
- **Acceptance scenarios this could break:** 12.
- **Closed findings re-run:** `core-036` (the base operand is named), `core-121` (names after a rename), `ui-164` (a selected
  row scrolls into view).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

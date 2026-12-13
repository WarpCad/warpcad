---
title: The Inspector's read-only Size boxes do not look read-only at a glance, least of all in the light theme
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by testing-054
depends: []
status: done
---

**Shipped:** no border and no field fill on every `readonly` text box in the Inspector, by one rule in
`Inspector.vue` (the `NumberField.vue` and token changes the proposal allowed for were not needed), plus a focus ring
on those boxes, which WebKit otherwise showed none of. A fresh reader of the three rows alone (four crops: dark and
light, laptop and phone, Chromium) read Size as not editable (medium) and Position and Rotation as editable (high),
"obvious at a glance". Three docs stills moved and were re-recorded; the other drift found is `docs-047`.

## Problem

In the Inspector's Transform section the Size x/y/z boxes are read-only, but they are drawn as the editable Position and
Rotation boxes are, with dimmer text and a fainter border on the same fill. OWNER.md M9, driven 2026-12-05: a fresh
reader shown only the three rows (Chromium, 1440x900, dark and light, not told which were read-only, without the note
under them) read Size as "probably not" editable in dark (medium confidence) and "leaning no" in light (low to medium),
and said that "in neither is it obvious at a glance". `testing-030` measured the difference: text contrast 6.8 against
12.9:1 (dark) and 7.9 against 17.8:1 (light), identical background. The sentence under the section does say that Size is
read-only.

## Affected files

- `src/components/inspector/Inspector.vue`, `src/components/controls/NumberField.vue` (its `readonly` look),
  `src/styles/tokens.css` if a token is needed

## Proposed fix

Give a read-only box a treatment that reads without comparing rows: no box (plain text on the panel), or no border and
no field fill. Apply the same to every read-only field in the panel (a drilled-into part's or a repeat body's Position
and Rotation), so one rule means "you cannot type here".

## Effort

S

## Interaction model

- **Precondition**: one body selected, so the Inspector shows its Transform section.
- **Trigger**: none; this is how the section is drawn.
- **Feedback**: Position and Rotation look like fields; Size looks like a readout.

## Documentation

`docs/selection-and-inspector.md`: the Transform paragraph's example (select a 40 mm Cube; Size reads 40 40 40 and is
changed under Parameters). Re-record the Inspector stills that move (`npm run docs:screenshots`).

## Testing

E2E on `/`: the Size inputs stay `readonly`, and their computed border and background differ from Position's in both
themes, on all three engines and viewports, with a snapshot at each. Then one fresh reader repeats M9's question.
**Acceptance**: re-drive scenarios 1 and 2. **Regression surface**: `ui-023` (local size), `ui-029` (frozen fields),
`ui-115` (one NumberField).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

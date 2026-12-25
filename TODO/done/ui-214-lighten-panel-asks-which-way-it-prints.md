---
title: The Lighten panel asks which way the part prints
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found by core-152)
depends: [ui-210]
status: done
---

**What shipped beyond the plan:** no assumption line named a print direction, so `src/ai/tools/lighten.js` gained one
(the Assistant sees it too), and the Lighten card's margin note in `src/ai/analysisCard.js` no longer says "printed as it
sits", which was wrong once another side could be chosen (the margin itself is across the layers either way).

## Goal

**In user terms:** I print this bracket on its back, so shape it for that. Today **Analyse → Lighten** never asks: it always
assumes the part prints as it sits, so a part printed on its back is shaped to avoid the wrong overhangs. The Assistant's `lighten_part` already takes `buildDirection`; `lightenInputOf` leaves it out.

**Done** is a **Prints on** choice in the panel, sent to the tool, with "as it sits" chosen to start.

## Interaction model

- **Precondition** — as `ui-210`: one closed body, Lighten open.
- **Trigger** — **Prints on** in the Lighten form, after **Keep solid**: the same six-side chooser as **Held face**, one side only.
  The side chosen is the one on the bed. **−Z** (as it sits) is chosen to start.
- **Feedback** — the pressed side; the result's folded assumptions name the direction used.
- **Placement** — n/a.
- **Selection response** — n/a.
- **Selection count** — exactly 1, as today.
- **Small-screen behavior** — same sheet; the chooser wraps as **Held face** does, targets stay 44 px.

## Documentation

- **Page** — `docs/strength-checks.md`, "Lightening without the Assistant": it "asks the same four things"; add the step.
- **Example** — "This bracket prints on its back, so tap **−X** under **Prints on**." Restate the example's figures from the run.
- **Media** — `e2e/docs/strength-checks.docs.js`: retake `docs/screenshots/lighten-panel.png`.

## Affected files

- `src/stores/analysisPanel.js`, `src/components/viewport/LightenInputs.vue`, their specs
- `e2e/analysis-panel.e2e.js`, `docs/strength-checks.md`, `e2e/docs/strength-checks.docs.js`

## Proposed fix

`buildDirection` is the opposite of the side on the bed: −Z on the bed is `[0, 0, 1]`.

## Effort

S

## Testing

- **Unit:** each side maps to its direction; the start value sends `[0, 0, 1]`, so today's results do not move.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, navigating to `/`: choose −X, run, and read the direction in the assumptions. All
  three viewports with a snapshot; all three engines, as that spec runs.
- **Closed findings re-run:** `ui-210`'s Apply and single Undo.
- **Acceptance scenarios this could break:** none cover the Lighten form.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

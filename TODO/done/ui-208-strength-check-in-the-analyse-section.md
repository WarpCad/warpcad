---
title: Strength check in the Analyse section, held and loaded by side (check_strength without the Assistant)
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: [ui-206]
status: done
---

**Shipped 2026-12-23.** As specified, with these differences: the beam's side chooser offers the axes X, Y, Z (`SideChooser`'s `axes` mode), the docs subsection is titled **Strength check without the Assistant** (a second "Without the Assistant" heading on the page would have made two identical anchors), and a Held row of three long choices sits side by side from tablet width up and stacks on a phone. The assumptions and not-checked lists moved onto `AnalysisCard` so both readers can fold them. Q300 asks whether snap-fit, gear tooth and pressure should join Held.

**Filed 2026-12-23** with `ui-206`. `check_strength` (`ai-078`) needs where the part is held and where the load acts as
points in world millimetres, which only an agent reading `describe_body` can supply today. This adds a hand-driven form for
the three cases a person can describe by the part's ends (cantilever, beam, column), with the points chosen by **side**
rather than typed coordinates. It also adds the six-way side chooser that `ui-209` and `ui-210` reuse.

## Goal

A person selects a bar and taps **Analyse → Strength check**. They choose how it is held (**Clamped at one end**, **Resting
on two supports**, **Pushed along its length**), which end is held (a side: −X, +X, −Y, +Y, −Z, +Z), the load in N, kg or
lb, and its direction (down by default). **Check** gives the peak stress in MPa, where it is, the margin for PLA and PETG as
placed and turned, the better print orientation and the load-test line: the same figures and card the Assistant shows.
**Show on part** marks the peak.

Done means: the docs' 60 × 12 × 6 mm bar clamped at −X with 2 kg at +X reads about **16.3 MPa** at the clamped end, on the
top face, without the Assistant.

## Interaction model

- **Precondition** — `ui-206`'s: exactly one whole, active body selected.
- **Trigger** — **Strength check** (`data-testid="inspector-analyse-strength"`) in the Inspector's Analyse section.
- **Feedback** — the panel opens on its inputs:
  - **Held** — Clamped at one end (cantilever), Resting on two supports (beam), Pushed along its length (column). A segmented
    control, Clamped chosen.
  - **Held at** — the side chooser (`src/components/controls/SideChooser.vue`, six 44 px buttons, −X to +Z, in a 3 × 2 grid
    with axis colours from the view cube's tokens). For a beam it reads **Supports along** and offers the three axes: the two
    supports are that axis's two ends, and the load is midway between them. For a column it is **Base at**.
  - **Load** — a number and a unit (N, kg, lb; kg chosen), required. **Direction** — Down (−Z) by default, or any of the six
    sides' directions. For a column the direction is along the column, towards the base, and is not offered.
  - **Ends** (column only) — the four `endCondition`s in words (Both pinned, Fixed and free, Both fixed, Fixed and pinned),
    with none chosen: the tool never assumes one, so Check stays disabled until one is picked.
  - **Holds a person** and **Over a person** check boxes (the tool's `holdsPerson` and `overhead`).
  - **Check** runs it. The result is `ui-205`'s card content: Load in N, Peak stress, where, the margins per material, the
    recommended orientation and the load-test line, plus the folded Assumptions and Not checked lists. **Show on part** marks
    the peak point, labelled with the stress.
  - Changing an input after a result marks it stale until Check again; an edit to the body re-runs with the same inputs.
- **Placement** — n/a: read-only.
- **Selection response** — as `ui-206`.
- **Selection count** — exactly 1, as `ui-206`.
- **Small-screen behavior** — `ui-206`'s bottom sheet; the inputs stack one per row, the side chooser stays a 3 × 2 grid of
  44 px buttons; the sheet scrolls inside itself.

## Documentation

- **Page** — `docs/strength-checks.md`, section "Ask where a part breaks", a new subsection **Without the Assistant** after
  the Assistant example, and a line in "What it assumes" that the side chooser takes the middle of that end.
- **Example** — "Drag a **Cube** into the 3D view and set its **Size** to X `60`, Y `12`, Z `6`, so it lies flat along X.
  With it selected, scroll the Inspector to **Analyse** and tap **Strength check**. Leave **Held** on **Clamped at one end**,
  tap **−X** under **Held at**, type `2` in **Load** with **kg** chosen, leave **Direction** on **Down**, and tap **Check**.
  The panel gives a **Load** of 19.6 N and a **Peak stress** of about 16.3 MPa at the clamped end, on the top face: 19.6 N ×
  60 mm, over the bar's section modulus of 12 × 6² / 6 = 72 mm³."
- **Media** — `e2e/docs/strength-checks.docs.js`: shot `docs/screenshots/strength-panel.png` (laptop, inputs and result),
  embedded in `docs/strength-checks.md`.

## Affected files

- `src/core/analysis/sidePoint.js` and `.spec.js` (new): the point on a body's end that a side names
- `src/components/controls/SideChooser.vue`, `.spec.js` and `.stories.js` (new)
- `src/components/inspector/AnalyseSection.vue` (the button)
- `src/stores/analysisPanel.js` (`kind: 'strength'`, its inputs)
- `src/components/viewport/StrengthInputs.vue` (new) and `AnalysisPanel.vue`
- `e2e/analysis-panel.e2e.js` (strength tests), `e2e/docs/strength-checks.docs.js`
- `docs/strength-checks.md`

## Proposed fix

- **The side to a point** is geometry, so it is in `src/core/`: `sidePointOf(geometry, side)` returns the centroid of the
  body's vertices within 0.01 mm of its extreme along that side's axis (for a bar's end, the middle of the end face), in world
  millimetres. For a beam the supports are the two ends of the chosen axis and the load is their midpoint, projected onto the
  body's top along the load direction (the first surface point the reverse ray meets), so the point is on the body as the
  tool requires. Pure, tested in Node.
- The store calls `createStrengthTool().run({ document }, input)` with `loadCase`, `heldAtMm`, `loadAtMm`, `load`,
  `loadDirection`, `endCondition`, `holdsPerson`, `overhead`. `buildDirection` is left out (the tool's "as it sits" default,
  which the result restates).
- The card content comes from `analysisCardOf(result)`, the same function the Assistant's card uses; lift its numbers and
  margins markup out of `AnalysisResultCard.vue` into a shared `AnalysisCardBody.vue` so both readers render one template.
- **Not offered here**, said in one line under Held: snap-fit (it needs the hook's deflection and the arm's root), gear tooth
  (a Gears-library gear, its torque) and pressure (its fixed warning and a tube's axis). Ask the Assistant for those. Each can
  join the Held control later if the owner wants (OWNER.md question).

## Effort

M

## Testing

- **Unit:** `sidePoint.spec.js` (a box's six sides give the face centres to 1e-6 mm; a cylinder's ends; a rotated body uses
  world axes; a body with a single extreme vertex returns it; an empty mesh is refused; the beam midpoint lands on the top
  surface); `SideChooser.spec.js` (six buttons, one pressed, axis labels, keyboard arrows move the choice);
  `analysisPanel.spec.js` (each Held mode builds the tool input it should; column needs Ends before Check enables);
  `AnalysisCardBody.spec.js` (the chat card and the panel render the same numbers from one result).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: the 60 × 12 × 6 bar, Strength check, Clamped, −X, 2 kg,
  Down, Check: 19.6 N and 16.3 MPa (`toBeCloseTo` to 0.1); Show on part marks a point at the body's minimum x (the clamped end, wherever it is placed);
  column with no Ends keeps Check disabled; the document version is unchanged.
- **Viewports:** all three with a snapshot at each.
- **Engines:** all three (the marker over WebGL).
- **Acceptance scenarios this could break:** 34 and 35 (the Assistant's strength checks: its card must read the same after
  `AnalysisCardBody` is shared; add a hand-driven variant to 34), 7, 1.
- **Closed findings re-run:** `ui-205` (the Assistant card's numbers, margins, warning and Show on part, after the template is
  shared) and `ai-078`'s refusal of an open body, now through the panel.

**Decided 2026-12-24 (owner, /owner), Q300:** Snap-fit, gear tooth and pressure stay with the Assistant; the Strength check panel keeps its three cases.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

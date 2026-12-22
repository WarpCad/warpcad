---
title: Move the Section button into the navigation controls
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, requested by the owner 2026-12-21
depends: [ui-202]
status: done
---

> **What shipped (2026-12-22):** as proposed, with three differences. The panel moved into a new `SectionPanel.vue` mounted by `NavigationChrome.vue` (so it is anchored to the cluster's box), and `SectionControl.vue` keeps Shift+S, Esc and the chip, because the chip must stay anchored to the viewport. The button lives in the mode row, which is hidden while sketching, so it is hidden rather than disabled there (as the phone already was). The tablet and phone panel is the same top sheet as before. The popup baselines (six engine-viewport projects) and the laptop docs stills changed because the cluster gained a button; `design/app-sections/` was not regenerated (OWNER.md question).


## Problem

The owner, 2026-12-21: "The section button should be part of the navigation controls."

`ui-175` put **Section** (`SectionControl.vue`, `data-testid="section-toggle"`) on its own under the view cube, mounted
separately from `NavigationChrome.vue` in `Viewport.vue` (`<SectionControl v-if="!presentation" …>`). It is a view
control, not an edit, which is the reason `ui-175` gave for putting it in the viewport chrome. But it is a second
floating box on the right-hand side of the canvas (`design/app-sections/laptop-A14-section.png`,
`phone-P11-section.png`), about 170×80 px at laptop and 300×130 px at phone, that never collapses. Once `ui-202`
collapses the navigation controls to one popup icon, a Section button left outside it is the only view control still
open over the model.

## Interaction model

- **Precondition** — unchanged from `ui-175`: disabled while the sketch editor owns the view; hidden in the Shared view's
  presentation mode.
- **Trigger** — a **Section** button in the navigation controls' mode row, after Orbit / Pan / Select and before ⚙.
  It keeps `data-testid="section-toggle"` and `aria-pressed`. **Shift+S** and **Esc** keep working as they do now.
  When the controls are collapsed to the popup icon (`ui-202`), the button is inside the popup.
- **Feedback** — pressing it turns the cut on, as now, and the button shows pressed. The section panel (axis, flip,
  offset slider and field, "selected bodies only") opens **anchored to the navigation controls** instead of under the view
  cube; at phone width it stays the bottom sheet it is today. While a section is on and the navigation controls are
  collapsed, the popup icon carries a small "section on" badge, so a cut model is never unexplained.
- **Placement** — n/a.
- **Selection response** — n/a (the "selected bodies only" checkbox already reads the selection).
- **Selection count** — n/a.
- **Small-screen behavior** — phone and tablet: inside the navigation popup; the panel is the existing bottom sheet.
  Laptop: in the open mode row; the panel opens beside the cluster. The standalone box under the view cube is removed at
  every width.

## Documentation

- **Page** — `docs/checking-fit.md` (the Section view section) and `docs/viewport-navigation.md` (the list of navigation
  controls).
- **Example** — "To look inside a case, open the navigation controls (bottom-left of the 3D view) and tap **Section**.
  Choose the **Y** axis, then drag the slider until the cut reaches the board. Tap **Section** again, or press Esc, to
  turn the cut off."
- **Media** — re-shoot the Section stills in whichever `e2e/docs/*.docs.js` produces them today
  (`grep -l section-toggle e2e/docs`) at laptop and phone, and re-run `design/app-sections/capture.mjs` (A14 and P11 go;
  A15 and P12 show the button).

## Affected files

- `src/components/viewport/SectionControl.vue` — split: the toggle moves out; the panel and chip stay here, positioned
  from a prop or slot instead of the view-cube corner.
- `src/components/viewport/NavigationChrome.vue` — the Section button in the mode row; the "section on" badge on the
  collapsed icon.
- `src/components/viewport/Viewport.vue` — mounting and props.
- `src/stores/sectionView.js` — read only; no change expected.

## Proposed fix

Keep the section state in `useSectionViewStore`. Render the toggle in `NavigationChrome.vue`'s mode row, bound to the
store, and leave `SectionControl.vue` as the panel plus chip, opened from the store's `on` flag. Re-anchor the laptop and
tablet panel to the cluster's corner. Check the tap scatter `ui-149` measures for Orbit / Pan / Select: a fifth button in
that row must not push their miss rate over the 2 % bound.

## Effort

S–M (an hour or two once `ui-202` has landed)

## Testing

- **Unit:** `SectionControl.spec.js` (panel without its toggle) and the NavigationChrome spec (button pressed state,
  disabled while sketching, the badge on the collapsed icon).
- **E2E (navigates to `/`):** update `e2e/section-view.e2e.js` to reach **Section** through the navigation controls,
  opening the popup first at phone and tablet; confirm the cut shows, the badge shows when collapsed, and Esc ends it.
  Snapshot at all three viewport projects.
- **Engines:** the cut is a WebGL clipping plane, so all three engines.
- **Existing specs to re-run:** `nav-chrome-tap` (the added button must keep Select's miss rate under 2 %),
  `nav-chrome-fold`, `section-view`.
- **Acceptance scenarios:** 7 (Touch-only viewport navigation); any scenario that turns a section on.
- **Closed findings to re-run:** `ui-175` (its whole Testing section), `ui-183` (Esc closes the section before the thing
  in use), `ui-149`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

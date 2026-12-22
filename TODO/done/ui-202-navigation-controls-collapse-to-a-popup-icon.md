---
title: Collapse the navigation controls to one popup icon when the Library collapses
category: ui
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, requested by the owner 2026-12-21
depends: []
status: done
---


> **What shipped (2026-12-22).** As proposed, with three differences. (1) The tier is a new `navTier: 'inline' | 'popup'`
> field on `panelLayoutFor` (popup exactly while `libraryTier !== 'labels'`), not a value of `chromeTier`: `chromeTier` sizes the
> gizmo and its 150/184 px reserve, which the tablet still needs. (2) The popup is full size (44 px `--tap` buttons) rather than
> the compact pad, and its preset menu opens in the flow under the mode row because `BasePopover` scrolls rather than clips.
> (3) At laptop width a folded cluster's popup swaps the fold button for **⌃** (`nav-unfold`, "Keep navigation controls open")
> so the way back inline survives now that the icon no longer unfolds in place. The three CSS fold blocks are gone; only the
> sketch sheet's lift stays. The collapsed icon shows the drag mode's glyph and name (Orbit, Pan, Select) under the same
> `nav-expand-toggle` test id. New: `NavigationChrome.spec.js`, `e2e/support/navChrome.js`; `nav-chrome-fold.e2e.js` rewritten.

## Problem

The owner, 2026-12-21: "The library section collapses nicely right now. The navigation controls do not, they remain
visible. They should collapse down to a popup icon."

The Library steps down with the space it has (`src/stores/panelLayout.js`, `panelLayoutFor`): labelled rows at laptop
width, a 72 px icon rail (`ui-084`), section launchers with pop-outs (`ui-081`), and a bottom sheet on the phone.
`NavigationChrome.vue` (Orbit / Pan / Select, ⚙, the direction pad, + / −, ⌄) has no such tier. It stays fully open
unless one of three things folds it:

- the user taps ⌄ (`ui-163`'s remembered `navFolded` setting);
- a phone sheet raises it (`ui-046`, ≤ 640 px only);
- the canvas is under 400 px wide at tablet width (`ui-124`).

So on a fresh load it covers about 230×190 CSS px of the 3D view's lower left at 1440×900
(`design/app-sections/laptop-A15-navigation-controls.png`) and about 270×230 px at 390×844
(`design/app-sections/phone-P12-navigation-controls.png`), right where placed bodies sit. Its compact tier
(`chromeTier: 'compact'`) only shrinks the buttons. Even when folded, the cluster expands *in place*, pushing the
same footprint back over the canvas, not opening as a popup that closes again on its own.

## Interaction model

- **Precondition** — nothing. The control shows whenever the navigation chrome shows today (including the Shared
  view's presentation mode and the sketch editor).
- **Trigger** —
  - **Collapsed form:** one `--tap`-sized icon button in the bottom-left corner of the 3D view, where `nav-expand-toggle`
    (✥ View) sits today. It keeps that test id. Its glyph shows the active drag mode (Orbit, Pan or Select), so the
    mode can be read without opening it. `aria-label` "Navigation controls", `aria-expanded`.
  - **Open:** a tap opens the full cluster (mode row, ⚙, pad, zoom) as a **popup anchored above the icon**, built on
    `BasePopover.vue` and holding the layout store's shared `openPopout` slot as `nav:chrome`. Opening it closes any
    Library or Operations pop-out, and the other way round, like `ui-081` and `ui-082` do with each other.
  - **Close:** a second tap on the icon, Escape (focus returns to the icon), or a press on anything outside the popup.
    The outside press is not swallowed, so a tap on the canvas still selects. Pad and zoom presses do **not** close it,
    because pressing ▲ five times is the normal use. Choosing a drag mode does not close it either.
- **When it is collapsed by default** — it follows the Library. Whenever the Library is not in its full `labels` tier
  (its `icons`, `popout` or phone `sheet` tier), the cluster starts as the popup icon. At `labels` width (laptop, 1024 px
  of shared width and up) it starts open as now, and ⌄ (`ui-163`) collapses it to the same popup icon, remembered
  across reloads. Add a `chromeTier: 'popup'` to `panelLayoutFor` for this rather than a new media query, so one
  function still decides every panel's form.
- **Feedback** — the cluster appears above the icon and the icon shows its pressed state; it disappears on close. While
  collapsed, a mode change made with the keyboard or gesture shows on the icon's glyph.
- **What it replaces** — `ui-046`'s raised fold, `ui-124`'s narrow-canvas fold and the sketch editor's fold all become
  "collapsed to the popup icon", one code path instead of three CSS blocks. The raise still lifts the icon above an open
  sheet.
- **Placement** — n/a (no geometry is created).
- **Selection response** — n/a.
- **Selection count** — n/a.
- **Small-screen behavior** — phone (390 px) and tablet (820 px) start collapsed to the icon. Laptop (1440 px) starts open
  and can be collapsed with ⌄. No size shrinks below `--tap`.

## Documentation

- **Page** — `docs/viewport-navigation.md` (the "Navigation controls" section) and `docs/mobile.md` (the phone layout).
- **Example** — "On a phone or tablet the navigation controls start as one button in the bottom-left corner of the 3D
  view. Tap it to open the Orbit, Pan and Select buttons, the arrow pad and zoom. Tap ▲ three times to tilt the view up,
  then tap the model to select it: the controls close and the model is selected. On a laptop, tap ⌄ under − to put the
  controls away into the same button."
- **Media** — update `e2e/docs/viewport-navigation.docs.js` (or whichever docs spec shoots the pad today; find it with
  `grep -l nav-expand-toggle e2e/docs`) to shoot the collapsed icon and the open popup at phone width, and re-record the
  laptop shot. Re-run `design/app-sections/capture.mjs` so A15 and P12 show the new form.

## Affected files

- `src/stores/panelLayout.js` — `panelLayoutFor` gains the `popup` chrome tier, tied to `libraryTier`; its spec.
- `src/components/viewport/NavigationChrome.vue` — the collapsed icon, the popup (on `BasePopover`), the shared
  `openPopout` slot; the three fold blocks at the end of its `<style>` (`ui-046`, `ui-124`, `sketch-001`) fold into one.
- `src/stores/settings.js` — `navFolded` now means "collapsed to the popup icon" at laptop width; no new key.
- `src/components/viewport/Viewport.vue` — props pass-through only, if any change.

## Proposed fix

1. Add the `popup` tier to `panelLayoutFor` (unit test every boundary against the Library tiers).
2. In `NavigationChrome.vue`, render the cluster's body inside a `BasePopover` when the tier is `popup` or `navFolded`
   is set, and inline otherwise. Keep every existing `data-testid` on the buttons inside, so the pad specs keep working
   once they open the popup first.
3. Replace the three CSS fold blocks with the one tier rule. Keep `raised` for the lift only.
4. Wire the `nav:chrome` id into the layout store's `openPopout` so it and the Library and Operations pop-outs close each
   other.

## Effort

M (a few hours)

## Testing

- **Unit:** `src/stores/panelLayout.spec.js` — the `popup` chrome tier at each Library tier boundary (789/790 px,
  1023/1024 px, 640/641 px). `NavigationChrome.spec.js` (new or existing) — opens on tap, closes on Escape, second tap
  and outside press, stays open on pad and zoom presses.
- **E2E (navigates to `/`):** extend `e2e/nav-chrome-fold.e2e.js`: on a fresh load the cluster is the icon at phone and
  tablet and open at laptop; open it, press ▲, confirm the camera moved and the popup is still open; tap a body and
  confirm the popup closed and the body is selected. Snapshot at all three viewport projects (phone, tablet, laptop).
- **Engines:** the pad drives the WebGL camera and the outside press reaches the canvas, so all three engines
  (Chromium, Firefox, WebKit).
- **Existing specs to re-run:** `nav-chrome-tap`, `nav-chrome-scale-readout`, `phone-toolbar-chrome-fit`,
  `panel-tiers`, `viewport-scaffold`, and every spec that presses a `nav-*` button (they must open the popup first at
  phone and tablet).
- **Acceptance scenarios:** 7 (Touch-only viewport navigation) and 9 (Sketch, which folds the pad today).
- **Closed findings to re-run:** `ui-046` (a tap on a body under the raised chrome must select it), `ui-124` (pad and
  scale readout do not overlap at 650 and 670 px), `ui-163` (the fold is remembered across a reload), `ui-149` (mode
  buttons stay 44 px tall).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

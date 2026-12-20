---
title: Choosing Light or Dark leaves `color-scheme` on the device's setting, so browser-drawn parts come out in the other scheme
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-20** as proposed. Two points differ from the Testing section. A native tick box has no computed
> `background-color` to read, so the E2E samples its painted pixel, on the Section view panel's **Only selected** box.
> And under **System** the computed `color-scheme` is the device's own scheme, because `useTheme` writes `data-theme`
> from it; `dark light` on bare `:root` covers only the frame before the script runs.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`color-scheme` is what tells the browser which scheme to draw its own parts in: native checkboxes and radios, default
scrollbars, the popup of a `<select>`, date and file controls. It is set in two places only: `dark light` on the bare
`:root` (`semantic.css:10`, and the same as a meta tag in `index.html:6`), and one value in each of the six style files
(`skins/*.css`). `themes/dark.css` and `themes/light.css` do not set it.

So with the device in dark mode and **Light** chosen in File ▾ → Appearance, the tokens are light and the browser's own
parts are dark: every unticked `CheckboxRow` box (a native checkbox since `ui-185`) is a dark filled square on a white
panel, and scrollbars and select popups are dark too. The reverse (device light, **Dark** chosen) gives white boxes on
dark panels. The six styles are right, because each states its scheme, and `themeContrast.spec.js:122` checks
`color-scheme` only for `themes.filter((t) => t.style)`.

Confirmed 2026-12-18 by the theming sweep: the repository's own `base.css`, `semantic.css`, `dark.css`, `light.css`,
`reset.css` and CheckboxRow's CSS loaded in headless Chromium with an emulated device scheme and `data-theme` set by
hand. With device dark and `data-theme=light`, `--surface-1` resolved to `#f7f9fc` while the system `Field` colour was
`rgb(59, 59, 59)`. Firefox and WebKit follow the same CSS rule but were not run. Not seen in the running app.

## Affected files

- `src/styles/themes/dark.css:8-9`, `src/styles/themes/light.css:79` (the `[data-theme]` rules)
- `src/styles/semantic.css:10`, `index.html:6`
- `src/styles/themeContrast.spec.js:112-126`, `src/composables/useTheme.js` (`THEME_SCHEMES`)

## Proposed fix

Add `:root[data-theme='dark'] { color-scheme: dark }` and `:root[data-theme='light'] { color-scheme: light }` as their
own rules in the two theme files. Leave the bare `:root` rule at `dark light`: before the script sets `data-theme`, and
under **System**, the page must keep following the device. Extend the spec's `color-scheme` test from the six styles to
all eight themes against `THEME_SCHEMES`.

## Effort

S

## Testing

- Unit: `src/styles/themeContrast.spec.js`: every theme with a `data-theme` selector states the scheme `THEME_SCHEMES`
  names for it.
- E2E at `/`: extend `e2e/theme-switch.e2e.js`: with `colorScheme: 'dark'` emulated and Light chosen,
  `getComputedStyle(document.documentElement).colorScheme` is `light` and a `CheckboxRow` box's computed background is
  light; and the reverse. All three engines and all three viewports, since the fix restyles every native control: a
  snapshot of the Appearance sheet and of one sheet with tick boxes at each.
- No new control: Interaction model does not apply. **Documentation:** none; `docs/appearance.md` stills are
  regenerated only if `docs:media` shows a difference.
- **Acceptance scenarios:** none directly; the snapshots above are the regression surface. **Closed findings to
  re-run:** `ui-151`, `ui-185`, `testing-067`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

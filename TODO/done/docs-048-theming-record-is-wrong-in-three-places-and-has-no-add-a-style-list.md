---
title: The theming decision record is wrong in three places, and adding a style has seven hand-kept steps with two cross-checks
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-21):** `docs/decisions/theming.md` and the `skins/index.css` comment are corrected, and the record has a "To add a style" checklist. `themeContrast.spec.js` reads the style names from `skins/*.css`, and `THEME_STYLES`, the `ThemeStyle` typedef, `THEME_SCHEMES`, `STYLE_LABELS` (read from `ThemePicker.vue`'s text, it is not exported), Storybook's `THEMES` and `skins/index.css` must each equal that set; the hard-coded list is gone, and `REQUIRED` gained the scene and body tokens. The new `src/styles/skinSelectors.spec.js` fails on a class a style names that no `.vue` has; its allow-list is `.sb-surface`, `.showcase*` and `.theme-swatch--<style>` (built in a template expression). `fieldInvalid.css` needed no entry, since no style file names its selectors. The checklist's seventh place is now the `docs/appearance.md` style list, which no spec can check. Each check failed first against a throwaway style file, a renamed class, a dropped scene token and a dropped label.

## Problem

`docs/decisions/theming.md` is the map for anyone restyling the app. Three statements in it are no longer true:

- **Line 52** says `STYLE_LABELS` is in `HelpSheet.vue`. It is in `src/components/controls/ThemePicker.vue:34`.
- **"The three hand-copied values"** says of `tauri.conf.json`: "Nothing checks this one".
  `src/styles/guard.spec.js:282-291` checks it whenever the native repository is checked out.
- **The styles section** says a style is picked "under Help → Style". The main route has been File ▾ → Appearance since
  `ui-151`. The header comment of `src/styles/skins/index.css` has the same stale wording.

And one thing is stated nowhere: adding a style touches seven places, of which only two are cross-checked by a spec.

1. `src/styles/skins/<name>.css`
2. `src/styles/skins/index.css` (the import)
3. `THEME_STYLES` and the `ThemeStyle` typedef in `src/stores/settings.js`
4. `THEME_SCHEMES` in `src/composables/useTheme.js`
5. `STYLE_LABELS` in `ThemePicker.vue`
6. `THEMES` in `.storybook/preview.js`
7. the hard-coded list at `src/styles/themeContrast.spec.js:112`

Two related ways a later change fails open, with no instance today:

- **A style's selectors are never checked against the components.** The six files name about 45 component classes
  (`.base-button`, `.ops__btn`, `.modal__head`, `.chrome__mode`, `.list-row--selected` …). Renaming one in a component
  silently drops that style's treatment. All match today.
- **The required-token lists omit the scene tokens.** `REQUIRED` (`themeContrast.spec.js:25`) and `THEMED`
  (`tokens.spec.js`) leave out `--scene-background`, `--scene-grid-*` and `--body*`. A new light style that forgets them
  inherits Dark's ground, and the plain-hex test passes on the inherited value. All eight state them today.

## Affected files

- `docs/decisions/theming.md` (line 52, "The three hand-copied values", the styles section)
- `src/styles/skins/index.css` (header comment)
- `src/styles/themeContrast.spec.js:25`, `:112`; `src/styles/tokens.spec.js`
- The seven places listed above

## Proposed fix

- Correct the three statements and the comment.
- Add a "To add a style" checklist to the record with the seven places.
- Make the list self-checking in `themeContrast.spec.js`: the style names are read from `skins/*.css` on disk, and
  `THEME_STYLES`, `THEME_SCHEMES`, `STYLE_LABELS` and Storybook's `THEMES` must each equal that set. The hard-coded list
  at `:112` goes.
- Add the scene and body tokens to `REQUIRED`, checked per style file (stated there, not inherited).
- New test: every class selector a style file names exists in some `.vue` under `src/components/` or `src/views/`
  (allow-list the Storybook stand-ins `.sb-surface` and `.showcase*`).

## Effort

S

## Testing

- Unit: the three spec changes above. Prove each fails first: add a throwaway style file, rename one class in a
  fixture, drop a scene token.
- No app code changes: no e2e, no Interaction model. `npm run help:build` is unaffected (`docs/decisions/` is not a Help
  page).
- **Acceptance scenarios:** none. **Closed findings to re-run:** `testing-067`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

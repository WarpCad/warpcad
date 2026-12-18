---
title: Nothing checks the six styles for contrast, and Pixel fails it
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

> **What shipped (2026-12-18):** `src/styles/themeContrast.spec.js` checks all eight themes: required tokens stated by each theme file, scene tokens plain `#rrggbb`, each style's `color-scheme` equal to `THEME_SCHEMES`, and contrast for the pairs the components use (read from the components' own `color`/`background` rules, plus `--text-1` and `--text-2` on the four surfaces and `--text-3` on `--surface-1`, with glass composited over `--surface-0`). The contrast helpers moved from `viewCubeContrast.spec.js` into `cssTokens.js`. It failed first on five pairs, all now 4.5:1 or more: Pixel `--text-2` on `--surface-2` (3.49, `--surface-2` `#566c86` to `#465a70`, 4.59), Dark `--text-3` on `--surface-1` (4.47, `--slate-500` `#78838f` to `#838d98`), Light `--text-3` on `--surface-1` and on glass (4.31 and 4.27, `--ink-500` `#6c7786` to `#687381`) and Light `--surface-1` on `--warn` in `BaseChip` (4.48, `--gold-700` `#9a6a12` to `#986912`). The 3:1 threshold applies only to the `aria-hidden` warning glyph in `LibraryRow.vue`. `ParamBindButton` carries an axis letter, so it is text (4.5). Not changed, because no component is confirmed to use the pair, and held at a floor in the spec's `TRACKED` map: Pixel `--text-3` (now 3.13) and `--danger` (3.10) on `--surface-2`, Light `--text-3` on `--surface-0` (4.01). Dark `--text-3` on `--surface-2` also reached 4.5 (4.82) by the Dark change. No docs picture moved (the update run rewrote none). `docs/decisions/theming.md` lists the spec.

## Problem

Pixel's `--text-2` (`#c2d2de`) on `--surface-2` (`#566c86`) is 3.49:1, under the 4.5:1 WCAG AA needs for normal text
(`src/styles/skins/pixel.css:51,56`). `inspector/InspectorViewTabs.vue:46-47` uses that pair for the phone tabs'
labels, and `inspector/ParamBindButton.vue:53-54` for an icon.

Nothing would catch it. `src/styles/tokens.spec.js` checks little of the styles beyond `--axis-z`. `THEME_SCHEMES` in
`src/composables/useTheme.js` is "kept in step by hand" with each style's `color-scheme`.

Computed from the token files, with no component confirmed to pair them: Pixel `--text-3` (2.38) and `--danger` (2.36) on
`--surface-2`; Dark `--text-3` 4.47 on `--surface-1` and 3.98 on `--surface-2`; Light `--text-3` 4.31 on `--surface-1`.

## Affected files

- `src/styles/tokens.spec.js`, `src/styles/skins/pixel.css`, `src/composables/useTheme.js`, `docs/decisions/theming.md`

## Proposed fix

One spec over all eight themes, reusing the helpers in `viewCubeContrast.spec.js`: the text and surface pairs the
components really use, required tokens present, scene tokens plain hex, and `color-scheme` equal to `THEME_SCHEMES`. Glass
surfaces are translucent, so composite them over their ground first. Then adjust Pixel, and any base-theme pair that is
confirmed in use.

## Interaction model

n/a: no control is added or changed.

## Documentation

`docs/appearance.md` shows the styles; re-record its stills if Pixel changes.

## Effort

S

## Testing

- The spec above. E2E: the Pixel snapshot in `e2e/appearance.e2e.js`, three viewports.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `ui-151`, `ui-162`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

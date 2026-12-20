---
title: The installed app's title bar and Android status colour stay dark whatever theme is chosen
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped as filed.** Two static `theme-color` tags in `index.html` (dark and light `--surface-0`), plus `useTheme.syncChromeColor()` writing one script-owned tag for a chosen theme and removing it for System. `src/styles/cssTokens.js` `REPO_ROOT` now falls back to `process.cwd()` so a jsdom spec can use the token helpers. The device check is `TODO/OWNER.md` E12.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`index.html` has no `<meta name="theme-color">`, and the web manifest hard-codes `theme_color: '#10131a'` and
`background_color: '#10131a'` (`vite.config.js:255-256`, the dark `--surface-0`). `useTheme.apply()`
(`useTheme.js:113-123`) writes only `data-theme`. With no meta tag the browser takes the manifest's colour, so an
installed PWA's title bar (Chrome and Edge on desktop) and Android's status bar and task-switcher card stay near-black
over a Light, Kids, Glass or Minimal app, and over plain **System** on a light device.

The native shell is not affected (`ui-121` set its status bar from the shell side). `tokens.spec.js` and
`guard.spec.js` pin the manifest colour to the dark token, which is right for the manifest and says nothing about a
running page.

**Status:** likely. Confirmed by reading (`dist/index.html` has no such meta; nothing in `src/` writes one). To confirm:
install the PWA in Chrome, choose Light, look at the title bar.

## Affected files

- `index.html`, `vite.config.js:255-256`
- `src/composables/useTheme.js:113-123`

## Proposed fix

- Two static tags in `index.html` for first paint: `theme-color` with `media="(prefers-color-scheme: dark)"` and with
  `light`, holding the two base themes' `--surface-0`. Add both values to the hand-copied list `guard.spec.js` already
  cross-checks against the tokens.
- In `useTheme.apply()`, after `data-theme` is written, set one script-owned `theme-color` meta (no `media`) from the
  resolved `--surface-0`: one `getComputedStyle` read per theme change, none per frame. Remove it again for **System**,
  so the two static tags take over.

## Effort

S

## Testing

- Unit: `useTheme.spec.js`: choosing a theme sets the meta to that theme's `--surface-0` (resolve through the same
  helper the contrast spec uses); System removes it. `guard.spec.js`: the two static values equal the tokens.
- E2E at `/`: one assertion in `e2e/theme-switch.e2e.js` that the meta's content changes with the picker. Chromium only
  across the three viewports (a DOM attribute; the browser chrome itself cannot be seen by Playwright).
- **Device check:** an installed PWA on a desktop Chrome and on Android, Light chosen (OWNER.md, about 2 min).
- No new control: Interaction model does not apply. **Documentation:** none.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `ui-151`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: On a phone with a home indicator, three dock sheets cover the Library tab
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **Shipped (2026-12-18).** `--layout-library-tab-height` moved from `AppView.vue` to the root in `src/styles/semantic.css`, beside `--layout-safe-bottom`, and the Repeat, Tilt test, Hinge between and Overlap sheets all dock at it (`bottom: var(--layout-library-tab-height)`; Overlap adds its 44 px Inspector tab). `e2e/safe-area.e2e.js` gained eight phone-width tests (four sheets, iPhone insets and zero insets) that opened each sheet through its store and assert its bottom edge is at or above the Library tab's top. The tab's own box is 44 px plus the inset; the token's 52 px also covers an 8 px gap above the home indicator, so the sheets sit 8 px clear at zero inset. No docs or stills changed.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

At phone width `viewport/RepeatSheet.vue:324`, `viewport/TiltTestPanel.vue:353` and
`viewport/HingeBetweenPanel.vue:152` sit at `bottom: 52px`. The Library tab they should clear is
`calc(52px + var(--layout-safe-bottom))` tall (`src/views/AppView.vue:635`). With an iPhone's 34 px inset the sheet
covers the tab's top 34 px. `RepeatSheet`'s own comment says the user must open the Library from there to place the first
part. `viewport/OverlapResults.vue:201` gets it right.

Computed from the CSS, not rendered. `e2e/safe-area.e2e.js` misses it because its `CHROME` list (`:80`) has none of these
sheets. Affects the iOS app and iOS Safari, and possibly Android with gesture navigation.

## Affected files

- the three components above, `src/views/AppView.vue`, `src/styles/semantic.css`, `e2e/safe-area.e2e.js`

## Proposed fix

One shared offset token. The sheets teleport to `<body>`, so they cannot read `--layout-library-tab-height`, which is set
inside the app. Define it in `src/styles/semantic.css` beside `--layout-safe-bottom`, and use it in all four sheets.

## Interaction model

- **Precondition:** phone width; Repeat, Tilt test or Hinge between open. **Trigger / Feedback:** unchanged.
- **Small-screen behavior:** this is the small-screen case. The whole Library tab stays tappable.

## Documentation

No control changes. Phone stills have no inset, so they should not change.

## Effort

S

## Testing

- E2E at `/`: extend `e2e/safe-area.e2e.js` to open each sheet with iPhone insets and assert its bottom edge is at or
  above the tab's top. Phone viewport, all three engines, with a snapshot. Also check zero insets.
- **Acceptance scenarios:** 7. **Closed findings to re-run:** `ui-120`, `ui-069`, `ui-177`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

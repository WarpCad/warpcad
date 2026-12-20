---
title: Help, toasts, dialogs and operation popovers ignore the top safe area, so in the iOS app they sit under the status bar
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped:** `--layout-header-bottom` (52px plus `--layout-safe-top`) in `src/styles/semantic.css`; Help, toasts,
> dialogs, the Align, Group, Fillet, Resize and Mirror popovers, BaseSheet cards and the save-status notice are placed from
> it, each keeping its old gap, so nothing moves at zero inset. The guard rule `style-fixed-top` fails a `position: fixed`
> rule with a literal `top` from 48 to 72 px. The unused right-hand drawer takes `top: var(--layout-safe-top)`. One
> difference from Testing: the phone Help sheet still covers the header (OWNER Q262), so only its clearance of
> the inset is asserted. The on-screen effect in the iOS app is still unseen: row 10 of `M19-testing-035`.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

Since `build-044` the iOS web view is no longer inset by the safe areas, so the page covers the whole screen and the
page's own CSS is what keeps controls clear of the status bar. The header does it (`AppView.vue:473`, `:859`, padded by
`--layout-safe-top`), and one overlay does (`SaveStatus.vue:202`, `top: calc(52px + var(--layout-safe-top))`). Every
other overlay teleported to `<body>` is placed with a literal header-height offset and reads no inset:

- `src/components/layout/HelpSheet.vue:405` (`top: 56px`) and `:653` (phone: `top: 8px`, `height: calc(100dvh - 16px)`)
- `src/components/layout/ToastHost.vue:46` (`top: 60px`)
- `src/components/layout/BaseDialog.vue:118` (`top: 64px`)
- `src/components/layout/BaseSheet.vue:154` (`.sheet--right { top: 0 }`) and its default `top: '64px'` prop (`:53`)
- `src/components/viewport/OperationsToolbar.vue:2855`, `:3188` (`top: 64px`: Align, Group, Fillet, Resize, Mirror)

On an iPhone the top inset is about 62 pt (the `build-044` record). There the phone Help sheet's title row and close
button fall inside the status bar and Dynamic Island band, and toasts, dialogs and operation popovers cover the header
instead of sitting below it. Every native export produces a toast.

- **Platforms:** iOS (iPhone most), iPadOS less. Android edge-to-edge: a hypothesis. A browser is unaffected except an
  installed PWA with `viewport-fit=cover` in landscape.
- **Status:** the CSS is confirmed. The on-screen effect is a **hypothesis** until seen on a device or simulator:
  `e2e/safe-area.e2e.js` asserts only the main chrome and the Library dock sheets, and `build-044`'s record says only
  the header and the Library sheet were looked at after the change.

## Affected files

- The five files above; `src/styles/semantic.css:15-18` (`--layout-safe-*`)
- `e2e/safe-area.e2e.js`

## Proposed fix

Add `var(--layout-safe-top)` to each literal top offset and subtract it from the matching `max-height` or `height`.
Better, give the header's bottom edge one name (`--layout-header-bottom: calc(<header height> + var(--layout-safe-top))`
in `semantic.css`) and use it in all six places including `SaveStatus.vue`, so the next overlay cannot repeat the
literal. Add a style-guard rule (`src/styles/guardScan.js`): a `position: fixed` rule with a literal `top` between 48
and 72 px fails, with the token named in the message.

## Effort

M

## Testing

- E2E at `/`: extend `e2e/safe-area.e2e.js` (it already fakes the insets): with a 62 px top inset, the Help sheet's
  close button, a toast, a `BaseDialog` header and an operation popover each have a top edge at or below the header's
  bottom edge. Phone, tablet and laptop, all three engines (layout only, but WebKit is the engine that ships), with a
  phone snapshot.
- Unit: `src/styles/guard.spec.js` for the new rule.
- **Device check (hypothesis):** iPhone 17 simulator build of `warpcad-native`: open Help, export an STL (toast), open
  Align; screenshot each. Queue it with `M19-testing-035` if no simulator session is at hand.
- No new control: Interaction model does not apply. **Documentation:** none (`docs/native-apps.md` already promises it).
- **Acceptance scenarios:** 7, 28. **Closed findings to re-run:** `ui-120`, `build-044`, `ui-184`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Seven focus rules drop the outline without drawing the focus-ring token, and the guard cannot see them
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-20).** All seven rules draw `var(--focus-ring)` and keep their border or background change.
> The library tile's `box-shadow` was dropped in favour of the ring. File menu rows and overlap result rows take an
> inset ring, because their lists scroll and clip an outer one. The guard rule is `style-focus-outline`; it also reads
> the style sheets, where Deco's two clipped buttons are exempt (`FOCUS_OUTLINE_EXEMPT`). `LibraryRail.vue`'s launcher
> already passed, since its named child draws the ring. `pixel.css` needed no edit.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

Of 64 `:focus-visible` rules, 47 draw `outline: var(--focus-ring)`. Seven remove the outline and show focus some other
way, so no style's ring reaches them:

- `viewport/OperationsToolbar.vue:2771-2776` (toolbar buttons: `border-color: var(--accent)`)
- `viewport/OperationsGroupPopover.vue` (`.ops-group__member:focus-visible`)
- `viewport/OrientationGizmo.vue` (`.gizmo__btn`, `.gizmo__picker-cell`)
- `viewport/OverlapResults.vue` (`.overlap-results__row`)
- `storage/FileMenu.vue:972-976` (menu rows: a background change only)
- `layout/LibraryRow.vue` (`.library__tile:focus-visible`: `box-shadow: 0 0 0 2px var(--accent)`)

**What goes wrong:** File menu rows show keyboard focus as `--surface-2` on `--surface-1`, about 1.1 to 1 in Dark, in
every theme. Pixel sets `.ops__btn { border: 0 }` (`pixel.css:388-394`), so a focused toolbar button there has no border
to recolour and should change only its label colour (read from the cascade, not rendered).

The guard misses them because its focus rule flags only a hand-written `outline: … var(--accent)`
(`guardScan.js:136`); `outline: none` with another indicator passes.

Confirmed: the rules exist and bypass the token (a scratch script listed all 64). The Pixel symptom is likely, not
seen.

## Affected files

- The six component files above; `src/styles/skins/pixel.css:388-394`
- `src/styles/guardScan.js:130-140`, `src/styles/guard.spec.js`

## Proposed fix

Use `outline: var(--focus-ring)` (with the usual `outline-offset`) in the seven rules; keep the border or background
change as well where it reads better. Add a guard rule: a `:focus-visible` rule that sets `outline: none` (or `0`) must
set `var(--focus-ring)` in the same rule or on a named child, or be on a short allow-list with a reason. The ring's
contrast per style is `testing-073`.

## Effort

S

## Testing

- Unit: `src/styles/guard.spec.js`: the new rule flags a fixture and passes the seven fixed files.
- E2E at `/`: `e2e/overlay-focus.e2e.js`: Tab into the File menu, the operations toolbar and the view cube and assert a
  non-zero computed `outline-width` on the focused element. Keyboard focus, so the laptop and tablet viewports; all
  three engines (focus-visible heuristics differ), with a snapshot of the File menu row.
- No new control: Interaction model does not apply. **Documentation:** none.
- **Acceptance scenarios:** none directly. **Closed findings to re-run:** `testing-066`, `ui-183` (Escape in the File
  menu still acts on the menu first).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

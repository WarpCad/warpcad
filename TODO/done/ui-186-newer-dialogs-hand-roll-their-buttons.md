---
title: Four newer dialogs and panels hand-roll buttons that BaseButton provides
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18).** `ProjectNameDialog`, `NativeOpenSheet` (its Cancel and Browse), `ViewportContextBanner`, `NativeMcpAccess`, the orientation picker's Home and Close, `AlignPopover`'s "Center on origin" and `FormulaEditor`'s Insert now use `BaseButton`; every `data-testid` is unchanged. `ModelImportStatus` and `DeleteButton` were already on `BaseButton` (the finding's line numbers were its CSS and stale). The orientation-picker, native-open-sheet, viewport-restore, align (3) and variable-formula (2) docs pictures were regenerated (light and dark). Look changes, intended: the dialogs' buttons are 80 px wide minimum (were 96), the banner's radius follows `BaseButton`, and in any style the buttons now follow it. Left hand-drawn, each with a reason in `BUTTON_WHY` (`src/styles/guardScan.js`): `SectionControl` (overlay toggles that fill with the accent like the toolbar ones, laid out by the panel grid), the project cards in `NativeOpenSheet` (a two-line bordered card; `ListRow` has no card border), and 16 other files of tabs, chips, rows, steppers and toolbar buttons. `SketchBodyFields` and `CurveSheet` are real text buttons with an accent outline that `BaseButton` has no variant for: OWNER Q221. The guard's new `raw-button` rule (a `<button>` whose own CSS sets a fill, a 1px border, a radius and a `--tap` floor) has 18 allow-listed files, which only shrinks.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

These write their own filled and secondary buttons that match `BaseButton`:

- `storage/ProjectNameDialog.vue:69-70`, CSS `:127-151`
- `storage/NativeOpenSheet.vue:66-67`, CSS `:134-153`
- `viewport/ViewportContextBanner.vue:53,56`, CSS `:117-143`
- `ai/NativeMcpAccess.vue:101,105,141`, CSS `:225`

The first three arrived around the `ui-114` sweep and were never in its list. They are the native Save and Open dialogs
and the lost-3D-view notice. In any of the six styles they keep the default button shape beside restyled ones.

Look at these too, case by case, since the difference may be deliberate: `viewport/SectionControl.vue:76,100,143,146`,
`viewport/ModelImportStatus.vue:129`, `inspector/DeleteButton.vue:112`, `viewport/OrientationGizmo.vue:372,513`.

## Affected files

- the components above, all under `src/components/`

## Proposed fix

`/refactor-ui` onto `BaseButton`, keeping every `data-testid`. `NativeOpenSheet`'s project rows can move to `ListRow`.

> Note from `testing-066` (2026-12-18): the guard's raw-control rules cover selects, text inputs, text areas, checkboxes, range sliders and file inputs, not `<button>`: 50 files use a native button for icon buttons, chips and rows, and a hand-rolled filled button looks like one of those to a scanner. Add the button rule here, once the case-by-case list above says which buttons are legitimate (for example, flag a `<button>` whose own CSS sets a background and border-radius), with its own allow-list entries in `src/styles/guard-allowlist.json` that this task empties.

## Interaction model

No control changes. **Small-screen behavior:** same; tap size kept.

## Documentation

None, unless a still changes.

## Effort

S

## Testing

- Existing unit specs; `e2e/native-files.e2e.js` and `e2e/native-mcp.e2e.js` at three viewports, rotating pair.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `ui-114`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

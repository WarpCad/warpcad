---
title: Most form fields bypass the base parts, so a style change does not reach them
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-18 in five commits, one family each** (selects, text inputs with `FieldLabel`, text areas, tick boxes and radios,
> sliders with file pickers). The guard's allow-list went from 123 raw controls in 55 files to none (the `raw-button` entries `ui-186`
> keeps are unchanged). Differences from the proposal: `TextInput` got the uncontrolled mode, so the four password fields moved too, with
> no raw exception; `type="color"` is no longer scanned (a browser picker, not a field); `CheckboxRow` also covers radios; the Tilt marks
> now sit on the new slider's thumb travel and the `44px` tap exemption for them is gone. WebKit's native select ignores a style's corner
> radius, asked as OWNER.md Q223.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`ui-115` built base form parts so that restyling one restyles it everywhere. Outside stories, today:

| Base part | Components using it |
|---|---|
| `TextInput`, `FieldLabel`, `FileInput` | 0 |
| `SelectInput` | 2 (`viewport/HingeBetweenPanel`, `layout/SharedExportSheet`) |
| `NumberField` | 21 |
| `BaseButton` | 74 |

All six styles restyle fields through `.text-input`, `.select-input`, `.number-field` and (in five) `.field-label`, so in
the app those rules reach number fields and two selects. Every other field keeps the default shape, border and focus
treatment, and one form mixes two looks. `TODO/done/ui-111` and `docs/decisions/theming.md` say these parts were adopted.
`ui-115` left adoption to `ui-118`, which did not do it.

**Raw selects:** `ai/ConnectAgentCard`, `ai/ConnectClaudeCode`, `ai/KeySheet`, `features/SplitSheet` (7),
`inspector/ConditionRow`, `inspector/DependentRepairDialog` (3), `inspector/ParamFields` (2),
`inspector/ShaftFeatureFields` (2), `inspector/VariableAddForm` (2), `inspector/VariableRow`, `layout/LibraryRow` (3),
`layout/SaveToLibrarySheet`, `sketch/ScaleTool`, `storage/ExportPopover`, `storage/GistStlOption`, `timeline/TimelineRow`,
`viewport/AlignPopover` (3), `viewport/OperationsToolbar` (4).

**Raw text and password inputs:** `ai/KeySheet`, `ai/StepLimitSheet`, `inspector/Inspector`, `inspector/NameField`,
`inspector/ParamBindPopover` (2), `inspector/ParamFields` (2), `inspector/VariableAddForm` (2),
`inspector/VariableDescribeForm`, `inspector/VariableRow`, `layout/SaveToLibrarySheet`, `layout/ShareGistGroup` (2),
`layout/ShareSheet`, `layout/ShareSnippetGroup`, `layout/ToastHost`, `layout/UserPartMenu`, `sketch/CurveSheet`,
`sketch/SketchProfileFields`, `storage/ConnectDialog` (3), `storage/GistConnectDialog`, `storage/ProjectNameDialog`,
`storage/SaveAsGistDialog`, `storage/SaveAsSnippetDialog`, `storage/SnippetConnectDialog`, `timeline/TimelineRow`,
`viewport/GroupMergePopover`.

There is no base part at all for checkboxes (27 in 18 files), range sliders (6) or text areas (10).

## Affected files

- the components above, all under `src/components/`; `src/components/controls/`; `docs/decisions/theming.md`

## Proposed fix

Adopt through `/refactor-ui`, one family per commit: selects, then text inputs with labels, then new `CheckboxRow` and
`RangeInput` parts. Delete each local `__input` / `__select` rule. Keep `data-testid`s and the 16 px font that stops iOS
zooming. Token password fields are uncontrolled on purpose, so the secret never enters a ref: give `TextInput` an
uncontrolled mode, or leave those raw with a comment. Remove each file from `src/styles/guard-allowlist.json` (the raw-control allow-list `testing-066` added) as it moves: the guard fails when an entry no longer has a control. The spec also lists the rules `raw-select`, `raw-text-input`, `raw-textarea`, `raw-checkbox`, `raw-range` and `raw-file`; the list is empty when this task is done.

## Interaction model

No control gains or loses a function. **Feedback:** fields take the chosen style's shape and focus ring.
**Small-screen behavior:** same; 16 px text and tap size kept.

## Documentation

Correct `docs/decisions/theming.md` now or with the first family. Re-run `npm run docs:media` for changed stills.

## Effort

L

## Testing

- Existing specs of every surface touched.
- E2E at `/`: `e2e/appearance.e2e.js` gains the Inspector and the Split sheet in one style. All three viewports and
  engines, with a snapshot at each; list every snapshot that changed.
- **Acceptance scenarios:** 2, 21. **Closed findings to re-run:** `ui-115`, `ui-118`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

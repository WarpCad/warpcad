---
title: Four newer dialogs and panels hand-roll buttons that BaseButton provides
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: open
---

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

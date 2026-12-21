---
title: OperationsToolbar.vue is 3,200 lines and still holds three operation popovers that its siblings have extracted
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: [ui-197]
status: done
---

> **What shipped (2026-12-21):** `FilletChamferPopover.vue`, `ResizeBisectPopover.vue` and `MirrorPopover.vue`, each with
> its fields, commit and error line, handed the selected operand as a prop; their shared styles are `operationPopover.css`.
> Three differences from the proposal. The error line stays `BaseBanner layout="box"`, not `ErrorLine`: `ui-197` draws boxed
> refusals with the banner, and `ErrorLine` would have changed the look. The style guard's allow-list entry stays at 14: all
> 14 raw buttons are launchers, and the popovers already used `BaseButton`. `helpButtons.spec.js` names the three new
> pop-ups. No story files: the Testing section asked for component specs and the app-level e2e specs.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`src/components/viewport/OperationsToolbar.vue` is the largest single-file component: script to about line 1820,
template 1822-2427, style from 2429. `ui-079` and `ui-082` recorded it at 2,398 lines; it has grown about 800 since.
It still contains three whole operation popovers inline, each with its own fields, commit function and error line:

- Fillet / Chamfer (`commitFilletChamfer`, `:1212`)
- Resize / Bisect (`commitResize`, `:1321`)
- Mirror (`commitMirror`, `:1467`)

Its siblings were extracted long ago: `AlignPopover.vue`, `GroupMergePopover.vue`, `features/MeshPopover.vue`. So the
same open / commit / `opError` shape exists three times inside one file and three more times outside it.

- **Cost:** maintainability, not a failure. It is the style guard's largest allow-list entry (14 raw buttons), the file
  every operation change touches, and where this audit's other findings keep landing (`ui-189`'s two fixed offsets,
  `ui-193`'s focus rule, `ui-197`'s error line). `componentize-audit.md` covers `src/views/` only, so nothing else
  will pick this up. The precedent is `ui-108` and `ui-152`, which cut `Viewport.vue`'s script to under 600 lines.

## Affected files

- `src/components/viewport/OperationsToolbar.vue`
- New: `src/components/viewport/FilletChamferPopover.vue`, `ResizeBisectPopover.vue`, `MirrorPopover.vue`

## Proposed fix

Through `/refactor-ui`, one popover per run: move each of the three into its own component beside `AlignPopover.vue`,
owning its fields, its commit and its error line (on `ui-197`'s `ErrorLine`, which is why that task comes first). The
toolbar keeps the launchers, the enablement rules and `run`. Each `data-testid` keeps its name. Then prune the
allow-list entry to the buttons that are left.

Creation and operation stay separate lists, and each launcher keeps its selection-count gate in the toolbar
(`CLAUDE.md`, Interaction Model); the popovers receive their operands as props and never read a registry.

## Effort

L

## Testing

- Unit: a component spec per extracted popover (commit calls the same command with the same arguments; a refusal shows
  the reason); `OperationsToolbar.spec.js` keeps its gating cases.
- E2E at `/`: the existing fillet, resize / bisect and mirror specs (`e2e/`) are the proof and must stay green without
  edits to their selectors. All three engines and viewports, since the popovers sit over the viewport; snapshots
  unchanged (a changed snapshot means the extraction moved a pixel and is looked at).
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 4, 16 (mirror). **Closed findings to re-run:** `ui-079`, `ui-082`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

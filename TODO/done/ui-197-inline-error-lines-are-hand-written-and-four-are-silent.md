---
title: Inline error lines are hand-written about 45 times; four are silent to a screen reader and two print the raw error
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-20):** both steps. `src/components/display/ErrorLine.vue` draws the plain lines, the boxed ones are `BaseBanner layout="box" tone="danger"`,
> the four silent lines and three the count missed (Fillet, Resize and Mirror popovers, class `ops__popover-error`) are `role="alert"`, Align and Mesh word their
> failures through `userReason`, and `guard.spec.js` fails an `__error` class that colours itself `--danger`. Problem item 3 was not a visible difference: in each
> file a second rule already overrode `--text-2` / `--warn` with `--danger`, so "save failed" looked the same before. The neutral-bordered boxes (operation,
> Align, Mesh, group-merge and popover refusals) are now red-tinted. Left as they were: the Inspector's transform error line and the Library import error (both
> already `role="alert"`), and the field-level box in `ParamFields` (its `--danger` border is overridden by a later rule, as before this task).

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

There is a base part for every form control (`ui-185`) and for banners (`ui-117`), but not for the line under a field
or an action that says what went wrong. A count on 2026-12-18 found 79 `__error` / `__problem` / `__reason` / `__warn`
paragraphs in 52 components, with 39 distinct CSS bodies:

- About 30 plain danger lines, each with its own rule: `VariableRow.vue:226`, `:235`, `ConditionRow.vue:181`,
  `Composer.vue:64`, `CurveSheet.vue:149`, `StepLimitSheet.vue:78`, `TokenConnectDialog.vue:168`,
  `PromptReply.vue:139`, `:149`, `:154`, and others.
- 12 hand-drawn boxes that `BaseBanner layout="box"` already draws: `ShaftFeatureFields.vue:121`, `:133`, `:171`,
  `ExportPopover.vue:211`, `SharedExportSheet.vue:93`, `NativeMcpAccess.vue:106`, `:128`, `ParamFields.vue:732`,
  `AlignPopover.vue:398`, `OperationsToolbar.vue:2171`, `GroupMergePopover.vue:180`, `MeshPopover.vue:179`.

The copies have drifted in three ways that reach a person:

1. **No live region on four after-the-action errors**, so a screen reader is not told the operation failed:
   `AlignPopover.vue:398`, `OperationsToolbar.vue:2171`, `MeshPopover.vue:179`, `SketchBodyFields.vue:118`. About 40
   sibling lines carry `role="alert"`, and the same files have live regions for their captions.
2. **`userReason()` (`ui-129`) is applied at 13 display points but not in two sibling popovers.**
   `OperationsToolbar.vue:2230`, `:2356`, `:2402` wrap `opError`; `AlignPopover.vue:398` and `MeshPopover.vue:179`
   print the raw `error.message`, kernel wording included.
3. **The same "save failed" state has three looks:** `--text-2` in `ProjectNameDialog.vue:70`, `SaveAsGistDialog.vue:111`
   and `SaveAsSnippetDialog.vue:83`; `--danger` in `ConnectDialog.vue:178`; `--warn` in `ShareSheet.vue:380`. Whether
   that is deliberate is not known; no task records it.

Confirmed for the copies, the four missing roles and the two raw messages (a scratch script printed each tag, its role
and its rule; the four lines were read in place).

## Affected files

- The components named above (the task regenerates the full list with
  `grep -rnE "class=\"[a-z-]+__(error|problem|reason|warn)" src/components`)
- `src/components/display/BaseBanner.vue`, `src/core/userReason.js` (or where `userReason` lives)
- `src/styles/guardScan.js`

## Proposed fix

In two steps, so the accessibility fix does not wait for the refactor:

1. **Now, four attributes and two calls:** `role="alert"` on the four silent lines; `userReason()` around the two raw
   messages.
2. **Then one part,** through `/refactor-ui`: `src/components/display/ErrorLine.vue` (tone `danger` or `warn`,
   `role="alert"` by default, text through `userReason`, an `id` prop for `aria-describedby`). Move the plain lines
   onto it and the 12 boxes onto `BaseBanner layout="box" tone="danger"`. Pick one look for "save failed" (danger, as
   the repository dialog has it) unless the owner prefers the quieter one. Add a guard rule: a class ending `__error`
   with its own `color: var(--danger)` rule outside the base part fails.

## Effort

S (step 1) | M (step 2)

## Testing

- Unit: `ErrorLine.spec.js` (role, tone, `userReason` applied); the guard rule in `src/styles/guard.spec.js`; one
  component spec each for Align and Mesh asserting the failure text is the `userReason` wording.
- E2E at `/`: `e2e/` spec for Align (the existing align spec): force a refusal and assert `[role=alert]` holds the
  message. After step 2 every sheet with an error line changes by a pixel or two: refresh snapshots at the three
  viewports in the three engines.
- No new control: Interaction model does not apply. **Documentation:** none.
- **Acceptance scenarios:** 4, 32 (operation refusals). **Closed findings to re-run:** `ui-129`, `ui-117`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

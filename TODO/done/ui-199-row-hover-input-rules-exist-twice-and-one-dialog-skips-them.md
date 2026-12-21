---
title: The row-hover input rules exist twice, and the repair dialog uses neither copy
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-21):** `src/composables/useRowHover.js` (`useRowHover()` returning `isRealMouse`, `notePress`, `isKeyboardFocus`, and `PRESS_FOCUS_MS`); `ObjectList`, `PromptsView` and `PromptRow` take the rules from it and `usePromptHighlight` is now only the writer. The repair dialog's name button lights on a real mouse's `pointermove`, on keyboard focus, and on a tap (`click`), never on `pointerenter` or a press's own focus. The tap lighting the *tapped* row is the one deliberate difference from the list, which lights nothing on a tap, because the dialog's only job is "find this dependent" and a finger has no hover.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`ui-049` worked out when a list row may highlight its body in the 3D view: a real mouse only (not the phantom mouse
event WebKit sends after a tap), and focus only when it came from the keyboard. The rules live in
`ObjectList.vue:212-218`, `:237-245`, `:264-272`, `:284-294`. `ui-092` extracted the same rules into
`usePromptHighlight.js:69`, `:130-154` (its doc says "Also the input rules the object list uses") and left the original
in place. `PRESS_FOCUS_MS = 800` is declared in both, and `phantomAt` with its 2 px test is the same line for line.

The third hover surface uses neither. `DependentRepairDialog.vue:332-335` has `@pointerenter="hoverOn(breakage)"` with
no `pointerType` check and `@focus` with no press check. That is the pattern ObjectList's own comment says made "a tap
lit up the row *below* the one tapped".

- **Cost:** two copies to edit when the rule changes, and a touch bug the rule was written to stop, likely present in
  the repair dialog on a phone or tablet. The duplication is confirmed; the repair-dialog behaviour is likely, not
  driven. To confirm: on the WebKit phone project, open a repair dialog with two broken rows and tap the first.

## Affected files

- `src/components/inspector/ObjectList.vue:212-294`
- `src/composables/usePromptHighlight.js:69`, `:130-154`
- `src/components/inspector/DependentRepairDialog.vue:332-335`

## Proposed fix

Move `isRealMouse`, `notePress` and `isKeyboardFocus` (with `PRESS_FOCUS_MS` and `phantomAt`) into a small
`src/composables/useRowHover.js`. `usePromptHighlight`, `ObjectList` and `DependentRepairDialog` take them from there.
No behaviour change for the first two.

## Effort

S

## Testing

- Unit: `useRowHover.spec.js` with the cases `ui-049` listed (mouse, touch, pen, phantom mouse within 2 px of a touch,
  focus within and after 800 ms of a press).
- E2E at `/`: the existing object-list hover spec (`e2e/inspector-object-list.e2e.js`) stays green; add one case to the
  repair-dialog spec at the WebKit phone project: tapping a row highlights that row's body, not the next one's. All
  three engines for the dialog case, phone and laptop viewports (touch and mouse).
- No new control: Interaction model does not apply. **Documentation:** none.
- **Acceptance scenarios:** 15 (change a part's model under a dependent), 6. **Closed findings to re-run:** `ui-049`,
  `ui-092`, `ui-052`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

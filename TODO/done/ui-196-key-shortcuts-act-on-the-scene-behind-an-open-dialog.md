---
title: Delete, Undo, H, Shift+S and F2 act on the scene behind an open modal dialog
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

**Shipped as proposed, with one difference.** FileMenu's Ctrl+O and Ctrl+Alt+N check `modalOpen()`, not
`shortcutBlocked`, so they keep working from inside a text field as before; only the hand list of dialog flags is
gone. The new e2e spec suppresses Backspace's default action after the app's own listeners, because Playwright's
WebKit navigates back on an unclaimed Backspace (seen on an empty scene with no dialog). Real Safari is `OWNER.md` M39.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

Five global shortcuts are bubble-phase `window` `keydown` listeners whose only focus guard is `isTextEntry`
(`textEntry.js:16-21`): true for INPUT, TEXTAREA, SELECT and contenteditable, false for a button.

- `src/composables/useDeleteShortcut.js:30-48` (Delete, Backspace)
- `src/composables/useVisibilityShortcut.js:29-40` (H, Shift+H)
- `src/components/layout/HistoryControls.vue:87-98` (Ctrl/Cmd+Z, Y)
- `src/components/viewport/SectionControl.vue:61-68` (Shift+S)
- `src/components/inspector/NameField.vue:148-157` (F2)

A `BaseDialog` is `aria-modal` and traps Tab (`useFocusTrap.js` acts only on `event.key === 'Tab'`), and
`useOverlayStack` handles only Escape. Nothing tells the shortcuts a dialog is open. `useDeleteCommands`' `reason`
(`:101-116`) checks sketch, placement, drag and history preview, not overlays. A dialog's first focusable is its header
Help button, so focus sits on a button from the moment it opens.

**What goes wrong:** with a body selected and any dialog open (File ▾ → Project settings, the key sheet, a connect
dialog), Backspace or Delete pressed while focus is on a dialog button deletes the body behind the scrim. Ctrl+Z undoes
behind it, H hides, Shift+S toggles Section, and F2 starts a rename and pulls focus out of the dialog. The worst case is
`DependentRepairDialog`, which opens mid-edit with the body selected. The deletion is undoable, but the person cannot
see it happen.

`FileMenu.vue:345` and `:358-366` already work around the missing predicate by naming seven dialog flags by hand for
Ctrl+O and Ctrl+Alt+N; that list omits the key sheet, Project settings, the repair dialog and the Share sheet.

**Status:** confirmed by reading every guard; not driven. To confirm: select a box, open File ▾ → Project settings, Tab
to a button, press Backspace, close the dialog.

## Affected files

- The five files above; `src/composables/textEntry.js`
- `src/composables/useFocusTrap.js:42-97` (the module-level `traps` list), `src/composables/useOverlayStack.js`
- `src/components/storage/FileMenu.vue:340-370`

## Proposed fix

Export `modalOpen()` from `useFocusTrap.js` (`traps.length > 0`). Add one `shortcutBlocked(event)` beside `isTextEntry`
that is true for a text entry target or an open modal, and use it in the five handlers. Replace FileMenu's hand list
with it for Ctrl+O and Ctrl+Alt+N (Ctrl+S keeps working from anywhere, as its comment says). Non-modal popovers and
sheets (Align, the Inspector sheet) do not trap focus and are not blocked: the shortcuts are meant to work there.

## Interaction model

- **Precondition:** a modal dialog is open. **Trigger:** any of the five shortcuts. **Feedback:** nothing happens
  behind the dialog; keys the dialog itself handles (Escape, Tab, Enter on its buttons) are unchanged.
- **Placement / Selection response / Selection count:** n/a. **Small-screen behavior:** same; a hardware keyboard on a
  tablet behaves as on a laptop.

## Documentation

Whichever `docs/` page lists each shortcut (`docs/selection-and-inspector.md` for Delete, `docs/undo-redo.md` for Undo):
one line, "Shortcuts are off while a dialog is open". No new picture.

## Effort

S

## Testing

- Unit: `textEntry.spec.js` for `shortcutBlocked`; `useDeleteShortcut.spec.js` with a registered trap.
- E2E at `/`: a new `e2e/shortcuts-behind-dialog.e2e.js`: place and select a box, open Project settings, focus a dialog
  button, press Backspace, Ctrl+Z, H, Shift+S and F2 in turn, close the dialog: the body is still there, visible,
  unrenamed, Section off, and the undo stack unchanged. Then the same keys with no dialog still work. Laptop and tablet
  viewports (hardware keys), all three engines (the body count is read from the scene).
- **Acceptance scenarios:** 14 (delete a body, bring it back), 12. **Closed findings to re-run:** `ui-051`, `ui-183`
  (Escape order), `ui-116`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

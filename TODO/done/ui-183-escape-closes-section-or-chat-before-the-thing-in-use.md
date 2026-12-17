---
title: Escape closes Section or the Assistant instead of the menu or field in use
category: ui
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-17.** Two tiers on `useOverlayStack` (`persistent: true` for Section, the docked Assistant and History's preview). The File menu and the Views picker register as transient entries, and the Views picker's outside-press moved to `useOutsideClick`. A claim passed to `registerEscapeYield` can be `persistentOnly`: a name rename, a Number field mid-edit and a describe form hold the key against a persistent mode but not against a popover over them (the Align and Fillet popovers still close on Esc with a typed field in them). A live placement claims the key outright. A live-bound Number field (Section's offset) keeps what it already sent; Esc ends the edit.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`src/composables/useOverlayStack.js:37-46` listens for Escape in the capture phase on `window`, calls
`stopImmediatePropagation()` and closes the top entry. It does not look at what has focus. That was safe while the
stack held only short-lived overlays. `ui-175` (2026-12-10) put Section on it for as long as the cut is on
(`viewport/SectionControl.vue:52-55`), and the docked Assistant is on it too (`ai/ChatPanel.vue:74`). While either is
open, these handlers never see the key:

- `storage/FileMenu.vue:338-342` (`menu.dismissTopmost()`)
- `inspector/NameField.vue:135-139` (revert the rename)
- `controls/NumberField.vue:176-180` (revert the number, including Section's own offset field)
- `inspector/VariableDescribeForm.vue:55`
- `viewport/OrientationGizmo.vue:228` (the Views picker)
- `timeline/TimelineStrips.vue:51-58`
- `viewport/PlacementSession.vue:108-113`, only when Section or the chat opened first (both listeners are capture on
  `window`, so registration order decides)

Read off the event order:

- Section on, File menu open, Esc: the cut turns off and the menu stays open.
- Section on, renaming a body, Esc: the cut turns off and the rename is not reverted.
- Assistant open, renaming a body, Esc: the Assistant closes and the rename stays in progress.

Confirmed by reading the code, not driven in a browser. The first step is the failing e2e below.

## Affected files

- `src/composables/useOverlayStack.js`, `src/composables/useEscapeToClose.js`
- `src/components/viewport/SectionControl.vue`, `src/components/ai/ChatPanel.vue`
- the seven files listed above

## Proposed fix

Give the stack two tiers: transient overlays above persistent modes (Section, the docked Assistant). Escape reaches a
persistent mode only when no transient overlay is open. Register the File menu and the Views picker as transient
entries. Let a focused text entry with an uncommitted edit, and a live placement, claim the key first through the
existing `registerEscapeYield`. Move the Views picker's own outside-click listener (`OrientationGizmo.vue:120`) to
`useOutsideClick`.

## Interaction model

- **Precondition:** Section or the Assistant is open, and a menu, an edit or a placement is in progress.
- **Trigger:** Escape.
- **Feedback:** the menu closes, the edit reverts or the placement cancels. A second Escape then closes the mode.
- **Placement / Selection response / Selection count:** n/a.
- **Small-screen behavior:** same; matters on tablets with a keyboard.

## Documentation

`docs/checking-fit.md` (Section's Esc line) and `docs/import.md` (placement's Esc line): say the key acts on the menu or
field in use first. Example: turn Section on, double-click a body's name, type, press **Esc**; the old name returns and
the cut stays. No new picture.

## Effort

M

## Testing

- Unit: `useOverlayStack.spec.js` for tier order and claims; a new `SectionControl.spec.js` (none today).
- E2E at `/`: extend `e2e/overlay-focus.e2e.js` with Section + File menu, Section + rename, Section + number field, and
  Assistant + rename. Laptop and tablet, all three engines (focus and key order differ between them).
- **Acceptance scenarios:** 2 and 3. **Closed findings to re-run:** `ui-110`, `ui-175`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

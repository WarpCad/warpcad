---
title: Scroll a refused binding's reason into view in the bind list
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found while driving core-112
depends: []
status: done
---

> **What shipped** (2026-12-14, Sonnet). As proposed, with one difference: the scroll is made in the refusal's `catch`
> (`ParamBindPopover.vue`), not in a watcher on the message, because a second tap with the same reason does not change the
> value. The 96 px scroll margin is the one `ParamFields.vue` uses. No docs edit: `docs/variables.md` already says the
> list gives the reason. The new spec in `e2e/formula.e2e.js` puts the refused option flush above the Delete row first,
> so it failed on Chromium laptop, tablet and phone before the fix; Playwright's own scroll-into-view did not reproduce it.

## Problem

At laptop width, tapping a variable that the bind list refuses can look like nothing happened. The reason is written under
the list, below the visible part of the Inspector, behind the **Delete** footer.

**Cause (read from the code).** `ParamBindPopover.vue` renders `param-bind-error` after the whole list and nothing scrolls
it into view. The Inspector's param errors already do that, with a `scroll-margin-bottom` for the footer (`ParamFields.vue`).

## Repro

Run 2026-12-06 on a production build of the `core-112` tree, Chromium 1440x900.

1. Place three cubes, name the first `Base` and the second `Lid`. Add a formula `overhang` and bind the third cube's
   **Size X** to it; add two more variables from its other fields.
2. Place a fourth cube, name it `Later`, and add a formula `late` = `Later.width`.
3. Select the third cube, unbind **Size Y**, open its link list and tap `late`.
4. The reason line is at y 832 to 877 of a 900 px window, covered by the row holding **Delete**
   (`inspector-delete-row`). At WebKit 390x844 the same line was visible.

## Affected files

- `src/components/inspector/ParamBindPopover.vue`
- `e2e/formula.e2e.js`

## Proposed fix

Scroll the error line into view when it appears (`block: 'nearest'`), with a scroll margin that clears the footer, as
`ParamFields.vue` does for `inspector-param-error`.

## Effort

S

## Interaction model

- **Precondition**: the bind list is open and the tapped option is refused.
- **Trigger**: tapping that option, **Create and bind** included.
- **Feedback**: the reason is on screen, clear of the footer.
- **Placement**: n/a. **Selection response**: unchanged. **Selection count**: n/a.
- **Small-screen behavior**: same as desktop; the phone sheet must keep showing it.

## Documentation

- **Page**: `docs/variables.md`, **A formula reads a shape as it stands just above the step that uses it**. It already says
  the list gives the reason. **Example**: the repro above. **Media**: none.

## Testing

E2E (`e2e/formula.e2e.js`, navigating to `/`): with enough variables to push the list past the fold, tap a refused option and
check the reason is the top element at its own position. All three viewports; no WebGL, canvas, touch or persistence path
changes, so the rotating pair suffices.

**Acceptance**: scenarios 21 and 33.
**Regression surface**: `ui-059` (the bind list) and `ui-116` (the phone sheet).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

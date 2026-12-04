---
title: The open design-intent toggle in History lost its highlight
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by docs-043
depends: []
status: done
---

> **What shipped.** As proposed, through a new `expanded` prop on `IconButton` (`aria-expanded` plus the active look).
> One addition: the accent also holds while the pointer rests on an open toggle, because the hover colour outranked it.
> `mcp-merged` shows an open toggle too, so its stills were re-recorded with `history-intent`'s. The expanding buttons
> in `NavigationChrome` keep their own accent rule.

## Problem

A History row with design intent has a toggle that expands it. The open toggle used to turn the accent colour. The
`ui-114` stage 4b refactor (`47264b17`) moved it onto `IconButton` and dropped the rule
`.row__intent-toggle[aria-expanded='true'] { color: var(--accent) }`, so an open row and a closed row now show the same
icon. Only the stale dark `history-intent` still showed the old highlight; `docs-043` re-recorded it without.

## Affected files

`src/components/timeline/TimelineRow.vue` (or an expanded state on `IconButton`), `docs/screenshots/history-intent*.png`.

## Proposed fix

Show the expanded state again: an accent colour while `aria-expanded="true"`, through `IconButton` if it has or can take
such a state, so other expanding icon buttons match.

## Effort

S.

## Interaction model

- **Precondition**: a History row whose step carries intent.
- **Trigger**: the intent toggle at the right of the row, in the History panel.
- **Feedback**: the intent appears under the row and the toggle's icon takes the accent colour until closed.

## Documentation

`docs/design-intent.md`, its History section: open History, press the note icon on a step made by the Assistant; the
request appears under the row and the icon stays highlighted until pressed again.

## Testing

An `e2e/` spec on `/` opens History, expands one row's intent and asserts that toggle's colour differs from a closed one,
on all three engines and viewports. Re-record `history-intent` stills. **Acceptance**: none. **Regression surface**:
`ui-114` stage 4b (the toggle must still expand without selecting the row).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

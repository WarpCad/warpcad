---
title: The raw-button guard misses buttons sized with `height: var(--tap)`, so the header's buttons keep the stock shape in all six styles
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-20):** the rule now matches `height` or `min-height` (anchored, so `line-height` and `max-height` are not tap sizes). History, Share, File, Help, Assistant and the AI menu trigger (it shares the Assistant's look) are `BaseButton`s; the Library rail button and two tiles are allow-listed with reasons. A style paints the header buttons but does not size them: `src/styles/header-button.css` keeps the header's padding, width and tap floor, Blueprint's corner strokes are shorter there (they ran 1 px past the phone header) and Pixel gives them 2 px of margin so their outlines do not meet. Dark and Light measure the same as before. Only the Appearance still and its movie were re-recorded.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`ui-186` made `scanRawButtons` and its allow-list the ledger of every hand-drawn button: a `<button>` with a fill, a
1px border, a radius and a tap-size height must be a `BaseButton` or be listed with a reason. The rule matches
`min-height: … var(--tap` only (`guardScan.js:270`). Nine buttons in eight files are drawn exactly that way with
`height: var(--tap)` and so are neither base parts nor on the list:

| Button | Template | CSS |
|---|---|---|
| History | `timeline/TimelineToggle.vue:21` | `:44` |
| Share | `layout/ShareSheet.vue:282` | `:428` |
| File | `storage/FileMenu.vue:449` | `:845` |
| Help | `layout/HelpEntryButton.vue:15` | `:35` |
| Assistant | `ai/AssistantButton.vue:19` | `:45` |
| AI menu trigger | `ai/AiHeaderEntry.vue:83` | `:144` |
| Library rail | `layout/LibraryRail.vue:277` | `:369` |
| Library tiles (2) | `layout/LibraryRow.vue:252`, `:269` | `:644` |

**What goes wrong for a person:** no style's `.base-button` treatment reaches them. In Kids, Undo and Redo get the 3px
ink slab on a ledge and History, Share, File, Help and Assistant beside them stay thin stock buttons; Pixel's bevel and
typeface and Glass's capsule miss them the same way. The header is the first thing a chosen style is judged by.

Confirmed 2026-12-18 by the theming sweep: a replica of `scanRawButtons` reproduces today's allow-list exactly (46
buttons, no mismatch) and, with only `min-height` changed to `(?:min-)?height`, adds exactly these nine. A frame of
`.docs-movies/appearance-pick-style.webm` (Kids) shows the two looks side by side.

Earlier tasks left three of these alone for behaviour, before the styles existed or without weighing them: `ui-114`
(Assistant, File: animation and spinner) and `ui-122` (History). OWNER.md Q221 covers two other files only.

## Affected files

- `src/styles/guardScan.js:259-290` (`scanRawButtons`), `src/styles/guard-allowlist.json`, `BUTTON_WHY`
- The eight component files in the table; `src/components/controls/BaseButton.vue`

## Proposed fix

1. Widen the rule to `(?:min-)?height`. The guard then fails on the eight files, which is the point.
2. **Decided 2026-12-18 (owner): move the five header buttons onto `BaseButton`** (History, Share, File, Help,
   Assistant), through `/refactor-ui`, and put the Library rail button and the two tiles on the allow-list with a reason
   each (a tile is a picture button, not a text button). `BaseButton` already has `pressed`; the unread dot and the
   working spinner become a slot or a `badge` prop. The AI menu trigger (`ai/AiHeaderEntry.vue`) is the ninth button and
   was not named in the decision: move it too if it shares the Assistant button's look, else allow-list it with a reason.
   Offered and not chosen: allow-listing all nine and recording that the header does not follow a style's button look.

## Interaction model

- **Precondition / Trigger:** unchanged; these are existing buttons. **Feedback:** in each style they take that style's
  button look; in Dark and Light they look as they do now.
- **Placement / Selection response / Selection count:** n/a. **Small-screen behavior:** same as today (ui-181's rule
  that the header buttons stay within 1 px when the AI chip comes and goes must still hold).

## Documentation

No page changes. Header stills in `docs/screenshots/` are regenerated with `npm run docs:media` and skimmed.

## Effort

S (the rule and the list) | M (moving the five buttons)

## Testing

- Unit: `src/styles/guard.spec.js`: the widened rule flags a fixture with `height: var(--tap)`; the allow-list matches
  the scanner both ways.
- E2E at `/`: `e2e/appearance.e2e.js` / `e2e/theme-switch.e2e.js`: under Kids and Pixel the header buttons carry the
  `base-button` class and match Undo's border width. A restyle of the header touches every screen: snapshots at all
  three viewports in all three engines, for Dark and one style. Re-run the header-stability spec from `ui-181`.
- **Acceptance scenarios:** 7, 10 (File menu), 24 (Assistant button). **Closed findings to re-run:** `ui-181`,
  `ui-186`, `ui-114`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

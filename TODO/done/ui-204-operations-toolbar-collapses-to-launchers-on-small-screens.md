---
title: Collapse the Operations toolbar to group launchers on phones and narrow tablets
category: ui
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, requested by the owner 2026-12-21
depends: []
status: done
---

> **What shipped (2026-12-22):** as proposed, with these differences. The measured one-row icon width is 716 px (a 938 px pane), wider than the labelled row's 772 px, so the icons tier is no longer chosen by any width and panes under 772 px go straight to the launchers (Q272). The phone's pop-out and every group list now sit above the sheets and docks (`z-sheet`/`z-dock` + 1): the Overlap results dock covered Overlap itself at tablet width. About forty e2e specs reach toolbar members through `e2e/support/opsMember.js`. The operand line is back at phone width.


## Problem

The owner, 2026-12-21: "The operation toolbar needs to collapse better as well, it remains too large on smaller screens."

`OperationsToolbar.vue` has three tiers, chosen by `panelLayoutFor` in `src/stores/panelLayout.js`: `labels` (pane
≥ 772 px), `icons` (≥ 458 px) and `groups` (`ui-082`: Combine, Arrange, Shape and To library launchers, each opening a
labelled pop-out). The phone is hard-wired to `icons` (`opsTier: 'icons'` in the phone branch; "the decision confirmed
2026-10-21" in `ui-082`). So at 390×844 the toolbar is icon buttons wrapped five to a row (`ui-149`), three rows deep, about 216×190 px of the top
left (`design/app-sections/phone-P9-operations-toolbar.png`), with the operand line hidden to make it fit and a
pixel-level height budget against the navigation chrome (`ui-043`, `ui-149`). The tablet's pane drops to `groups` only
below 458 px, so at 820×1180 it is still rows of icons.

The owner's request supersedes the 2026-10-21 decision to keep the phone on icons.

## Interaction model

- **Precondition** — unchanged: each operation's own selection-count gate (CLAUDE.md, Interaction Model). The groups tier
  already reads the flat row's gates and never re-derives them (`ui-082`), so grouping changes no enablement.
- **Trigger** — at phone width and on narrow tablet panes the toolbar is the badge plus one row of launchers: **Combine**,
  **Arrange**, **Shape**, **To library**, the existing `ops-group-*` launchers and pop-outs. A tap opens a group's pop-out
  with labelled members; tapping a member runs it, or opens its own popover (Align, Fillet/Chamfer, Repeat…) where it opens
  today.
- **Feedback** — unchanged from `ui-082`: a launcher shows a count badge of members that can run, and is disabled, titled
  with its lead member's reason, when none can.
- **Tier thresholds** — phone: `groups` at every phone width. Tablet and laptop: raise `OPS_ICONS_MIN_PANE_PX` so a pane
  too narrow for icons in **one** row uses `groups` rather than wrapping icons onto two or three rows. Pick the number by
  measuring the one-row icon width, the same way `ui-079` measured the current constants, and record the measurement in
  the constant's comment.
- **Placement** — n/a.
- **Selection response** — n/a.
- **Selection count** — unchanged per operation; the launcher badge counts members whose gate is open.
- **Small-screen behavior** — phone (390 px): badge plus one row of four launchers, about 216×100 px instead of
  216×190 px. With the room freed, the operand line (`ops__operands`, "Subtract keeps the first…") comes back at phone width
  instead of being hidden behind a long-press. Tablet (820 px): launchers whenever icons would wrap. Laptop: unchanged.

## Documentation

- **Page** — `docs/mobile.md` (phone layout) and `docs/booleans.md` (where Union / Subtract / Intersect are found on a
  phone).
- **Example** — "On a phone, select two bodies, tap **Combine** at the top left of the 3D view, then tap **Subtract**.
  The body you selected first keeps its shape and the second is cut out of it."
- **Media** — re-shoot the phone toolbar stills in the `e2e/docs/*.docs.js` that produce them
  (`grep -l "operation-union\|ops-group" e2e/docs`) and re-run `design/app-sections/capture.mjs` (P9, and the phone
  overview).

## Affected files

- `src/stores/panelLayout.js` — the phone branch returns `opsTier: 'groups'`; `OPS_ICONS_MIN_PANE_PX` re-measured; spec.
- `src/components/viewport/OperationsToolbar.vue` — the `@media (max-width: 640px)` compaction block (the `ui-043`,
  `ui-145`, `ui-149` height budget) shrinks or goes, since launchers fit in one row; the operand line's phone hide is
  removed.
- `src/components/viewport/OperationsGroupPopover.vue` — check the pop-out fits at 390 px (full-width rows, 44 px tall)
  and sits above the phone's bottom sheets.

## Proposed fix

1. Phone branch of `panelLayoutFor`: `opsTier: 'groups'`.
2. Measure the one-row icon width and raise `OPS_ICONS_MIN_PANE_PX` to it.
3. Remove the phone-only compaction rules that only existed to fit three rows of icons above the navigation chrome. Keep
   the gizmo reserve.
4. Let `ops__operands` show at phone width again if it fits in one or two lines; otherwise keep the long-press route.

## Effort

M (a few hours, most of it re-measuring and re-running the phone fit specs)

## Testing

- **Unit:** `src/stores/panelLayout.spec.js` — phone returns `groups`; the new icons threshold at its boundary.
  `OperationsToolbar.spec.js` — a phone-width mount renders launchers, not the flat row.
- **E2E (navigates to `/`):** update `e2e/phone-toolbar-chrome-fit.e2e.js` (toolbar bottom clears the navigation chrome
  with a body selected and the Inspector sheet open) and `e2e/panel-tiers.e2e.js` (tier per width). In
  `e2e/boolean-operations.e2e.js`, the phone project now runs Union and Subtract through **Combine**. Snapshot at all three
  viewport projects.
- **Engines:** the booleans run through the kernel worker and render, so all three engines.
- **Existing specs to re-run:** every e2e spec that clicks an `operation-*` button at the phone project; each must open
  its group first (search `e2e/` for `operation-` and `chromium-phone`/`webkit-phone` skips).
- **Acceptance scenarios:** 4 (Boolean gating), 5 (Hidden-part boolean), 16 (Mirror a body), 26 (Import an STL and
  subtract), 32 (Merge two groups and cut), all at phone width.
- **Closed findings to re-run:** `ui-043` (toolbar overlapping the navigation chrome at phone), `ui-145` (Align and Split
  at tap size), `ui-131` (rotate dial readout under the toolbar on phone), `ui-082` (group pop-outs and the shared
  `openPopout` slot).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

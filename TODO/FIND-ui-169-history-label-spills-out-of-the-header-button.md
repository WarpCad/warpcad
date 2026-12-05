---
title: The History button's label spills out of it at window widths from 641 to about 800 px
category: ui
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by testing-054
depends: []
status: open
---

## Problem

Between the phone layout (640 px and below, where the label is hidden) and about 800 px, the header squeezes the
History button until "☰ History" no longer fits: the glyph and text run over the buttons on either side, and at 720 px
the save status is cut off too ("Saved · 08:5"). Seen 2026-12-05 on a local production build at 720x900. Measured as
`scrollWidth` against `clientWidth` on `timeline-toggle`: at 641, 660, 700, 720 and 760 px, 42 px of box for 52 px of
content (Chromium and WebKit) or 62 px (Firefox); at 780 px, 50 for 56 (66 in Firefox); at 800 px only Firefox (70 for
76); clean at 820 px and at 640 px and below. An iPad in Split View lands in this range.

## Affected files

- `src/components/timeline/TimelineToggle.vue`, the header's width rules, `e2e/header-width-budget.e2e.js`

## Proposed fix

Hide the label (keeping the accessible name and the 44 px target) until the header has room for it, or let another
control give up width first. Check the save status at the same widths.

## Effort

S

## Interaction model

- **Precondition**: the app open in a window 641 to 819 px wide.
- **Trigger**: the History button in the header.
- **Feedback**: every header control's content stays inside its own box; History still opens the panel.

## Documentation

n/a: no new control and no changed behaviour. Check the header pictures in `docs/` for drift.

## Testing

E2E on `/` (`e2e/header-width-budget.e2e.js`): set the viewport to 641, 720 and 780 px and assert that no header
control has `scrollWidth` greater than `clientWidth`, on all three engines. Add the Responsive snapshot at phone,
tablet and laptop. **Acceptance**: re-drive the scenarios that open History at tablet width. **Regression surface**:
`ui-078` (header width budget), `ui-077` (version in the header).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

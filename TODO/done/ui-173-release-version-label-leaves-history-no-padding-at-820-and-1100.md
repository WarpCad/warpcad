---
title: With a release build's version label, History loses its padding at 820 px and, during an AI turn, at 1100 px
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by ui-169
depends: []
status: done
---

> **Shipped as:** History was the only header button allowed to shrink, so it is now `flex: none` and the save status
> cuts its text off instead. The version stacks under the title up to 859 px (was 819), and up to 1139 px while the
> working chip shows (was 1099). The 820 px shortfall reproduced as described (63 px of box). The 1100 px one did not
> with a "Saved · HH:MM" status (History measured 84 px); it reproduced with a longer message, such as
> `Exported union-1.stl — 278 triangles` (80 px). Tablet pictures in `docs/` were regenerated.

## Problem

A deployed build's header label (`v1.30.0 · d9f8e8a`) is wider than a local build's (`v1.30.0 · dev`), and the header's
width budgets were measured with the short one. Measured 2026-12-05 on a local production build with the label text set
to the long form, in Chromium, WebKit and Firefox:

- **820 px, idle:** History is 63 px of box (`clientWidth`) against 82 or 83 from 840 px up. The glyph sits against the
  left border. Firefox reports 73 px of content in the 63.
- **1100 px, while the Assistant works** (the chip has its words there): History is 58 px, with 60 px of content
  (70 in Firefox). It is back to 82 at 1140 px.

Nothing is painted over another control in either case. `ui-169` fixed the 641 to 819 px range and left 820 px and up as
it was, apart from the working chip below 1100 px.

## Affected files

- `src/views/AppView.vue` (the header's width rules), `src/components/timeline/TimelineToggle.vue`,
  `e2e/header-width-budget.e2e.js`

## Proposed fix

Buy the missing 20 to 24 px at those two widths without hiding a word at the reference tablet, for example by stacking
the version under the title up to about 860 px, and below about 1140 px while the working chip shows.

## Effort

S

## Interaction model

- **Precondition**: a build with a version and commit in the header, in a window about 820 px wide, or about 1100 px
  wide while an AI turn runs.
- **Trigger**: none; this is how the header is drawn.
- **Feedback**: History keeps the padding it has at 900 px.

## Documentation

n/a: no new control. Check the tablet header pictures in `docs/` for drift.

## Testing

E2E on `/` (`e2e/header-width-budget.e2e.js`): with the release-length label, no header control has content wider than
its box at 820 and 840 px idle and at 1100 and 1120 px during a turn, on all three engines, with a snapshot at phone,
tablet and laptop. **Acceptance**: re-drive scenario 12 at 820 px. **Regression surface**: `ui-077`, `ui-078`, `ui-169`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

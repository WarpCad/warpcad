---
title: On a 320 px wide phone the File button runs under the Assistant button
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-227)
depends: []
status: done
---

> **Shipped as:** gaps alone could not fit 320 px (the five buttons and the save dot need about 296 px), so the title
> block gives way instead: below 390 px the version wraps under the title, below 375 px the block leaves the row (still
> read out) and Help shows the version label, and while the working chip is in the row it steps out up to 429 px. The
> fault was wider than reported: with a release-length label it reached 362 px (375 px with a longer version), and with
> the chip up it was still there at 390 px. Owner question on the choice in `TODO/OWNER.md` §2.

## Problem

At 320 x 568 the header's **File** button (x 237 to 285) and **Assistant** button (x 270 to 314) overlap by 15 px, so
the right of **File** is under the Assistant and a tap there opens the Assistant. Measured on `chromium` against a
production build with the version label's `· dev` removed; with it, the overlap is 20 px. `ui-078` budgeted the header
at 390 px only.

## Affected files

- `src/views/AppView.vue`

## Proposed fix

Under about 360 px, give the header less to hold: tighten its gaps or shorten the title block, keeping every button at
tap size.

## Interaction model

- **Precondition:** a phone about 320 px wide. **Trigger:** the header's **File** and **Assistant** buttons.
- **Feedback:** each opens its own menu or sheet wherever it is tapped.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** this is the smallest phone.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** `e2e/header-width-budget.e2e.js`, navigating to `/` at 320 x 568: no two header buttons overlap.
- **Viewports and engines:** 320 x 568, all three engines.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

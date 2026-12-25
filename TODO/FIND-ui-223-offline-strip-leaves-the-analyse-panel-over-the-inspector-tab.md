---
title: While the offline strip shows, the Analyse panel covers the Inspector tab
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found driving ui-215)
depends: []
status: open
---

## Problem

On a phone's first visit the "WarpCad is ready to work offline" strip takes about 52 px at the foot and the app
shortens. The Analyse panel is placed from the window's foot, not the app's, so it then covers the Inspector's tab until
**OK** is tapped. Seen at 390 x 844 on `chromium` and `webkit` against `vite preview` (the e2e runs block the service
worker, so no spec sees it). The Tilt test's sheet and the other bottom sheets placed from the window were not checked.

## Affected files

- `src/components/viewport/AnalysisPanel.vue`, and wherever the strip's height can be published
  (`src/styles/semantic.css`)

## Proposed fix

Publish the strip's height on the root while it shows and add it to the phone sheets' `bottom`.

## Interaction model

- **Precondition:** the strip showing and an Analyse panel open on a phone. **Trigger:** the Inspector's tab.
- **Feedback:** the Inspector's sheet opens.
- **Placement, selection response, selection count:** n/a.
- **Small-screen behavior:** phone; check the Tilt test's and Overlap's sheets.

## Documentation

- **Page:** none expected.

## Effort

S

## Testing

- **E2E spec:** a spec with `serviceWorkers: 'allow'` (as `pwa-update`), navigating to `/`, phone projects: with the
  strip up and the panel open, the Inspector's tab is topmost.
- **Viewports and engines:** phone, all three engines.
- **Acceptance scenarios this could break:** 40.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

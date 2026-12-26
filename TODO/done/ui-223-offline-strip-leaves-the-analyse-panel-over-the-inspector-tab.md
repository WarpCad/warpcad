---
title: While the offline strip shows, the Analyse panel covers the Inspector tab
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found driving ui-215)
depends: []
status: done
---

**What shipped 2026-12-26.** The strip's measured height is written on the root as `--layout-app-strip-height`
(`UpdateToast.vue`), and each phone sheet placed from the window's foot adds it to its `bottom`: Analyse, Tilt test,
Overlap, Hinge between, Repeat, the Assistant's, and the navigation popup over an Analyse panel. Library, Inspector,
History and the navigation controls are inside the app and already followed it. Tests: `e2e/offline-strip.e2e.js`. The
Assistant's sheet still covers the strip at tablet width, filed as `ui-228`; the Library under an Analyse panel, which
needs no strip, as `ui-227`.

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

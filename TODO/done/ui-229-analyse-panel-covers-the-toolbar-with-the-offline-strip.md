---
title: On the smallest phone the Analyse panel overlaps the Operations toolbar when the offline strip is up
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-223)
depends: []
status: done
---

**What shipped 2026-12-27.** As proposed: on a phone the panel's `max-height` is `50dvh` less
`--layout-app-strip-height`, so its top stays where it is with no strip. 160 px of it stays in a window too short for
both. All six kinds overlapped the toolbar by 28 px at 320 x 568; each now starts 25 px below it. At 390 x 844 nothing
overlapped, and with the strip up the panel is now 53 px shorter there too. Tests: `e2e/offline-strip.e2e.js`, phone
projects. Filed `ui-237` and `ui-238`.

## Problem

At 320 x 568 with the offline or update strip up, the Analyse panel overlaps the bottom 28 px of the Operations toolbar. Found driving `ui-223`.

## Affected files

- the Analyse panel's styles (`max-height`)

## Proposed fix

Reduce the panel's `max-height` by `--layout-app-strip-height`.

## Testing

- **E2E spec:** `e2e/offline-strip.e2e.js`, 320 x 568, all three engines.
- **Acceptance scenarios this could break:** 40.
- **Documentation:** none; no control changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

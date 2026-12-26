---
title: On the smallest phone the Analyse panel overlaps the Operations toolbar when the offline strip is up
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while driving ui-223)
depends: []
status: open
---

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

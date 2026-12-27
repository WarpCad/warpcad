---
title: The two-axis Lighten test sometimes runs out of Lighten's 5 minutes under load
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (seen landing ui-234). Parked 2026-12-27 (filing bar): failed once, passed alone (NOTICED.md)
depends: []
status: deferred
---

## Problem

`e2e/analysis-panel.e2e.js`, `core-156`'s "the bracket as it sits: in two sketches", failed once on `firefox-laptop` in a
landing run with seven workers: `analysis-panel-lands` read "A mesh, not editable: the 5 minutes allowed ran out before
straight pockets were checked." where it expects "Editable: N pockets in two sketches". The test itself took 141 s. It
passed alone on the one-worker re-run. Why the allowance reads as spent after 141 s has not been looked into.

## Affected files

- `e2e/analysis-panel.e2e.js`
- the pocket stage's time allowance, if it is measured wrongly

## Proposed fix

Find out how the 5 minutes are counted. If a busy machine can spend them, give the test a longer allowance through its
injected options; if the count is wrong, fix the count.

## Testing

- **E2E spec:** `e2e/analysis-panel.e2e.js` on `firefox-laptop`, repeated under load.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: The heavy share link's copy test sometimes reads an incomplete shared view on firefox-phone
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (seen landing ui-235). Parked 2026-12-27 (filing bar): failed once, passed alone (NOTICED.md)
depends: []
status: deferred
---

## Problem

`e2e/share-link-heavy.e2e.js`, "Make my own copy → Replace loads the heavy project without freezing the tab"
(`core-129`), failed once on `firefox-phone` in a landing run: `shared-view` read `data-state="incomplete"` (after
`opening`) until the 80 s limit instead of `ready`. It passed alone on the one-worker re-run, and passed in the landing
run an hour earlier on the same `src/`. The machine load line read idle (6.9 of 14 CPUs, 7 workers). `incomplete`
suggests the build's own 20 s limit (`core-123`) ran out under seven workers rather than the page hanging; this has
not been checked.

## Affected files

- `e2e/share-link-heavy.e2e.js`
- the shared project's build worker, if the limit turns out to be too short for a slow machine

## Proposed fix

Find out why the view reads `incomplete`. If the 20 s build limit ran out, size the test's link so that it builds well
inside the limit under load, or raise the limit for the test alone.

## Testing

- **E2E spec:** `e2e/share-link-heavy.e2e.js` on `firefox-phone`, repeated under load.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

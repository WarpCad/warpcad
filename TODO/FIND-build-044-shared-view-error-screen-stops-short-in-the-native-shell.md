---
title: Fill the screen with the shared-view error screen in the iOS shell
category: build
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: []
status: open
---

> Filed 2026-12-13 from a `/run-todos` batch run.

## Problem

In an iOS 26.0 Simulator debug build of `../warpcad-native`, the *Can't show this shared project* screen (and its
*No network* variant) stops short of the bottom and leaves a dark band about 290 px tall out of 2622 px. It happens
with and without the `build-043` change. Not checked in a browser. Not checked whether other screens in the shell do
the same.

## Where the fix likely belongs (cause unconfirmed)

Most likely `../warpcad-native`. In the screenshot the page is in the light theme and the band is dark, the colour
of the shell's `backgroundColor` (`#10131a`) rather than the page's light background, so the web view's page seems
not to reach the bottom of the screen. The shell builds its window from that config and no iOS web view inset or
frame setting was found. The band is also close to the top and bottom safe areas added together.

The web side is not ruled out: the screen is sized by `height: 100%` from `html` down to `.app`, and `index.html`
sets `viewport-fit=cover`. Compare with the editor and the loaded Shared view in the same build first.

## Affected files

- `../warpcad-native/src-tauri/src/lib.rs` (window setup), `../warpcad-native/src-tauri/tauri.conf.json`
- Only if the web side is at fault: `src/styles/reset.css`, `src/views/AppView.vue` (`.app`),
  `src/components/layout/SharedView.vue`

## Proposed fix

Reproduce in the Simulator, then read the page's `innerHeight` and the web view's frame to see which is short. Fix it
where the measurement points. A `warpcad-native` change is committed there and never pushed.

## Interaction model

n/a: layout only, no control, trigger or selection changes.

## Documentation

None: no user-visible control changes.

## Effort

S.

## Testing

The iOS Simulator: open a link to a missing gist, and again with no network, and confirm the page fills the screen,
in the light and dark themes. If `src/` changes, the gist-share E2E spec at all three viewports, with `webkit`.

**Acceptance scenarios:** 30. **Closed findings to re-run:** `build-043`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

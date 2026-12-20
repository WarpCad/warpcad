---
title: The native app still says "this browser" and "Download", and shows a Check for updates button that cannot work
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped, a little wider than proposed.** The wording guard found more strings than the finding lists, so the WebGL,
> image-preparation and blocked-storage errors were reworded too; the rest (web-only paths and text sent to the model)
> are on the guard's allow-list with the reason. The one helper is `hostWord()` in `storage/secretPlace.js`. Scenario 28
> needs a real device (`testing-011` owns its first run), so it was not driven.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`ui-188` made the four secret-pasting screens say where the secret really is. The same class of wording is left in
places it did not list, and one control is dead in every native app. All five platforms.

1. **A wrong action label.** `ReplaceConfirmDialog.vue:91` reads
   `mode === 'native' ? 'Save yours first' : 'Download yours first'`. The shell's mode is `'native-app'`
   (`fileSystem.js:107`), so in the app the button says "Download yours first" while it saves to Documents. Same dialog,
   `:48` and `:51`: "the copy this browser keeps", "the project this browser has open".
2. **Token notes.** `SaveAsGistDialog.vue:73` and `SaveAsSnippetDialog.vue:56`: "The token is kept in this browser
   only", although the connect dialog they lead to now says "in this app".
3. **Failure and storage lines.** `core/gistMessages.js:96` and `core/snippetMessages.js:87` ("Your project is still
   saved in this browser."), `storage/autosave.js:95-96` ("browser storage").
4. **A dead button.** Help's **Check for updates** (`HelpSheet.vue:360-369`) always renders. In the shell `startPwa`
   returns before `store.attach` (`pwa.js:50`), so a click can only answer "Updates are not available in this browser or
   build". `docs/native-apps.md` says the app has no update banner; it says nothing about this button.

Confirmed in code. `M19-testing-035` row 9 is a driven read of native wording and would reach these only if the driver
opens each dialog.

## Affected files

- `src/components/storage/ReplaceConfirmDialog.vue:48-51`, `:91`
- `src/components/storage/SaveAsGistDialog.vue:73`, `SaveAsSnippetDialog.vue:56`
- `src/core/gistMessages.js:96`, `src/core/snippetMessages.js:87`, `src/storage/autosave.js:95-96`
- `src/components/layout/HelpSheet.vue:360-369`, `src/stores/appUpdate.js:113-116`
- `src/storage/secretPlace.js` (`webStoragePlace`), `src/components/secretWording.spec.js`

## Proposed fix

- The button label tests `fileCapabilities.canSaveInPlace` (true for both native modes), not one mode name.
- The two token notes use `webStoragePlace()`.
- One helper beside `secretPlace` for "where the project is kept" (`in this browser` / `in this app`), used by the two
  message modules (passed in, they are framework-free core), the autosave error and the Replace dialog.
- In the shell, replace the Check for updates button with one line: "Updates come from the App Store" (or the platform's
  store; a neutral "from the store you installed it from" avoids a platform table). The version line stays.
- Extend `secretWording.spec.js` into a wording guard: no component or message string contains "this browser" or
  "Download" outside an allow-list that names why.

## Interaction model

- **Precondition:** the page runs in the native shell. **Trigger:** none new; Help shows a line where the button was.
- **Feedback:** the Replace dialog's button reads "Save yours first"; the notes read "in this app".
- **Placement / Selection response / Selection count:** n/a. **Small-screen behavior:** same as desktop.

## Documentation

`docs/native-apps.md`: one sentence that updates come from the store and Help shows the version only. No new picture.

## Effort

S

## Testing

- Unit: the wording guard; `ReplaceConfirmDialog.spec.js` for the three modes; `gistMessages.spec.js` with the place
  passed in.
- E2E at `/`: `e2e/native-shell.e2e.js` (the faked shell): Help has no `pwa-check-update` and shows the store line; the
  Replace dialog's button reads "Save yours first". Chromium only across the three viewports (text, no canvas or
  storage), with the existing Help snapshot refreshed.
- **Acceptance scenarios:** 28. **Closed findings to re-run:** `ui-188`, `build-040`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

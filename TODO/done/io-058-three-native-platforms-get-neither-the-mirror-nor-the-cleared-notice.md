---
title: The Android, Windows and Mac apps get neither the app-data mirror nor the "storage was cleared" notice
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped:** as proposed. `bootStorage` asks `nativeMirrorRuns()` instead of testing `native`, and the native
> notice reads *WarpCad's saved data in this app was cleared.* (the browser's sentence is unchanged). The notice
> still depends on a flag kept in web storage, so clearing all of it stays silent:
> [`io-064`](../FIND-io-064-the-cleared-notice-flag-is-lost-with-the-data-it-guards.md).

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

Two decisions meet and leave a gap. `io-028` added the browser's notice for storage that was cleared behind the app's
back and said not to run it in the native shell, "because `io-015` owns durability there". `io-015`'s mirror of the
autosave into app data runs in the iOS app only (`nativeMirror.js:30-43`, `iosGate`). `bootStorage` skips the watch for
every native shell (`useStorageBoot.js:48-54`, `if (!native)`).

So on Android, Windows and macOS, if the web view's storage is emptied (a system "clear storage", a WebView2 profile
reset, a restore without the profile), the app opens with an empty project and says nothing. The browser build would
show `CLEARED_DATA_MESSAGE`.

- **Platforms:** Android, Windows, macOS. **Status:** confirmed in code. Low likelihood on desktop; on Android "Clear
  storage" is one tap in system settings.

## Affected files

- `src/composables/useStorageBoot.js:48-54`
- `src/storage/nativeMirror.js:30-43`
- `src/storage/persistentStorage.js` (the watch and its message)

## Proposed fix

Skip the watch only where the mirror is active. `bootStorage` asks the mirror whether it runs here (the same `iosGate`
answer) instead of testing `native`; everywhere else, shell or browser, the cleared-storage notice applies. Extending
the mirror to the other shells is the larger alternative and belongs with `M19-build-037` / `M19-build-038` if the owner
wants it; this task does not need it.

The notice's wording says "this browser"; take the place phrase from the helper `ui-190` adds (or `webStoragePlace`'s
"in this app") so the message is right in a shell.

## Effort

S

## Testing

- Unit: `useStorageBoot.spec.js`: native with platform `ios` does not start the watch; native with `android`, `windows`
  or `macos` does; a browser does (unchanged). `persistentStorage.spec.js` for the wording per place.
- E2E at `/`: one case in `e2e/native-restore.e2e.js` with the faked shell reporting `android` and the storage flag
  showing a cleared store: the notice appears. Chromium, WebKit and Firefox (it reads IndexedDB and the flag store), one
  viewport each from the pair.
- No new control: Interaction model does not apply. **Documentation:** `docs/native-apps.md`, one sentence.
- **Acceptance scenarios:** 10, 28. **Closed findings to re-run:** `io-015`, `io-028`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

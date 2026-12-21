---
title: The "storage was cleared" notice cannot fire when all web storage is cleared, because its flag is stored there
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-20 while closing io-058
depends: []
status: done
---

> **What shipped (2026-12-21).** The shell keeps the second flag itself, through two commands with no arguments
> (`saved_before_get`, `saved_before_set`; `warpcad-native/src-tauri/src/saved_flag.rs`) that touch one file,
> `saved-before`, in the app's data folder. No capability was widened: `desktop.json` still grants no app folder and
> `desktop_capabilities_never_grant_the_app_folders` is unchanged. The page side is `src/native/savedFlag.js`, not
> `src/native/files.js`. The second copy covers loss of the web view's storage while the app's data survives; it does
> not cover Android's **Clear storage**, which removes both. The built app has not been driven (`TODO/OWNER.md` M48).

> Filed 2026-12-20 while closing [`io-058`](io-058-three-native-platforms-get-neither-the-mirror-nor-the-cleared-notice.md).

## Problem

The notice fires when the autosave database opens empty and `warpcad.savedBefore` is set
(`useStorageBoot.js`, `watchPersistence`). The flag is in `localStorage` (`persistentStorage.js`, `SAVED_BEFORE_KEY`),
which is web storage like the IndexedDB it guards. A system **Clear storage**, a profile reset or a whole-origin
eviction removes both, and the app then opens empty and says nothing. The notice only fires when IndexedDB is lost
and `localStorage` survives, which is also what its specs set up.

- **Status:** read from the code. Not reproduced on a device.

**The desktop shell cannot reach app data today** (`build-047`, 2026-12-21, in `warpcad-native`): `desktop.json` no
longer grants `$APPDATA`, because nothing on macOS or Windows used it. Keeping the flag there means granting it again in
that file, as narrowly as the flag needs, and changing the cargo test `desktop_capabilities_never_grant_the_app_folders`.
The faked shell in the web specs does not enforce capabilities, so a green E2E run does not show that the real app may
read the flag.

## Affected files

- `src/storage/persistentStorage.js` (`hasSavedBefore`, `markSavedBefore`)
- `src/composables/useStorageBoot.js`
- `src/native/files.js` (existing app-data reads and writes)
- `../warpcad-native/src-tauri/capabilities/desktop.json`, `src-tauri/src/lib.rs` (the app-data scope and its test)

## Proposed fix

In a native shell, keep the flag in app data as well as in `localStorage`, and read either. A browser has no store
that survives its own eviction, so leave the browser as it is and say so in `docs/save-load.md`. An Android system
**Clear storage** also removes app data, so it stays silent there; say which cases the native copy covers.

## Effort

S

## Testing

- Unit: `useStorageBoot.spec.js`: with `localStorage` empty and the app-data flag present, a native shell reports the
  cleared notice; a browser does not.
- E2E at `/`: one case in `e2e/native-restore.e2e.js`, faked `windows` shell, app-data flag seeded, web storage empty.
  Chromium, WebKit and Firefox, one viewport each from the pair.
- No new control. **Documentation:** one sentence each in `docs/native-apps.md` and `docs/save-load.md`.
- **Acceptance scenarios:** 10, 28. **Closed findings to re-run:** `io-028`, `io-058`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: On Android and Windows the app cannot save the API key or GitHub token
category: io
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18).** `chooseCredentialStore` takes the platform: iOS and macOS get the Keychain store, Android,
> Windows, any other name and the plain browser get the IndexedDB store. A native build whose target names no platform
> (a bare `tauri` build, or the e2e fake) asks the shell's `shell_info` on first use, and falls back to IndexedDB if
> it cannot answer; `createAiKeyStore.description` became a getter so the sheet's wording follows that late answer.
> A failed write on iOS or macOS is still refused. The e2e fake Keychain now fails off Apple, as the Rust one does.
> `docs/privacy.md` and `docs/ai-partner.md` say where the key lives on each platform. The two `warpcad-native`
> rows (`build-037` item 4, `build-038`) and the `keychain.rs` comment were reworded only.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`chooseCredentialStore` (`src/storage/tokenStorage.js:262-270`) picks the Keychain store for every native shell. Off Apple
platforms the shell's Keychain commands always fail (`../warpcad-native/src-tauri/src/keychain.rs:124-140`).
`createKeychainCredentialStore.read` falls back to the browser store, but `write` (`:213-216`) does not, so it rejects.

On Android and Windows the Anthropic key therefore lasts for the session only, and connecting a GitHub repository fails.
Read in code; `keychainCredentials.spec.js:92` pins the rejection.

The comment in `keychain.rs`, `build-037` item 4 and `build-038` all say the page "keeps its browser store", so the
owner question in those two rows rests on something that is not true today.

## Affected files

- `src/storage/tokenStorage.js`, `src/storage/keychainCredentials.spec.js`, `src/native/shell.js` (the platform)
- `../warpcad-native/TODO/M19-build-037-…`, `M19-build-038-…` (wording only)

## Proposed fix

Use the Keychain store only when the shell reports iOS or macOS, and the browser store otherwise. Keep rejecting a failed
write on Apple platforms: falling back there would silently put a secret in IndexedDB. Correct the two native rows. The
choice of Android Keystore or Credential Manager stays with them.

## Interaction model

No control changes. Saving a key works instead of failing.

## Documentation

`docs/privacy.md`: check that it says where the key is kept on each platform.

## Effort

S

## Testing

- Unit: store choice for `ios`, `macos`, `android`, `windows` and the browser.
- E2E at `/`: extend `e2e/native-keychain.e2e.js` with a fake Android shell that saves a key and reloads. All three
  engines (IndexedDB).
- Must land before `build-037` and `build-038`. **Acceptance scenarios:** none. **Closed findings to re-run:** `ai-025`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: The native app says a key is stored in this browser, or names the wrong device
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: [io-053]
status: done
---

> **What shipped (2026-12-18).** One module, `src/storage/secretPlace.js`, turns a credential store's `location` (and, for
> the Keychain, its new `platform`) into the one phrase every screen uses: *in this browser*, *in this device's Keychain*
> (iOS: the shell reports only `ios`, so an iPhone and an iPad read the same), *in this Mac's Keychain* (macOS), *in this
> app* (Android, Windows, or a native build that names no platform). The key sheet (`assistant.keyPlace`), the repository
> dialog (`hosted.credentialPlace`) and `aiKey.description` follow the store that really holds the secret; the gist and
> snippet dialogs use web storage's phrase (*in this app* in the native shell, as `ai-025` keeps those tokens there). The
> Disconnect notes say "deleted from this …" the same way. No control changed.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

In the native app the Anthropic key and the repository token are in the Keychain, but the screens where they are pasted
say otherwise: `ai/KeySheet.vue:172` and `:230` ("Stored only in this browser"), `storage/ConnectDialog.vue:142` ("this
browser's IndexedDB") and `:211` ("Token saved in this browser"). `src/storage/aiKey.js:47` says "this iPhone's Keychain"
on iPads and Macs too. A wrong privacy statement at the moment someone pastes a secret is worth fixing.

## Affected files

- the three files above; `storage/GistConnectDialog.vue`, `storage/SnippetConnectDialog.vue`

## Proposed fix

One phrase from the credential store's `location` and the platform name (`src/native/shell.js`), used by every dialog:
"in this browser", "in this iPad's Keychain", "in this app". Gist and snippet tokens stay in web storage by decision
(`ai-025`), so in the native app theirs reads "in this app". After `io-053`, which settles where Android and Windows keep
them.

## Interaction model

No control changes; the wording does. **Small-screen behavior:** check the longer phrase wraps at 390 px.

## Documentation

`docs/privacy.md`: use the same phrases.

## Effort

S

## Testing

- Component specs per location and platform. E2E: extend `e2e/native-keychain.e2e.js` for the sheet's text, phone and
  laptop, rotating pair.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `ai-025`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: The native app says a key is stored in this browser, or names the wrong device
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: [io-053]
status: open
---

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

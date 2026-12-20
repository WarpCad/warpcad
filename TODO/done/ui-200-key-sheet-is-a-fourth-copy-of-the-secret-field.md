---
title: The Anthropic key sheet is a fourth hand copy of the uncontrolled secret field
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped:** as proposed. `KeySheet.vue` destructures `useTokenField()` under its old names (`keyInput`, `keyFilled`, `wipeKey`, `onKeyInput`), so the template and `KeySheet.spec.js` did not move. The guard is a new `src/components/secretField.guard.spec.js`: every component with a `type="password"` input must call `useTokenField()` and may not empty an input itself.

## Problem

A secret field in this app is uncontrolled on purpose: the value never enters reactive state, only a flag that says the
field has something in it, and the field is wiped through its element. `ui-187` put that logic in
`src/composables/useTokenField.js`, used by `TokenConnectDialog.vue` and `ConnectDialog.vue`.

`KeySheet.vue`, which takes the Anthropic key, still has its own copy: `keyFilled`, `keyInput`, `wipeKey()`,
`onKeyInput()` and the focus-after-`nextTick` (`:64-73`, `:83`, `:98`, `:104-111`, `:134`), with the same bodies as the
composable's `tokenFilled`, `tokenInput`, `wipe`, `onInput` and `focus`. Its header says it was "copied from
`ConnectDialog.vue`". `ui-187`'s closing note calls `ConnectDialog.vue` "the third copy" and does not mention this
one; OWNER.md Q224 covers other near-copies, not this.

- **Cost:** a change to how a pasted secret is read and wiped has two places to land, and the one that would be missed
  holds the most valuable secret in the app. Confirmed by reading both files.

## Affected files

- `src/components/ai/KeySheet.vue:64-134`
- `src/composables/useTokenField.js`

## Proposed fix

Use `useTokenField()` in `KeySheet.vue`. Keep the template ref name and the `@input` handler name so the template and
the tests do not move. No behaviour change.

## Effort

S

## Testing

- Unit: `KeySheet.spec.js` stays green unchanged (the wipe after Save, after Cancel and after a refused key; the value
  never in a `ref`). Add one assertion to `src/components/secretWording.spec.js` or a new small guard: no component
  other than through `useTokenField` assigns `.value = ''` on a password input.
- E2E at `/`: the existing key-sheet flow in `e2e/` with the Messages endpoint mocked stays green on the rotating pair.
  Never a real key.
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 24 (mocked). **Closed findings to re-run:** `ui-187`, `ui-188`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

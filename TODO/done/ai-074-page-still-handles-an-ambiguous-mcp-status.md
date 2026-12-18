---
title: The page still handles an "ambiguous" MCP status that no host sends
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from `ai-067`
depends: []
status: done
---

> **Shipped 2026-12-17:** `ambiguous` is gone from the `bridge` union, the chip, the connect sheet, the no-key card's list and the `StatusMessage` type. `applyStatus` reads an older host's `ambiguous` as `connected` (the recommended one line); `parseHostMessage` still accepts that value so the message is not dropped, and its fixture stays as the older-host case. No spec pinned the old chip or sheet wording, so none was deleted; the route spec's expectation for that fixture changed from `ambiguous` to `connected`. No docs had the wording.

> Filed 2026-12-17 by `ai-067`, which removed the last host that sent it.

## Problem

`ai-059` took the one-client rule out of the web hosts and `ai-067` took it out of the native host, so neither
`mcp/bridge.js` nor `src-tauri/src/mcp/gate.rs` ever sends `connection: 'ambiguous'` now. The page still has a state,
wording and styling for it:

- `src/components/ai/BridgeChip.vue:25` and `:34` (*MCP routing · ambiguous*, a warning tone)
- `src/components/ai/ConnectClaudeCode.vue:74` (a sheet line)
- `src/stores/aiChat.js:102-110` (the `bridge` union and its comment)
- `src/stores/assistant.js:125` (the no-key card's list)
- `src/composables/useLiveBridge.js:148` (`applyStatus`)
- `src/ai/bridge/protocol.js` (`StatusMessage.connection`) and `src/ai/bridge/__fixtures__/hostMessages.js`
- `e2e/fixtures/nativeShell.js` (`'ambiguous'` in the fake host's `connection` type)

Dead branches that read as live ones mislead the next person, and the wording tells users to disconnect a client.

## Affected files

The list above, and the specs that pin each branch.

## Proposed fix

Remove `'ambiguous'` from the state union, `applyStatus`, the chip and the sheet, and the protocol's `StatusMessage`
type. A host that still sent it (an older native build) would then fall through to `enabled`; decide whether to map it to
`connected` in `applyStatus` for that case (recommended: yes, one line, since an older host with two clients is connected
in every way that matters now). Delete the specs and fixtures that pin the old wording.

## Interaction model

No control changes. **Feedback:** unchanged for every state a host sends today.

## Documentation

None: no user-visible text changes (the wording removed is for a state that cannot occur).

## Effort

S

## Testing

- Unit: the chip, sheet and `applyStatus` specs lose the `ambiguous` cases; a new case sends `ambiguous` and expects *connected*.
- E2E: `e2e/native-mcp.e2e.js` (two clients) keeps passing; rotating pair.
- **Acceptance scenarios:** 25. **Closed findings to re-run:** `ai-067`, `ai-059`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

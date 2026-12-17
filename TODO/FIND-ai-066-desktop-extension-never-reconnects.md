---
title: The Claude desktop extension never finds WarpCad again after one failed call
category: ai
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: open
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

In `mcp/desktop-extension/server/forwarder.js`, `send()` returns the "not reachable" error at once when `endpoint` is
unset. Its `catch` clears `endpoint` after any network failure. Only `initialize()` searches for the app again, and
Claude desktop sends `initialize` once, when it starts the extension.

So one call made while WarpCad is closed, or after a timed lease has closed the listener, breaks the extension until
Claude desktop restarts. Starting Claude before WarpCad does the same. The error tells the user to "try again", and
`docs/mcp.md` ("Open the app and ask again; nothing needs restarting") promises it works.

Reproduced with a fake `fetch`: up, ok; closed, error; reopened, error on two further calls with no fetch attempted.

## Affected files

- `mcp/desktop-extension/server/forwarder.js` (`send`, `initialize`)
- `mcp/desktop-extension/server/forwarder.spec.js`

## Proposed fix

In `send`, when there is no endpoint and an `initializeMessage` is held, run `initialize` again (which searches the
ports), send `notifications/initialized`, and send the message once. Do the same after a network failure. Run it through
`sessionReady` so concurrent calls share one search. Keep `fixedEndpoint` from being searched, but let it retry.
Reuse the code the 404 branch already has. One caution: after a network failure the call may already have landed, so
retry automatically only when the connection was refused; otherwise reconnect and report.

The extension ships inside the Mac app (`npm run mcpb:build`, `bundle.resources` in `warpcad-native`), so the fix reaches
users with the next native build.

## Interaction model

No control changes. The existing error text becomes true.

## Documentation

None needed: `docs/mcp.md` already describes the fixed behaviour.

## Effort

S

## Testing

- `forwarder.spec.js`: closed then reopened on the same port; reopened on another port; started before the app; two
  concurrent calls make one search; a timeout is not resent.
- No e2e: the extension runs outside the browser.
- **Acceptance scenarios:** 25. **Closed findings to re-run:** `ui-180`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

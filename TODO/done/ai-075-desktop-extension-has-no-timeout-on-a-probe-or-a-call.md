---
title: The Claude desktop extension has no timeout on a probe or a call
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

**Shipped 2026-12-20 (extension 1.0.4).** As proposed, with three differences. `initialize` sent to a configured
address waits 10 s rather than 1.5 s, since there is no next port to try and the address may be a phone on Wi-Fi.
`close` has one 1 s limit for the search still running and the DELETE together. A timed-out call says *WarpCad did not
answer this call in time. The call may or may not have completed; check before repeating it*, whether or not the app
can be reached again. The stall was run before the fix (no `initialize` reply in 15 s behind a silent listener on 5184)
and after it (1.5 s).

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`forwarder.js` sends every POST with a bare `fetch` (`post`, `:171-195`); only `close` has a timeout. `discover`
(`:232-251`) walks ports 5184 to 5199 in order and awaits each probe.

- A program that holds a lower port, accepts the connection and never answers HTTP stalls the search for Node's default
  header timeout (about five minutes), although WarpCad is listening one port up. Claude Desktop's `initialize` gives up
  first, so the extension reads as broken. `reconnect()` shares one run, so every queued call waits behind it, and
  `close` awaits `sessionReady` and waits too.
- A call sent to an app that has hung is never answered; the model gets no error to relay.

Confirmed in code (no `signal` on the POST); the stall itself was not run. To confirm: `nc -l 5184`, start WarpCad (it
moves to 5185), start the extension.

Two smaller things in the same file, to settle in the same change:

- **The token-earning path has no honest user.** `postEarningToken` (`:205-214`) sends the token to a searched port
  that answers with the app's 401 text. The search covers `127.0.0.1` only, the extension runs on macOS and Windows
  only (`manifest.json` `platforms`), and on those the host never asks a loopback peer for a token (`warpcad-native`
  `gate.rs`, `LoopbackPolicy`). So the only listener that would answer a probe with that 401 is one imitating the app
  (or an iOS Simulator build on the same Mac, which a configured address covers). `ai-071`'s closing note records the
  401 as "a claim, not proof"; the fix is to delete the path and send the token only to the configured `endpoint`, as
  the setting's own description already says ("Needed only with a WarpCad address on another device").
- `NOT_OPEN_MESSAGE` (`:56-57`) says "on this Mac" on Windows too.

## Affected files

- `mcp/desktop-extension/server/forwarder.js:56-57`, `:171-214`, `:232-251`, `:377-400`
- `mcp/desktop-extension/server/forwarder.spec.js`, `mcp/desktop-extension/manifest.json` (version)
- `docs/mcp.md` (the extension section, if it mentions the token on a found address)

## Proposed fix

- `AbortSignal.timeout` on each probe (about 1.5 s; a timed-out probe moves to the next port) and on a forwarded call
  (about 70 s; the host's own limit is 60 s). A timed-out call answers with the existing "may or may not have
  completed" error and is not re-sent.
- Bound `close`'s wait on `sessionReady` with the same `CLOSE_TIMEOUT_MS`.
- Remove `postEarningToken` and `trustedUrl`; `mayCarryToken` becomes "a token and a configured endpoint".
- "on this computer" in the message. Bump the extension version.

## Effort

S

## Testing

- Unit: `forwarder.spec.js` with a fake `fetch` that never resolves: the search moves on and finds the app on the next
  port within the probe limit; a hung call returns the error once and is not re-sent; `close` returns within its limit
  while a probe hangs; a 401 with the app's text from a searched port gets no second request and no `authorization`
  header; a configured endpoint still gets the token.
- No e2e and no UI: Interaction model does not apply. **Documentation:** `docs/mcp.md` only if its wording changes.
- **Acceptance scenarios:** 25 (not re-driven; the forwarder is outside the page). **Closed findings to re-run:**
  `ai-066`, `ai-067`, `ai-071` (their specs).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

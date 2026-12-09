---
title: Let the live MCP host (npm start, npm run preview) serve sessionless 2026-07-28 clients
category: ai
kind: finding
priority: medium
model: opus
milestone: none — Findings table, owner request 2026-12-09
depends: [ai-059, ai-061]
status: done
---

> **Shipped 2026-12-09.** As proposed. Modern requests go to `createMcpHandler`; legacy to the session path. Sessionless links end on the idle sweep only (no ended-connection sweep, since a 2026-07-28 client holds no socket between calls). Link id is `peer:<ip>` plus the client name when sent; the native host uses `peer:<ip>` alone (matched in `ai-063`). The live `resources/read` of an unknown URI now throws `-32602`, as in the file server. Scenario 25 not hand-driven against a real Claude Code; covered by `e2e/ai-live-bridge-preview.e2e.js` in both protocol modes.

## Problem

`mcp/liveHttp.js` is the `/mcp` endpoint that `npm start` (Vite dev, `mcp/liveBridge.js`) and
`npm run preview` (`mcp/livePreview.js`) serve on port 5183. Everything in it is keyed on the
**`Mcp-Session-Id`** header:

- `createLiveHttpHandler` keeps a `sessions` map. A request with an unknown session id gets a 404;
  a request with none gets a new `WebStandardStreamableHTTPServerTransport` that waits for `initialize`.
- `bridge.openLink(id)` runs only in `onsessioninitialized`, so a client counts only once it has
  initialized.
- `createLiveServer`'s `tools/call` refuses with *"This MCP session has not finished initialising"*
  whenever `transport.sessionId` is undefined.
- Idle and ended-connection sweeps (`ai-023`, `ai-038`) close sessions by id.

MCP **2026-07-28** removes all of that: no `initialize`, no `Mcp-Session-Id`, no SSE resumability.
Each POST carries its version and capabilities in `_meta`, and `Mcp-Method`/`Mcp-Name` headers are
required. A 2026-07-28 client gets nothing from this host. It works today only because a client
may fall back to the 2025-11-25 handshake. See `ai-061` for the spec and SDK details.

The native app's host (`../warpcad-native/src-tauri/src/mcp/mod.rs`) already treats a client with no
session id as one link per peer address (`peer:<ip>`). The user expects the two hosts to behave the
same, so the dev host should use the same rule.

## Affected files

- `mcp/liveHttp.js:190-271`: request routing, sessions, sweeps
- `mcp/bridge.js`: link identity for sessionless clients (after `ai-059`'s any-number-of-clients queue)
- `mcp/claudeCodeStandIn.js`: a 2026-07-28 mode beside the current one
- `mcp/liveHttp.spec.js`, `mcp/bridge.spec.js`, `e2e/ai-live-bridge-preview.e2e.js`
- `docs/mcp.md`

## Proposed fix

1. **After `ai-059` and `ai-061` land.** `ai-059` (uncommitted in the working tree on 2026-12-09)
   removes the one-session rule, so this task doesn't need to reconcile client counts with it.
2. Route each POST with SDK 2.5.0's `isLegacyRequest`. Modern requests go to `createMcpHandler`
   (per-request, no session), building the server from the same `createLiveServer` factory. Legacy
   requests go to the existing session path, unchanged, or to `legacyStatelessFallback` if that
   keeps ai-038's ended-connection sweep working. Keep the origin/host gate (`createRequestGate`) in
   front of both.
3. **Link identity without a session.** A modern request is one link per `peer:<remote address>`
   plus `io.modelcontextprotocol/clientInfo.name` when the client sends it, matching the native host.
   It opens on its first request and closes on the idle sweep, because a 2026-07-28 client sends no
   DELETE. The chip's client count uses the same rule.
4. `tools/call` on the modern path never sees "not finished initialising". The link exists as soon
   as the request arrives.
5. Cache hints as in `ai-061`. The live `tools/list` is fixed per build: `public`. `resources/read`
   of the guide: `public`.
6. `claudeCodeStandIn.js` takes a `protocol: '2026-07-28' | '2025-11-25'` option, so e2e specs can
   drive both.

## Interaction model

n/a: no control changes. The Live MCP chip's client count and wording stay the same; only how a
client is counted changes. If the count would change visibly, for example a client that no
longer shows on DELETE, say so in the docs.

## Documentation

`docs/mcp.md` Live mode: one line saying which protocol versions the live host speaks, and that a
newer client shows as connected until about `SESSION_IDLE_MS` after its last call (no DELETE to end it).

## Effort

M

## Testing

- `mcp/liveHttp.spec.js`: a 2026-07-28 client (SDK 2.5.0 client) does `server/discover`,
  `tools/list`, a read call and a write call with no session id. A 2025-11-25 client still works
  alongside it. A modern request missing `Mcp-Method` gets the SDK's error, not a 500. The idle sweep
  closes a sessionless link.
- `e2e/ai-live-bridge-preview.e2e.js`: run its existing flow with the stand-in in both protocol
  modes, at `/` on the preview host. Chromium only (the HTTP endpoint is engine-independent; the tab
  half is unchanged).
- Drive scenario 25 with a real Claude Code against `npm start`.
- Acceptance: **25** (an MCP agent edits the project you have open).
- Closed findings re-run: `ai-023` and `ai-038` (a vanished client stops counting) on the legacy
  path, and their sessionless equivalent on the modern path.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

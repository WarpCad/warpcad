---
title: The local web MCP host adds a socket close listener on every request
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 by ai-090
depends: []
status: open
---

## Problem

`mcp/liveHttp.js` `serveLegacy` calls `socket.once('close', …)` on every request. On a kept-alive connection the
listeners pile up until the socket closes, one for each request it has carried, and Node prints
`MaxListenersExceededWarning: … 11 close listeners added to [Socket]`. Seen in the preview server's log while
driving scenario 25 for `ai-090`. The line is older than that task.

## Affected files

- `mcp/liveHttp.js`, `mcp/liveHttp.spec.js`

## Proposed fix

Add the listener only when the socket is not yet in the session's `sockets` set.

## Effort

S

## Testing

- **Unit:** twelve requests of one session on one kept-alive socket leave one `close` listener of the host's on it.
- **Acceptance scenarios this could break:** 25 (MCP live access).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: "The desktop extension says WarpCad is not reachable when a retried call may have landed"
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found by ai-095, filed by core-185's run)
depends: [ai-095]
status: open
---

## Problem

In `mcp/desktop-extension/server/forwarder.js`, a call answered with 404 (the app restarted and forgot the session) is
sent again on a new session. If that second send breaks for any reason but a timeout, the reply is *WarpCad is not
reachable*, even when the app had received the call. A model may then repeat an edit that already landed.

## Affected files

- `mcp/desktop-extension/server/forwarder.js` and its spec; the extension's version

## Proposed fix

Treat the retry's failure as the first send's is treated: a refused connection is "not reachable", anything else is *The
call may or may not have completed; check before repeating it.*

## Effort

S

## Testing

- **Unit:** a 404, a new session, then a stream that breaks partway: the reply says it may or may not have completed; a
  refused connection still says not reachable.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

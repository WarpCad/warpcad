---
title: "The desktop extension says WarpCad is not reachable when a retried call may have landed"
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found by ai-095, filed by core-185's run)
depends: [ai-095]
status: done
---

**What shipped (2026-12-28).** Extension 1.0.7. The finding named one path; the same wrong answer came from two more, and
all three are fixed by one helper in `forwarder.js`. A send that breaks for any reason but a refused connection is now
answered as possibly done: the retry after a 404, the resend after a refused connection, and a first send whose app then
could not be reached (a new sentence, saying both). A failed retry also forgets a found address and looks for the app
again, as a first send does. No call that may have landed is sent again. One case still sends a call three times: refused,
then 404, then sent; the first two never ran it. Driven through the real `index.js` over stdio against a fake loopback app.
Only a refused connection counts as never sent: a phone address that cannot be routed to is answered cautiously.

**Release note.** If the connection to WarpCad broke while Claude desktop was making a change, the extension could say
only that WarpCad was not reachable, so Claude might make the change again. It now says the change may or may not have
happened, and to check first. To get this, install the extension again: in a Mac app built after this change, choose
**Assistant → Live MCP access → Install for Claude desktop**.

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

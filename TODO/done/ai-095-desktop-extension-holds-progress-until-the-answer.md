---
title: The Claude desktop extension passes the app's progress on only with the answer
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 by ai-091
depends: []
status: done
---

**What shipped (2026-12-27).** Built without waiting for M51, which is still unanswered: whether Claude desktop asks
for progress, or drops a silent call, is still unknown, and this fixes no failure anyone has seen. Extension 1.0.6 reads
an event stream as it arrives and writes each notification to stdout at once; replies are returned together at the end,
as before, and a call's time limit is unchanged. Two things beyond the proposal: a stream that ends cleanly without the
answer is now answered as *may or may not have completed* (it got no reply at all), and a call whose stream had begun is
never re-sent. Driven on the real web endpoint with a 204 s lighten: progress reached an MCP client at 30, 60 … 180 s;
with the old extension all seven notices arrived with the answer (223.84 s).

## Problem

`mcp/desktop-extension/server/forwarder.js` reads a reply to its end (`response.text()`) before it parses it, so the
`notifications/progress` the Mac app sends every 30 s (`ai-091`) reach the Claude desktop app together with the answer.
If that app gives up on a silent call, progress does not help through the extension. Its limit is not known, and the
fault is not reproduced. `TODO/OWNER.md` M51 step 4 will show whether a lighten gets through.

## Affected files

- `mcp/desktop-extension/server/forwarder.js`, `index.js` and their spec

## Proposed fix

Look at M51's result first. If Claude desktop drops the call, parse the event stream as it arrives and write each
notification to stdout at once, keeping the reply handling as it is, and bump the extension's version.

## Effort

S

## Testing

- **Unit:** with a fake app that streams a progress event and holds the reply, the notification is relayed before the
  reply.
- **Acceptance scenarios this could break:** 25 (MCP live access).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

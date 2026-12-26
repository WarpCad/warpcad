---
title: The Claude desktop extension passes the app's progress on only with the answer
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 by ai-091
depends: []
status: open
---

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

---
title: The local web MCP host can close a session whose call is still running after 5 minutes
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 by ai-089
depends: []
status: done
---

**What shipped (2026-12-26).** As proposed: a 2025-11-25 session counts its unanswered POSTs and is not idle-closed
while it has one. A second fault of the same kind went with it: a connection that closed before the host began
listening for it left its request counted for good, on both protocol paths. Idle time was already counted from the
answer. Found while driving: `ai-094`.

## Problem

`mcp/liveHttp.js` `sweepIdle` closes a 2025-11-25 session once `lastSeen` is `SESSION_IDLE_MS` (5 minutes) old, and
`lastSeen` is set when a request arrives. `inflight` only guards the *ended* rule, not the idle one, so a session
waiting for a `lighten_part` (up to 330 s), or for its turn behind one, is closed and the bridge answers *This MCP
session ended while its call ran*. The 2026-07-28 path does not have this (`busy`). Found by reading the code in
`ai-089`, which fixed the same thing in the Mac app's host; not reproduced here.

## Affected files

- `mcp/liveHttp.js`, `mcp/liveHttp.spec.js`

## Proposed fix

Do not idle-close a session while one of its POSTs is unanswered. A held GET stream alone must still idle out, as it
does now, so count the POSTs apart from `inflight`.

## Effort

S

## Testing

- **Unit:** with a mocked `now`, a session whose call is 6 minutes old survives the sweep and gets its answer; one
  with only a GET stream open is still closed.
- **Acceptance scenarios this could break:** 25 (MCP live access).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

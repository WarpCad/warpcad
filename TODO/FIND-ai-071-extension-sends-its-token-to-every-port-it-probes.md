---
title: The Claude desktop extension sends its access token to every port it probes
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: [ai-066]
status: open
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

When a token is set and the address is empty, `discover()` in `mcp/desktop-extension/server/forwarder.js` sends
`Authorization: Bearer …` (added in `post()`) to every listener on 127.0.0.1 ports 5184 to 5199, before any of them has
shown it is WarpCad.

- **Attacker:** another process or user account on the same Mac holding one of those ports.
- **Entry point:** the port search. **Impact:** it learns the Live MCP token.

Unlikely, because the Mac app needs no token on loopback. But the extension's own 401 message tells the user to set one,
and a token meant for an iPad may be left there after the address is cleared.

## Affected files

- `mcp/desktop-extension/server/forwarder.js`, `forwarder.spec.js`

## Proposed fix

Search without the token. Send it only to an address the user configured, or after a 401 from an endpoint that has
already identified itself as WarpCad. After `ai-066`, which rewrites the same search.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

`forwarder.spec.js`: no probe carries the header; a configured address does. No e2e.

**Acceptance scenarios:** 25. **Closed findings to re-run:** `ui-180`, `ai-042`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: A lighten_part that runs or waits more than 5 minutes can be dropped by the MCP client, as the hosts send no progress
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 by ai-089
depends: []
status: open
---

## Problem

Claude Code's documentation (https://code.claude.com/docs/en/mcp, read 2026-12-25) says an HTTP MCP call *with no
response or progress* fails after 5 minutes (`CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`). Neither WarpCad host
(`mcp/liveHttp.js`, `warpcad-native` `src-tauri/src/mcp/mod.rs`) sends progress notifications, and a queued call gets
nothing until its turn. The page does not say whether SSE keep-alives count. A `lighten_part` can take 5 minutes, plus
its wait. Not reproduced. The Claude desktop app's own limit was not checked.

## Affected files

- `mcp/liveHttp.js`, `mcp/bridge.js`
- `warpcad-native/src-tauri/src/mcp/mod.rs`
- `docs/mcp.md`, "How it behaves"

## Proposed fix

First reproduce with a call held for 6 minutes. If it is dropped, send `notifications/progress` every 30 s while a call
that carries a `progressToken` is queued or running.

## Effort

S to M

## Testing

- **Unit:** on a mocked clock, a call with a `progressToken` gets progress while it waits, and none after its answer.
- **Acceptance scenarios this could break:** 25 (MCP live access).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

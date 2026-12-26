---
title: A lighten_part that runs or waits more than 5 minutes can be dropped by the MCP client, as the hosts send no progress
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 by ai-089
depends: []
status: done
---

> **Two repositories:** `warpcad-native` (`src-tauri/src/mcp/mod.rs` and its tests) and `warpcad` (`mcp/liveHttp.js`,
> `docs/mcp.md`).

**What shipped (2026-12-26).** As proposed, and the fault was larger than filed. Reproduced with Claude Code 2.1.358
against the real local host: it speaks 2026-07-28, where the host sent no headers until the answer, so a call failed at
**60 s** (*The operation timed out*), not at 5 minutes. On 2025-11-25, with headers at once and a keep-alive every
15 s, it failed at **300 s**: keep-alives do not count. Both hosts now send `notifications/progress` every 30 s while a
call with a `progressToken` is queued or running; the first one also opens the 2026-07-28 response. The same three
runs then got their answers (90 s, 365 s, 364 s), as did a 95 s call on the Mac app's host. `mcp/bridge.js` needed no
change. A client that sends no `progressToken` is as before. Found and filed: `ai-095`.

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

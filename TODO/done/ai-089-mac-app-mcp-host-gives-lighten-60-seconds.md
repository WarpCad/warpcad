---
title: The Mac app answers "did not answer" to a long lighten_part that then lands
category: ai
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (carried over from perf-013)
depends: []
status: done
---

> **Two repositories:** `warpcad-native` (`src-tauri/src/mcp/gate.rs` and its tests) and `warpcad` (`docs/mcp.md`).

**What shipped (2026-12-25).** The Mac app's host now waits 330 s for `lighten_part` and 60 s for the rest, and a
test compares both with `src/ai/bridge/protocol.js`. Two more limits would have cut the same call, and went with it:
the host's idle sweep closed a session after 5 minutes without a request, its own call running or queued included;
and the Claude desktop extension gave up after 70 s (now 340 s for `lighten_part`, extension 1.0.5). The version
sync under **Proposed fix** landed on its own, as `warpcad-native` `a5c5710`, and is not part of this task.
Found and filed: `ai-090`, `ai-091`. Not run in a built Mac app: `TODO/OWNER.md` M51.

## Problem

The Mac app's MCP host gives every call 60 s (`warpcad-native`, `src-tauri/src/mcp/gate.rs`, `CALL_TIMEOUT_MS`).
`lighten_part` takes about 40 s on the quickest block and up to 5 minutes, so through the Mac app an agent is often told
the call *did not answer* although it lands afterwards. `mcp/bridge.js` already gives the tool 330 s
(`LONG_CALL_TIMEOUT_MS` in `src/ai/bridge/protocol.js`). Found by `ai-086`.

Filed here rather than in `warpcad-native/TODO/` because native's `npm run check` fails on its `main` (2026-12-25): the
shell says version 1.33.0 and the app 1.36.0 (`the_shell_has_one_version_and_it_is_the_web_apps`). A lane cannot land
anything in that clone, a TODO file included, until that is fixed.

## Affected files

- `warpcad-native/src-tauri/src/mcp/gate.rs` and the specs beside it
- `warpcad-native/src-tauri/tauri.conf.json` and what `node scripts/sync-version.mjs` rewrites
- `docs/mcp.md`, "How it behaves" (the sentence about the Mac app)

## Proposed fix

Run `node scripts/sync-version.mjs` in the native repository first, so its check passes. Then give the host the same
per-tool limit as the web bridge: 330 s for `lighten_part`, 60 s for the rest.

## Effort

S

## Testing

- **Unit (Rust):** a `lighten_part` call is still waited for after 60 s; another tool still times out at 60 s.
- **Acceptance scenarios this could break:** 25 (MCP live access), for the Mac app.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

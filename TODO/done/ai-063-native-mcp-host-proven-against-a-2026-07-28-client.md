---
title: Prove the native app's MCP host against a 2026-07-28 client, and match the dev host
category: ai
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, owner request 2026-12-09
depends: [ai-062]
status: done
---

> **Shipped 2026-12-09.** rmcp went `=3.9.0` to `=3.13.0` with no API change; four tests in
> `warpcad-native/src-tauri/src/mcp/host_tests.rs` drive a sessionless 2026-07-28 client. The list carries
> `ttlMs`/`cacheScope` but no `resultType` on a complete result (the file guessed otherwise). `cargo deny`
> was already failing on yanked and vulnerable `serde`/`serde_json`/`pin-project-lite`; a lockfile update
> fixed it, and `sync-version.mjs` cleared a stale 1.25.0 shell version. Refusal-wording parity was not
> tested: native has no listener when access is off. Differences are recorded in Decision 11. The real-client
> check on the macOS shell was not run.

## Problem

The native app's host (`../warpcad-native/src-tauri/src/mcp/mod.rs`, `rmcp` **3.9.0** on `axum`) is
meant to work the same as the dev host. Its protocol layer is probably fine: rmcp 3.9.0 lists
`2026-07-28` as `LATEST`, answers `server/discover`, and adds `resultType` and cache hints for
2026-07-28 peers while removing them for older ones (checked in the crate source,
`handler/server.rs:316-318`, 2026-12-09). The module doc comment already expects sessionless clients
(`peer:<ip>` links).

**Nothing proves it.** Every request in `host_tests.rs` sends `Mcp-Session-Id` with
`Mcp-Protocol-Version: 2025-06-18`, and `e2e/native-mcp*.e2e.js` drive the page side only. These paths
have never run with a 2026-07-28 client:

- `gate_layer` opening a link through the `(None, None) if ok && POST` branch;
- `call()` reading `LinkId` with no session;
- the idle sweep closing a link that never sends DELETE.

Also, rmcp is pinned exactly (`=3.9.0`). Four releases have followed (3.10.0 to 3.13.0, the last on
2026-12-09), and 3.13.0 changes 2026-07-28 result shaping and the cache-hint types.

## Affected files

- `../warpcad-native/src-tauri/Cargo.toml`, `Cargo.lock`: rmcp to the latest 3.x that passes `cargo deny check`
- `../warpcad-native/src-tauri/src/mcp/host_tests.rs`: 2026-07-28 client tests
- `../warpcad-native/src-tauri/src/mcp/mod.rs`: only if a test fails

## Proposed fix

Work in `../warpcad-native`, never pushed (that repo's CLAUDE.md: no remote yet).

1. Raise rmcp from `=3.9.0` to the newest 3.x. Run `npm run check` there (fmt, clippy `-D warnings`,
   tests, `cargo deny`). If the bump breaks the API this host uses (`StreamableHttpService`,
   `LocalSessionManager`, `ServerHandler`), keep 3.9.0 and record why in this file.
2. In `host_tests.rs`, add a client with no session header that sends the 2026-07-28 `_meta` envelope
   and `Mcp-Method`/`Mcp-Name` headers. Assert:
   - `server/discover` lists `2026-07-28`;
   - `tools/list` returns the page's tools with `resultType`, `ttlMs` and `cacheScope`;
   - a `tools/call` reaches the page as a `call` host message and the reply comes back;
   - the gate counts it as `peer:127.0.0.1` and the idle sweep closes it;
   - on iOS/Android policy (`LoopbackPolicy`), the bearer token is still required.
3. **Parity with the dev host** (after `ai-062`): the same 2026-07-28 client sequence, run against
   `npm start`'s `/mcp` and the native host, gives the same `server/discover` versions, the same tool
   names and schemas, and the same refusal wording for "access off" and "no tab". Record any intended
   difference, such as native's one-client rule versus `ai-059`'s shared queue, in
   `docs/decisions/ai-partner.md` Decision 11.

## Interaction model

n/a: no control changes in the app or the native shell.

## Documentation

n/a, unless parity finds an intended difference users can see; then one line in `docs/mcp.md`
under the native app's section.

## Effort

S to M (M if the rmcp bump moves APIs)

## Testing

- `cargo test` in `../warpcad-native/src-tauri` (the new `host_tests.rs` cases), through `npm run check`.
- `e2e/native-mcp.e2e.js`, `native-mcp-loopback-token.e2e.js` and `native-mcp-wifi-reason.e2e.js` stay
  green in this repo. Chromium only (they stub the Tauri bridge).
- A real 2026-07-28 client on the macOS shell (`claude mcp add … http://127.0.0.1:5184/mcp`, one
  `describe_scene`), if Claude Code speaks 2026-07-28 by then; otherwise log it in `TODO/OWNER.md`.
- Acceptance: **25** on the native host, and scenario 28 step for MCP (`testing-011`, held). Re-drive
  25 only.
- Closed findings re-run: `ai-042` (loopback token on iOS/Android) and `ai-043` (Wi-Fi address), with
  a sessionless client.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

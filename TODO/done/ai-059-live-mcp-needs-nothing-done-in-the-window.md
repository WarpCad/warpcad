---
title: Live MCP works from npm start alone, with nothing done in the WarpCad window
category: ai
kind: finding
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-07
depends: [ai-058]
status: done
---

## Problem

The owner ran `npm start`, opened the tab and asked Claude Code to build a model. Every call,
including the read-only `describe_scene` and `list_ops`, was refused: *more than one MCP client or
enabled WarpCad tab is connected*. The owner's words: "I want to npm start or npm run preview and
have an mcp server available for you to hit. I shouldn't need to do anything in the warp cad
window." Earlier fixes (`ai-023`, `ai-038`, `ai-058`) made it easier and did not get there.

Three rules in the shared bridge core (`mcp/bridge.js`), each one enough to block:

1. **One MCP session only.** `route()` sent a call only when `links.size === 1`. The endpoint is
   registered at user scope (`claude mcp add … warpcad http://127.0.0.1:5183/mcp`), so every Claude
   Code session on the computer opens and holds a session at startup. Measured on 2026-12-07 with
   `lsof -iTCP:5183`: two VS Code Claude Code processes (PIDs 88330 and 89014, started 43 s apart)
   held sessions, and the bridge refused every call from both. `ai-038`'s sweep only drops sessions
   whose sockets have closed, and these stay open while the session lives.
2. **Access off until a person enables a lease in the tab** (Decision 11 point 5).
3. **No reconnect on the preview host.** `previewTransport.js` closed its stream on the first error
   on purpose, so stopping and rerunning `npm start` left the tab disconnected until a reload.

## Proposed fix

On the dev and preview hosts only (the native app's Rust host is unchanged):

- Any number of MCP sessions; their calls share **one queue** to **one tab**, so there is still one
  writer (Decision 11 point 4) without counting clients.
- `autoAccess`: a tab gets a `tab` lease on its first `hello`, unless it chose a lease or turned
  access off. `WARPCAD_LIVE_ACCESS=explicit` restores off-until-enabled.
- With several enabled tabs, the one that said `hello` last takes calls. The page says `hello` on
  load, on focus and visibility, and on reconnect. A call already sent stays with its tab.
- The preview transport reopens its stream with backoff (0.5, 1, 2, 5 s) and the page says `hello`
  again.
- A clearer refusal when no tab is open: *no WarpCad tab is connected*.

## Affected files

- `mcp/bridge.js`, `mcp/liveBridge.js`, `mcp/livePreview.js`
- `src/ai/bridge/previewTransport.js`, `src/composables/useLiveBridge.js`
- `src/components/ai/ConnectClaudeCode.vue` (copy: on by default here, standby reason, reconnect)
- `playwright.config.js` (shared e2e servers run with `WARPCAD_LIVE_ACCESS=explicit`)
- `docs/mcp.md`, `docs/ai-partner.md`, `docs/decisions/ai-partner.md` (Decision 11 amendment),
  `.claude/skills/run-warpcad/SKILL.md`

## Documentation

`docs/mcp.md` Live mode: access is on once the tab is open; several agents; several tabs; restarting
the server. `docs/ai-partner.md` steps no longer enable a lease. No new pictures: the screenshots that
show the access sheet are made against the shared servers, which keep explicit access.

## Testing

- Unit: `mcp/bridge.spec.js` (several sessions, several tabs, focus, auto access, explicit opt-out),
  `mcp/liveBridge.spec.js` and `mcp/livePreview.spec.js` (real Vite servers: a call succeeds as soon
  as a tab connects, with a second client attached; a dropped stream is taken back by a new hello),
  `src/ai/bridge/previewTransport.spec.js` (reconnect, backoff, queued posts, stop on close).
- E2E: `e2e/ai-live-bridge-preview.e2e.js` starts its own preview server from the flagged build, with
  automatic access: two clients drive the tab, the server is stopped and started again, and the tab
  takes the next call with no reload; turning access off still refuses. Chromium laptop only (plain
  same-origin HTTP; no WebGL, canvas or persistence change).
- Acceptance: none of `TODO/ACCEPTANCE.md`'s scenarios drive the live bridge.
- Closed findings re-run: `ai-023` and `ai-038` (a vanished client stops counting): with no
  one-client rule, a vanished client can no longer block anyone; their idle sweeps still run.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

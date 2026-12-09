---
title: Move the MCP server to SDK 2.5.0 and serve protocol 2026-07-28 from the file server
category: ai
kind: finding
priority: medium
model: opus
milestone: none — Findings table, owner request 2026-12-09
depends: []
status: done
---


> **What shipped (2026-12-09).** SDK 2.4.0 already spoke 2026-07-28 to this server: `serveStdio` keeps its own list of 2026-era versions, so the premise that the server could not speak it was wrong. The real gaps were cache hints and the resource-not-found code. Shipped: both SDK packages at 2.5.0; lists, discover, the guide and skill files `public` for an hour (`CACHE_TTL_MS`), `warpcad://scene` and the op catalogue `private` with `ttlMs: 0`, set only on 2026-07-28 connections; an unknown `warpcad://` URI is `-32602` through `ResourceNotFoundError`; `serverInfo` in `_meta` is the SDK's own. `server/discover` lists only `2026-07-28` (its `supportedVersions` are the versions a client may put in `_meta`); 2025-11-25 is proven by the `initialize` run. `prompt.spec.js` is unchanged (it never speaks MCP). Docs: one line in `docs/mcp.md` and a "Protocol versions" paragraph in Decision 11.

## Problem

MCP revision **2026-07-28** shipped on 2026-07-28 and has breaking changes: no `initialize` handshake,
version and client capabilities carried in each request's `_meta`, a required `server/discover`, a
`resultType` on every result, and `ttlMs`/`cacheScope` cache hints required on `tools/list`,
`prompts/list`, `resources/list`, `resources/templates/list` and `resources/read`
(changelog: <https://modelcontextprotocol.io/specification/2026-07-28/changelog>). Anthropic says
support is "rolling out across Claude products soon"
(<https://claude.com/blog/bringing-mcp-2026-07-28-to-claude>).

`mcp/package.json` pins `@modelcontextprotocol/server` and `/client` at **2.4.0**. Its
`SUPPORTED_PROTOCOL_VERSIONS` stops at `2025-11-25`, so `mcp/server.js` (the closed-file stdio
server, `npm run mcp`) cannot speak 2026-07-28 at all. A 2026-07-28 client reaches it today only
because the spec lets a client fall back to the 2025-11-25 handshake when `server/discover` fails.
That fallback will go away: the spec already deprecates Roots, Sampling, Logging and the HTTP+SSE
transport for removal no earlier than 12 months out.

**SDK 2.5.0** (published 2026-12-08) adds 2026-07-28: `server/discover`, `CacheHint`/`CacheScope`,
`resultType`, `inputRequired` (multi-round-trip requests), `createMcpHandler`,
`legacyStatelessFallback` and `isLegacyRequest`. Checked by unpacking the tarball on 2026-12-09.
Its `LATEST_PROTOCOL_VERSION` constant still reads `2025-11-25`, so how stdio chooses the newer
version has to be confirmed from its docs or examples, not assumed.

Smaller points in `mcp/server.js` that 2026-07-28 changes:

- `resources/read` throws a plain `Error` for an unknown URI (`server.js:203`). 2026-07-28 defines
  resource-not-found as `-32602` Invalid Params (it was `-32002`). The `skill://` branch already
  throws `ProtocolErrorCode.InvalidParams`; the `warpcad://` branch should match.
- No list result carries cache hints. The tool, prompt and guide lists are fixed per build;
  `warpcad://scene` and the op catalogue are project data that change with every write.
- `capabilities.extensions['io.modelcontextprotocol/skills']` (SEP-2640, `TODO/ai-035`) is the right
  place for the skills extension in 2026-07-28. Confirm it is advertised in `server/discover` too.

## Affected files

- `mcp/package.json`, `mcp/package-lock.json`: both SDK packages to `2.5.0`
- `mcp/server.js:151-216`: cache hints, resource-not-found code, discover
- `mcp/server.spec.js`, `mcp/skills-protocol.spec.js`, `mcp/prompt.spec.js`: run against both versions
- `docs/mcp.md`, `docs/decisions/ai-partner.md`

## Proposed fix

1. Bump `@modelcontextprotocol/server` and `/client` to `2.5.0` in `mcp/`. Re-run `npm run mcp:licenses`
   (2.5.0 adds `@opentelemetry/api`, Apache-2.0, already on the allow-list). Read the SDK's migration
   notes for 2.4 → 2.5 first; the low-level `Server` + `setRequestHandler` style this file uses must
   still be supported.
2. Serve **both** 2026-07-28 and 2025-11-25 over stdio. A legacy client still sends `initialize`; a
   new one sends `server/discover` or a request with the `_meta` version envelope.
3. Cache hints. Tool, prompt and resource **lists** and the guide text: `cacheScope: "public"`, a long
   `ttlMs`. `resources/read` of `warpcad://scene` and `warpcad://op-catalogue*`: `"private"`,
   `ttlMs: 0`, because the file can change between any two calls (the server re-reads it each time).
4. Unknown `warpcad://` URI: throw `ProtocolError(InvalidParams, …)`, as the `skill://` branch does.
5. Put `serverInfo` in result `_meta` if the SDK doesn't do it already.
6. Add a short **"Protocol versions"** paragraph to Decision 11 in `docs/decisions/ai-partner.md`:
   which versions each host serves, and that 2025-11-25 is dropped only once the spec removes it.

Not in scope: MRTR/`inputRequired` (no tool asks the client anything), Tasks (every call finishes in
seconds), MCP Apps.

## Interaction model

n/a: no control in the app changes. The surface is the MCP protocol between a client and `npm run mcp`.

## Documentation

`docs/mcp.md`: one line under the closed-file section saying which MCP protocol versions the
server speaks. No new pictures.

## Effort

M

## Testing

- `mcp/server.spec.js`: run the existing suite twice, once with a 2025-11-25 client and once with a
  2026-07-28 client (`@modelcontextprotocol/client` 2.5.0). Assert `server/discover` lists both
  versions and the skills extension; `tools/list` and `resources/list` carry `ttlMs` and
  `cacheScope`; `resources/read` of `warpcad://scene` is `private` with `ttlMs: 0`; an unknown
  `warpcad://` URI fails with `-32602`.
- `mcp/mcp-add.spec.js` stays green (`npm run mcp:add` registration unchanged).
- Drive scenario 23 with a real Claude Code against `npm run mcp`.
- E2E: none of the app's `*.e2e.js` specs use the stdio server; Chromium only is moot.
- Acceptance: **23** (Claude Code edits the file you have open).
- Closed findings re-run: `ai-035` (skills by URI): `skills-protocol.spec.js` on both protocol versions.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

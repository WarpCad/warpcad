---
title: Anthropic requests follow redirects with the API key attached
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

> **Shipped 2026-12-18:** `redirect: 'error'` on both calls in `src/ai/client.js`, as proposed. The existing error mapping already turns the resulting `TypeError` into the `blocked` message ("couldn't reach api.anthropic.com"), so no message changed; two specs pin the option and that wording. No other fetch in `src/` or `mcp/` carries `x-api-key`; the gist and hosted backends send `Authorization`, which a browser strips on a cross-origin redirect, and are left as they are.

## Problem

The two `fetch` calls in `src/ai/client.js` (`/v1/messages` near `:299`, `/v1/messages/count_tokens` near `:446`) set no
`redirect` option. A browser drops `Authorization` on a cross-origin redirect but re-sends custom headers, and the key
travels in `x-api-key`. `src/storage/gitlabSnippetBackend.js:25-28` explains the same risk and refuses redirects.

- **Attacker:** someone able to make `api.anthropic.com` answer with a redirect, which is very unlikely.
- **Impact:** the key reaches another origin, limited by the CSP to hosts the app already allows.

Not reproduced in a browser. Filed because the fix is one option on two calls.

## Affected files

- `src/ai/client.js`, `src/ai/client.spec.js`

## Proposed fix

`redirect: 'error'` on both calls. Check that the failure reads as a connection problem in the chat.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

`client.spec.js` asserts the option on both calls. No real key; mock the endpoint.

**Acceptance scenarios:** none. **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

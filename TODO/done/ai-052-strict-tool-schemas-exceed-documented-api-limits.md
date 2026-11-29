---
title: The Assistant's strict tool schemas are far past the Messages API's documented limits
category: ai
kind: finding
priority: high
model: sonnet
depends: []
status: done
---

**Shipped 2026-11-29:** the "on no tool" reading. `buildRequest` sends no `strict: true`; the registry had grown to
542 optional parameters (37 strict tools, 17 unions). `src/ai/client.spec.js` counts the three documented totals over the
real registry's request. One addition: with the API guaranteeing nothing, the local check had to hold on its own, and it
accepted a field named after an `Object.prototype` member (`constructor`, `__proto__`); it now refuses those as unknown
fields. Not confirmed against the live API (`TODO/OWNER.md` Z18); the choice is open to the owner as Q157.

## Problem

`src/ai/client.js` sends every tool with `strict: true`. Anthropic's structured-outputs page
(<https://platform.claude.com/docs/en/build-with-claude/structured-outputs>, "Schema complexity limits", read
2026-11-26 through a summarising fetch, so re-read the table before acting) gives these limits across one request:

| Limit | Documented | WarpCad before `ui-057` | After `ui-057` |
|---|---|---|---|
| Strict tools | 20 | 37 | 37 |
| Optional parameters | 24 | 302 | 450 |
| Parameters with union types | 16 | 17 | 17 |
| Schema bytes (no published limit) | — | 99,595 | 112,977 |

Over a limit, the API answers 400 ("Schema is too complex for compilation"). If the limits apply as written, an in-app
Assistant turn with a real key fails before the model sees it. **Not confirmed against the live API**: every test uses the
scripted provider, and the check that would show it (`TODO/OWNER.md` Z18) is parked because a key bills tokens.
`ui-057` did not cause this (the totals were already over) but made the optional count larger.

## Affected files

- `src/ai/client.js` (`buildRequest`)
- `src/ai/tools/schema.js` (`toStrictWire`, `createInputSchema`)
- `docs/decisions/ai-partner.md` (Decision 4, point 3)

## Proposed fix

Re-read the limits. Then send `strict: true` only where a request stays inside them (or on no tool), keeping the local
structural check and the kernel's trial fold as the validators they already are. Add a unit spec that counts the three
totals over `buildRequest`'s output and fails past the documented limits. Record the change in the decision record.

## Effort

M

## Testing

A `src/ai/client.spec.js` case asserting the totals; the scripted AI specs (`e2e/ai-scripted.e2e.js`, `E2E_DEV=1`).
Confirming one real request needs a key: that stays with `TODO/OWNER.md` Z18. Acceptance scenario 24 is the surface and
cannot be driven without a key. Chromium only (no WebGL or storage involved).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

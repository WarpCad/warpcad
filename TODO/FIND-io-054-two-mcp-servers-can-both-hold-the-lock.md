---
title: Two MCP servers can both hold the project lock after a crash
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: open
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`acquireLock` in `mcp/lock.js` removes a stale lock with `unlink` and tries again. Its comment says only one waiter can
win. That is wrong: waiter A removes the stale lock and creates its own, then waiter B, which had already judged the old
one stale, removes A's new lock and creates another.

With four waiters on a dead process's lock, 21 of 400 trials ended with two or more holders. The waiters shared one
process but used only the file protocol.

Needs a server killed mid-write and two others waiting. `mcp/projectFile.js` re-reads the file just before its rename,
which narrows the gap but does not close it, so one agent's edit could be lost without an error. A lost edit was not
reproduced.

## Affected files

- `mcp/lock.js`, `mcp/lock.spec.js`

## Proposed fix

Take over by renaming the stale lock to a unique name, check that the renamed file still holds the token that was judged
stale, then create the new lock. If it holds another token, that lock was live: put it back without overwriting a newer
one, and wait. As a second check, re-read the lock just before renaming the project file and retry if it is not ours.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

`lock.spec.js`: repeat the concurrent takeover a few hundred times and assert one holder each time. No e2e.

**Acceptance scenarios:** 23. **Closed findings to re-run:** `ai-009`, `io-010`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

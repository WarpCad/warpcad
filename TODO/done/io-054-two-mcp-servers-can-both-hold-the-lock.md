---
title: Two MCP servers can both hold the project lock after a crash
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18):** not the rename-and-check fix as proposed. Renaming a lock aside moves a *live* lock out of the way while its holder writes, and a third waiter can create a lock in that gap: the spec's trial (4 waiters, 400 trials) went from 9 to 19 trials with two holders on the old code to about 330 on the rename design. Takeovers instead go one at a time through `<file>.lock.takeover` (created with `'wx'`); under it the lock is read again and deleted only if it is still the lock judged stale. The rename-and-verify step is kept only for clearing a stale takeover file (put back with `link`, which never overwrites; portable to Windows). The second check shipped as proposed: `acquireLock` returns a release with `stillHeld()`, and `mcp/projectFile.js` asks it just before the atomic rename and starts over under a fresh lock if it is not ours. Result: 0 of 400 trials with two or more holders, five runs. The same race also existed with live holders (a waiter saw the lock vanish, judged it stale, and deleted a lock created a moment later): 31 of 3000 rounds overlapped on the old code, 0 of 3000 now.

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

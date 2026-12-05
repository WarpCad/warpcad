---
title: A turned-gear export test times out when the machine is loaded
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-03 by core-106
depends: []
status: done
---

**What shipped.** The `core-094` table's `describe` in `src/core/export.spec.js` has a 20 s timeout. The whole unit suite
was then timed one file at a time (`--no-file-parallelism`, load average falling from 24 to 5): 41 tests in 15 files took
over 1 s. Nine of those files already had a budget of 30 s or more on the slow tests. The other five got the same 20 s on
the `describe` or test that holds them: `bench/ai/run.spec.js`, `src/ai/webmcp/register.spec.js`,
`gear.spur.groove.spec.js`, `gear.spur.shaft.spec.js` and `merge/fuzz.spec.js`. Checked 2026-12-05: with
`--testTimeout=1000`, three of the seven table rows timed out before the change and all seven passed after it.

## Problem

`src/core/export.spec.js`, "gear.planetary turned by 89.1, 0, 86.8° and cut by a Ø2 mm hole" (`core-094`), timed out at
Vitest's default 5000 ms (it took 5156 ms) in a full unit run on 2026-12-03, with the Mac at load average 58 to 62
(Time Machine, Spotlight indexing, media analysis). Run alone at load 58 it passed, the whole filtered run taking
2.56 s. The neighbouring rows of that table evaluate and repair the same kind of solid.

Seen again 2026-12-04 01:38 UTC (`ui-167`): the same row timed out at 5000 ms in a full unit run and passed on the retry;
alone, all seven rows of the table passed (the whole filtered run took 7.43 s). Load was not measured.

## Proposed fix

Give that `describe`'s tests an explicit timeout with a wide margin (20 s, say), so only a hang fails them. Check which
other unit tests run over 1 s alone and treat them the same way.

## Affected files

- `src/core/export.spec.js`

## Effort

S

## Testing

The unit suite stays green, and the table's tests carry the explicit timeout. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Four worker request/reply clients, and the crashed-worker hardening reached one of them
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-21):** as proposed. `src/core/kernel/workerAsk.js` (`createWorkerAsker`: `ask(message, transfer?)`, `isAvailable()`, `abandon(error?)`, `dispose()`) owns the outstanding map, rejects everything on `error` and `messageerror`, applies an optional time limit (a silent worker is terminated and replaced), and replaces a crashed worker; one that dies before ever answering (its module did not load) reports unavailable so the client falls back to the main thread. The image, mesh and export clients now use it; mesh import and export carry a three-minute limit (the benchmarks measure sub-second jobs, `bench/results/2026-11-15-io-031.md`, `2026-09-28-core-035.md`) whose message names the way out. Behaviour change in the image client: a crash after the worker had answered now yields a fresh worker on the next call instead of permanent main-thread fallback. An export that times out is not retried on the main thread. The shared-build client stays as it was; its header names the helper.

## Problem

Four modules each implement "post a request to a worker, keep it in an outstanding map, settle it on the reply":

- `src/sketch/imageClient.js:36-52`, `:80-88`
- `src/io/meshClient.js:61-65`, `:77-95`
- `src/core/exportClient.js:130-134`, `:162-195`
- `src/core/sharedBuildClient.js:101-128`

`io-052` fixed the image client so a crashed worker no longer leaves a photo import pending, and its closing note
records "The shared helper was not extracted". The others did not get the same care:

- Only the image client listens for `messageerror` (a reply that cannot be deserialized). On the mesh and export
  clients such a reply leaves the request pending for good; the shared-build client is saved by its timer.
- Only the shared-build client has a time limit. A mesh import or an export whose worker stops answering (out of
  memory on a large STL is the realistic case, see `core-128` for how little it takes) shows "Importing…" or
  "Exporting…" until the page is reloaded.

**Status:** the code facts are confirmed (`messageerror` appears only in `imageClient.js` and its spec). Whether
`messageerror` ever fires in these paths is a hypothesis; the hang on a silent worker follows from the code. To confirm
either: a fake-worker unit test on the mesh client that never replies.

## Affected files

- The four client files above and their specs
- New: `src/core/kernel/workerAsk.js` (or beside `core/kernel/`'s existing RPC)

## Proposed fix

Extract the pair once: `createWorkerAsker(makeWorker, { timeLimitMs? })` returning `ask(message, transfer?)` and
`dispose()`. It owns the outstanding map; rejects every outstanding request on `error` and on `messageerror`; applies
an optional per-request time limit; and replaces the worker after a crash, as the image client does now. Move the
image, mesh and export clients onto it. The shared-build client stays as it is (one worker per build, terminated at the
end, is a different lifecycle) but should name the helper in its header so the next client starts from it.

Give mesh import and export a generous limit (minutes, not seconds; pick from `bench/` numbers for the largest fixture
times ten) whose message offers the way out, rather than no limit.

## Effort

M

## Testing

- Unit: `workerAsk.spec.js` with a fake worker (mock at the boundary): reply settles; `error` rejects all outstanding
  and the next `ask` gets a fresh worker; `messageerror` rejects; a silent worker rejects at the limit; `dispose`
  terminates. The three clients' existing specs stay green.
- E2E at `/`: none new; the import (`e2e/` STL and 3MF import specs), photo import and export specs are the regression
  surface and run on all three engines (workers and transferables differ per engine).
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 11, 20, 26, 31. **Closed findings to re-run:** `io-052`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

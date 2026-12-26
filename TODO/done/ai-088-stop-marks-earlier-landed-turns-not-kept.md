---
title: 'Stop or a failed turn marks earlier, landed turns as "not kept" and hides their result cards'
category: ai
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by perf-011)
depends: []
status: done
---

**What shipped (2026-12-25).** The proposed fix: `turn_end` marks only the rows after the last `user` item. Only
`useAgent.send` adds that item, a send is refused while a turn runs, there is no retry, and the transcript is held in
memory only (nothing saves or restores it), so marking by call id was not needed. One difference from the Feedback
line below: the call that is **running** when **Stop** is pressed already got an `error` result ("cancelled") before
this task and still does; **not kept** is what the turn's finished calls read. Found and filed: `ai-092`.

## Problem

The request, as written in `TODO/NEW-TODO.md` ("ai: Stop or a failed turn marks earlier, landed turns as "not kept" and hides their result cards"):

> Found by `perf-011` driving scenario 37. `applyEvent`'s `turn_end` case (`src/ai/transcript.js`) maps **every** non-error tool
> row to `discarded` when a turn ends other than `done`, not only the rows of that turn. Repro: run a turn that calls
> `analyse_stress` to the end (row ✓, result card shown), send a second request and press **Stop** while it solves. The first
> row now reads **↺ not kept** and its card, with **Show on part**, is gone, although that turn landed. Seen in Firefox at
> 1440 x 900, and the card count fell 1 to 0 in Chromium and WebKit too. Fix idea: mark only the rows after the last user message.

The transcript is wrong about the document: it says work that landed was thrown away.

## Affected files

- `src/ai/transcript.js` (`applyEvent`, the `turn_end` case) and `src/ai/transcript.spec.js`

## Proposed fix

Mark only the rows after the last `user` item. `useAgent.js` pushes that item when a turn starts. Before relying on it, check
that nothing else adds a `user` item in the middle of a turn, and that a turn with no `user` item of its own (a retry, if there
is one) does not reach back into the one before. If either happens, mark by the turn's own call ids instead.

Rows already marked `error` stay as they are.

## Interaction model

- **Precondition:** one turn that landed, then a second that is stopped, cancelled or fails. **Trigger:** unchanged (**Stop**).
- **Feedback:** the second turn's rows read **↺ not kept**; the first turn's keep ✓, their card and **Show on part**.
- **Placement, selection response, selection count:** n/a. **Small-screen behavior:** same as desktop.

## Documentation

- **Page:** `docs/ai-partner.md`, only if it says what **not kept** covers. **Example, media:** none.

## Effort

S

## Testing

- **Unit:** `transcript.spec.js`: a landed turn, then one that ends `cancelled`, and again `failed`: only the second turn's rows
  are `discarded`, and the first row keeps its `analysis`. The existing one-turn cases still pass.
- **E2E spec:** `e2e/ai-stress.e2e.js`, navigating to `/`: the repro above; the card count stays 1.
- **Viewports and engines:** the logic is plain data, but the spec drives a worker, so the usual three engines; one viewport
  is enough.
- **Acceptance scenarios this could break:** 24, 34, 35, 37, 38, 39.
- **Closed findings re-run:** `perf-011` (scenario 37, Stop while it solves).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

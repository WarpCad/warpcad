---
title: After a stopped, failed or question-only turn, Undo AI turn is off though the last landed turn is still the newest change
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found by ai-088)
depends: []
status: done
---

**What shipped (2026-12-26).** `send` moves `landedVersion` only for a turn that landed. That alone covers a stopped turn and
a question, which write nothing. A turn that failed or hit a cap after it began building does write: its request and the problem
go into the project (`ai-032`), which moves the version. So `runTurn` now reports the version before and after that note
(`outcome.note`, `src/ai/agent.js`, one file more than listed below), and the button follows that one move only when the
version had not already moved. An edit by the user before or during the turn, **Undo**, **New** and Open still switch it off.
**Undo AI turn** takes back the landed turn's rows; the empty turn's request and problem stay, as any stored request does.
Unchanged: a turn that ends `done` having written something that leaves no History row changed (one that builds a part and
deletes it again, say) still switches the button off.

## Problem

`send` in `src/composables/useAgent.js` sets `chat.landedVersion = landed ? documentStore.raw.version : null` after **every**
turn. A turn that lands nothing (stopped, cancelled, failed, or a question that changed nothing) therefore switches **Undo AI
turn** off, although the turn before it is still the newest change to the project. Seen while driving `ai-088`: a turn landed
(button on), the next one was stopped, and the button was off. The header **Undo** does not take AI steps back, so nothing
else in the app removes that turn in one tap.

`docs/ai-partner.md` ("Stopping and undoing") says the button is available "only while nothing newer has happened since the
turn finished", and names an edit, a shape and an undo as what switches it off. A turn that kept nothing is none of those.

## Affected files

- `src/composables/useAgent.js` (the line above) and `src/composables/useAgent.spec.js`
- `docs/ai-partner.md`, only if the fix changes what it says

## Proposed fix

Keep `landedVersion` when a turn lands nothing: assign it only when `landed`. The store already compares it with the
document's version, so a turn that did write something (a failed turn stores its request and the problem in the project)
still switches the button off unless the version is unchanged. Check that case first; if the stored reply moves the version,
say so in the docs or decide whether it should count. `ctx.aiTurns.at(-1)` must still be the turn the button takes back.

## Interaction model

- **Precondition:** a turn that landed, then a turn that keeps nothing. **Trigger:** **Undo AI turn**.
- **Feedback:** the button stays on, and takes the landed turn back as it did before the second turn.
- **Small-screen behavior:** same as desktop.

## Documentation

- **Page:** `docs/ai-partner.md`, "Stopping and undoing". **Example:** *Add a block. Ask a second thing and press **Stop**.
  Tap **Undo AI turn**: the block goes.* **Media:** none.

## Effort

S

## Testing

- **Unit:** `useAgent.spec.js`: land, then a stopped turn, then a failed one and a question: `canUndoTurn` stays true and Undo
  takes the landed turn back; the existing "Stop keeps nothing from the turn and offers no Undo" case still passes.
- **E2E spec:** `e2e/ai-scripted.e2e.js`, navigating to `/`: the steps under Documentation.
- **Viewports and engines:** plain UI state; one engine and viewport is enough beyond the usual dev pair.
- **Acceptance scenarios this could break:** 24, 37.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

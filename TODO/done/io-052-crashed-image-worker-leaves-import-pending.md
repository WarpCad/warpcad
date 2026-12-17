---
title: A crashed image worker leaves a photo import pending forever
category: io
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

> **What shipped (2026-12-17):** as proposed. `src/sketch/imageClient.js` keeps a map of outstanding requests and rejects all of them ("the image reader stopped unexpectedly — try again") on `error` or `messageerror`; the existing catch blocks turn that into "That image could not be read (…)" for import and a refusal for Auto-trace, and the failed decode is dropped from the cache. After a death the worker stays unavailable, so a retry runs on the main-thread fallback, which is why the button works again. The shared helper was not extracted. E2E added to `e2e/ai-chat.e2e.js`.

## Problem

`src/sketch/imageClient.js`: the worker's `error` handler (in `resolveWorker`) terminates the worker and marks it
unavailable, but `ask()` settles only on a `message`. A request in flight when the worker dies never settles.

Confirmed with a fake worker that fires `error`: `importImageFile` was still pending after 500 ms. The same test on
`src/io/meshClient.js` returned "That model could not be read (the model reader stopped unexpectedly — try again)".

What the user sees:

- **Assistant:** `src/composables/useAgent.js:410-422` raises `chat.attaching` and lowers it in a `finally` that never
  runs. `src/stores/aiChat.js:162` needs `attaching === 0` to send, so Send stays dead until a reload.
- **Sketch photo:** `sketch/ReferenceImagePanel.vue:51-54` stays disabled on "Preparing image…".
- **Auto-trace:** `traceRunning` stays true (`src/stores/sketchEditor.js:470-476`).
- **Saved photo:** `decodeAssetBitmap` caches the dead promise by id, so the photo never loads.

Not known: how often a real worker dies. Running out of memory on a phone photo is the likely cause, and some engines
may not fire `error` then.

## Affected files

- `src/sketch/imageClient.js`, `src/sketch/imageClient.spec.js`

## Proposed fix

Keep a map of outstanding requests. On `error` or `messageerror`, reject them all with a sentence the caller can show,
and drop any cached decode that failed. Follow `src/core/exportClient.js:162-195` and `src/io/meshClient.js`, which
already do this. Leave `core/kernel/evaluationClient.js` alone; its queue works differently. Sharing one small
request/reply helper between the image, mesh and export clients is optional.

## Interaction model

No new control. **Feedback:** the existing "That image could not be read" message appears and the button works again.

## Documentation

None: no control or step changes.

## Effort

S

## Testing

- Unit: an `error` event during import, trace and decode (today's "worker error" cases only send `ok: false` messages);
  a decode retried after a failure.
- E2E at `/`: break the image worker's script with a route, attach a photo to the Assistant, confirm the message shows
  and Send works. All three engines.
- **Acceptance scenarios:** 18, 20. **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

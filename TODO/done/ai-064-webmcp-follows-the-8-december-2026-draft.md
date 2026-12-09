---
title: Bring WebMCP up to the 8 December 2026 draft and settle the origin trial
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, owner request 2026-12-09
depends: []
status: done
---

> **Shipped (2026-12-09):** as proposed, steps 1, 3 and 4. `toWebMcpTool` also had to forward `execute`'s second argument (it dropped it). Step 2 (`toolactivated`) skipped: the AI-working chip already shows WebMCP calls. Origin-trial question is `Q197` in `TODO/OWNER.md`.

## Problem

`src/ai/webmcp/toolShape.js` was written against the WebMCP draft as re-verified on 2026-10-14
(Decision 13 of `docs/decisions/ai-partner.md`). The W3C Community Group draft is now dated
**8 December 2026** (<https://webmachinelearning.github.io/webmcp/>), and Chrome's imperative-API page
was updated 26 November 2026 (<https://developer.chrome.com/docs/ai/webmcp/imperative-api>).
Re-read on 2026-12-09.

**Unchanged:** `document.modelContext`, `registerTool(tool, { signal })` with no `unregisterTool`,
JSON-serialized `execute` results, the `readOnlyHint`/`untrustedContentHint`/`consequentialHint`
annotations, `exposedTo`, `allow="tools"`, and `Permissions-Policy: tools=()`.

**What changed or was added:**

1. **`execute(input, { signal })`**: the second argument is an options object with a **required**
   `signal`. Our `executorFor` ignores it. If the agent cancels a call that is still waiting in the
   `TabEndpoint` queue, the call runs anyway.
2. **Events** `toolactivated` and `toolcancel` (`toolName`), plus `toolchange`. The app could use
   `toolactivated` to show that a browser agent is acting before the write lands.
3. **`outputSchema`** on the tool descriptor (Chrome 159+). Not needed; our results are JSON values
   with no fixed schema per tool.
4. **`debugging` annotation** (Chrome 156+). Not for us.
5. **Chrome 155 deprecates JSON-string input** to `executeTool`. Our `execute` already takes a plain object.
6. **`navigator.modelContext`**: neither the spec nor Chrome's pages mention it now. Decision 13
   reports it removed in Chrome 153. `modelContextOf` still falls back to it, which is harmless.
7. **The 1.5K-character output budget** (`OUTPUT_BUDGET`) was not found on the Chrome pages read on
   2026-12-09 (main, imperative-api, best-practices, build-tools). Decision 13 cites "WebMCP tool
   security", which wasn't read this time. Re-check before changing the budget.

**Origin trial.** Chrome says "Join the WebMCP origin trial from Chrome 149". The hosted app
(`app.warpcad.com`) carries no `Origin-Trial` token: no meta tag in `index.html`, no header (GitHub
Pages can't set one). So on the hosted app, WebMCP works only for users who turned on
`chrome://flags/#enable-webmcp-testing`, which is what `docs/webmcp.md` says. Whether to register
the origin for the trial is the owner's call. It needs a Google account, the token expires with the
trial, and it would make WebMCP reach every Chrome 149+ visitor without a flag. Decision 13 already
left this open ("token requirement for deployed sites not confirmed").

## Affected files

- `src/ai/webmcp/register.js`: `executorFor` takes `{ signal }`; skip a call that is aborted before
  it reaches the endpoint
- `src/ai/webmcp/toolShape.js`: header comment's fact list and date
- `src/composables/useWebMcp.js`: optionally listen for `toolactivated`/`toolcancel`
- `index.html`: an `<meta http-equiv="origin-trial">` tag, **only if the owner registers**
- `docs/decisions/ai-partner.md` Decision 13 fact table, `docs/webmcp.md`

## Proposed fix

1. `executorFor(name, endpoint)` returns `async (rawInput, options) => …`. If `options?.signal?.aborted`
   before `endpoint.handle`, return `{ ok: false, error: 'Cancelled before it ran; nothing changed.' }`.
   Once a call is handed to the endpoint it finishes: a write is never half-cancelled, and
   **Undo AI turn** is how it comes back.
2. Optional, if it stays small: on `toolactivated`, set the AI-working chip's WebMCP state the way a
   live-bridge call does. Skip it if the chip already shows WebMCP calls through `TabEndpoint`.
3. Update the fact table in Decision 13 and `toolShape.js`'s header to the 8 December 2026 draft,
   with the date.
4. **Origin trial: owner question.** Add an item to `TODO/OWNER.md`: register `https://app.warpcad.com`
   for the WebMCP origin trial (registration link on Chrome's WebMCP page), yes or no. If yes, the token
   goes in a meta tag added at build time from an env var, so the native build and local builds don't
   carry it. `docs/webmcp.md` then says the flag is needed only for local copies. Recommended:
   **no** until Claude in Chrome or another agent besides Gemini in Chrome consumes WebMCP tools, since
   the trial token needs renewing and the flag path already serves testers.

## Interaction model

n/a for steps 1 and 3 (a refusal value an agent reads). Step 2, if done, changes no control; the
existing AI-working chip shows earlier.

## Documentation

`docs/webmcp.md`: if the origin trial is adopted, change the requirements line (flag only for local
copies). Otherwise no change. No new pictures.

## Effort

S

## Testing

- `src/ai/webmcp/register.spec.js`: an `execute` whose signal is already aborted returns the
  cancelled value and never calls `endpoint.handle`; one aborted after the hand-off still returns the
  endpoint's result.
- `e2e/webmcp.e2e.js` stays green (its fake `document.modelContext` passes `{ signal }` now). All
  three engines, as it runs today.
- Acceptance: **27** (an in-browser agent adds ten cubes, WebMCP).
- Closed findings re-run: `ai-051` (`delete_bodies` reachable over WebMCP): still registered.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

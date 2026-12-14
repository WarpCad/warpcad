---
title: 28 e2e tests fail on webkit-laptop and chromium-phone at HEAD under E2E_DEV=1, mostly waiting on the Assistant key to read Connected
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by ai-065
depends: []
status: done
---

> **What shipped (2026-12-14).** All resolved; a full `E2E_DEV=1` run on webkit-laptop + chromium-phone passed (1573
> passed, 0 failed). On the production preview only `sketch-primitive` failed. Causes, per failure:
>
> - **`assistant-button` never found (21).** Under the dev server the phone header groups the Assistant into the AI menu
>   (`ui-078`, intended). The specs clicked the header button directly; they now use `clickAssistant`.
> - **`appearance.e2e.js:198`.** Its `**/help/**` route also aborted the app's own `/src/help/*.js` under the dev server.
> - **`overlay-focus.e2e.js:38`, a product bug.** The chosen menu row is removed as its sheet opens, so closing the sheet
>   dropped focus to `<body>`. `AiHeaderEntry` now focuses the menu's trigger first.
> - **`ai-half-sheet.e2e.js:66` and `:81`, two product bugs.** `ai-058`'s connect card left the transcript 64 px in
>   Half, too little for the activity row and its reply; the card now gives up height first once there is a
>   conversation. After Fold and Half (or close and reopen) the transcript came back at its oldest line.
> - **`ai-step-limit.e2e.js:76` and `:158`, a load race in the spec.** A click before the fake WebMCP's tools were
>   registered opened the Key sheet. The spec now waits for them.
> - **`sketch-primitive.e2e.js` (0.66 against 0.69), both servers.** `ui-175`'s Section button, disabled while
>   sketching, sat on the drawing area. It is now hidden there at phone width. The threshold is unchanged.
>
> Follow-ups: `ui-182` (short phones), `testing-065` (nothing runs the dev-only specs; five stale dev-only stills).

## Problem

On 2026-12-10 a full pair run (`E2E_DEV=1 npm run test:e2e:headless`, webkit-laptop + chromium-phone) failed 30 tests.
A clean worktree of HEAD `b592111b`, run on the same two projects with the same spec files, failed 28 of them, so they
do not come from `ai-065`. (The other two were `native-mcp.e2e.js:74`, which `ai-065` caused and fixed.) `E2E_DEV=1` was
needed because the installed `/Applications/WarpCad.app` holds port 5184, which the preview server wants.

About 22 fail the same way: `locator.click` times out waiting for `ai-key-status-text` to read "Connected" (the shared
key setup in the AI specs), or for `assistant-button`, which the 390 px header replaces with `ai-menu-button`
(`src/components/ai/AiHeaderEntry.vue`, `e2e/support/assistantEntry.js`). The rest: `ai-half-sheet.e2e.js:66` and `:81`
(sheet row 641.9 px against 659), `appearance.e2e.js:198` (`viewport` never gets `ready`), `overlay-focus.e2e.js:38`,
`ai-step-limit.e2e.js:76`, `sketch-primitive.e2e.js:548` (canvas share 0.66 against 0.69).

It is not known whether these also fail against the production preview (the default run), on another pair, or only with
the dev server. The runs above could not tell, because port 5184 was taken.

**2026-12-13 (`ui-170`):** on the production preview (port 5184 free), full pair runs on webkit-laptop +
chromium-phone failed only one of these, `sketch-primitive.e2e.js:548` on chromium-phone (canvas share 0.66 against
0.69): 1581 passed, 1 failed, 225 skipped. The same single failure was stored for the unchanged source earlier that
day. So the rest did not reproduce on the preview on this pair.

## Affected files

- `e2e/ai-chat.e2e.js`, `e2e/ai-capture.e2e.js`, `e2e/ai-drawing.e2e.js`, `e2e/ai-starter-copy.e2e.js`,
  `e2e/ai-subscription-route.e2e.js`, `e2e/csp.e2e.js`, `e2e/library-remember-params.e2e.js`,
  `e2e/repeat-placement.e2e.js`, `e2e/ai-half-sheet.e2e.js`, `e2e/ai-step-limit.e2e.js`, `e2e/appearance.e2e.js`,
  `e2e/overlay-focus.e2e.js`, `e2e/sketch-primitive.e2e.js` (and `e2e/support/` for the shared setup)

## Proposed fix

1. With the installed app closed, run the same spec files on the same pair against the production preview. Record which
   still fail.
2. Those that pass on the preview are dev-server-only: mark them with the existing dev-only skip pattern, or fix the
   setup (`ai-key-status-text`) so it connects under both.
3. Those that fail on both: root-cause each (the key setup, the phone header entry, the half-sheet and canvas heights).
   Do not loosen a threshold to pass.

## Effort

M

## Testing

The 28 tests pass on webkit-laptop + chromium-phone in a clean pair run. **Acceptance**: none. **Regression surface**:
`ui-078` (the grouped AI menu in the 390 px header).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

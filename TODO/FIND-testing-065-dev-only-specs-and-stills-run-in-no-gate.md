---
title: The dev-only specs and docs stills run in no gate, and five stills are stale
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, found by testing-062
depends: []
status: open
---

## Problem

Some specs can only run under `E2E_DEV=1` (the scripted provider, the dev host's live bridge). The default run, the
rotation and the pre-push gate all use the production preview, where those specs skip themselves. `testing-062` found
what that costs: 27 tests had been failing under the dev server, two of them on real product bugs (`ui-142`'s activity
row pushed out of the Half sheet by `ai-058`'s card, and the transcript coming back at its oldest line).

The same holds for the dev-only docs stills. On 2026-12-14 `npm run docs:screenshots:dev` failed at HEAD `430e3cb3`
(a clean worktree) with the same five comparisons, light and dark, as with `testing-062`'s change: `ai-chat-panel`,
`ai-chat-overlay-tablet`, `ai-chat-overlay-phone`, `ai-live-bridge` and `ai-connect-starter`.

## Goal

A dev-only regression is seen within a day or two, and the five stills match the app.

## Affected files

- `scripts/e2e-rotate.mjs` or `.githooks/pre-push` (where the dev-only run goes)
- `.claude/commands/test.md`
- `docs/screenshots/ai-*.png`

## Proposed fix

1. Look at each of the five stills' diffs, then re-record with `npm run docs:screenshots:dev -- --update-snapshots`.
2. Give the dev-only specs a standing run: a short list of the specs that skip on the preview, run with `E2E_DEV=1`
   on the current pair after the preview run (about a minute), stored so `stamp check` can see it. Whether it blocks a
   push is the implementer's call; take the smaller option and log it as a question.

## Effort

S

## Testing

- The dev-only list is derived or guarded, so a new `E2E_PREVIEW` skip cannot be left off it.
- `npm run docs:screenshots:dev` is green.
- **Acceptance** — none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

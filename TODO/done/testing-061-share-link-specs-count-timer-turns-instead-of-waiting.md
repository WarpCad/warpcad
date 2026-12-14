---
title: Two useShareLink unit tests fail under heavy load because settle() counts timer turns
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by ui-169
depends: []
status: done
---

**Shipped (2026-12-14):** `linkRead()` waits for the share phase to leave `opening`; `boot()` and every test that
opens a link use it, and no assertion changed. The `settle()` calls left in the file follow steps that finish on
microtasks and zero-delay timers. The second failure was not a slow read: a read abandoned by the first one ran a
Pinia action, which made the earlier test's stores active again (`TROUBLESHOOTING.md`, 2026-12-14). The 2026-12-05
entry cited below was never written. `useShareLinkSnippet.spec.js` opens no share link and passed under the same
delay, so it is unchanged.

## Problem

On 2026-12-05 a full unit run failed two tests in `src/composables/useShareLink.spec.js` at a 1-minute load average of
about 127: the `hostile-merge.ndjson` case (`expected 'opening' to be 'incomplete'`) and *a long share link pasted over
a gist link drops the gist's state* (`expected 'off' to be 'shown'`). Alone, the file passed 50 of 50 three times, and
the next full run passed 11,903 of 11,903. `settle()` waits eight `setTimeout(0)` turns, but reading a share link goes
through `DecompressionStream`, which finishes off the main thread. See `TROUBLESHOOTING.md`, 2026-12-05.

## Affected files

- `src/composables/useShareLink.spec.js`

## Proposed fix

Wait for the state the test is about (`vi.waitFor` on the share or gist phase, or on the composable's own pending
promise) instead of a fixed number of turns. Keep the assertions as they are.

## Effort

S

## Testing

Unit only: the file passes alone and, to show the fix, with `DecompressionStream`'s output delayed by a real timer
(RED against the old `settle()`). **Acceptance**: none. **Regression surface**: `io-016`, `ui-171`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

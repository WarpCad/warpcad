---
title: Load times say which browser engine they came from
category: perf
kind: finding
priority: low
model: sonnet
milestone: none — filed and closed 2026-12-03 from the first real load data
depends: []
status: done
---

> **What shipped.** As below. `browserEngine` in `src/core/loadMetrics.js` names the engine; the recorder adds it as
> the `browser` attribute. Releases up to v1.29.0 send none.

## Problem

The first real loads reached Sentry from v1.29.0 with no browser name, although `docs/privacy.md` and `perf-007` said
Sentry works it out from the request. With `dataCollection.userInfo` off, SDK 11.11.0 marks every metric envelope
`infer_user_agent: "never"`. Safari, Chrome and Firefox loads could not be compared.

**Decided 2026-12-03 (owner):** "Add browser". The app sends one fixed word with each timing.

## Proposed fix

A `browser` attribute with the words `chromium`, `firefox`, `webkit` or `unknown`, worked out in the page from the user
agent, which is never sent. User info stays off, since turning it on would also let Sentry infer the IP address.

## Interaction model

Does not apply. No control, panel or gesture is added.

## Documentation

`docs/privacy.md` ("Load times") lists the new word and no longer says Sentry works out the browser.
`bench/README.md` gives the grouping steps, corrected against the first data. `docs/decisions/load-statistics.md`
records why.

## Testing

Unit: `src/core/loadMetrics.spec.js` (user agents, including iPhone browsers), `loadTimings.spec.js`, and the wire spec
(only a listed word leaves the SDK). E2E: `e2e/load-timings.e2e.js` checks the word against the real engine on all nine
projects. **Acceptance**: none. **Regression surface**: `perf-007`. **After the next release**: `browser` arrives in
Sentry (`TODO/OWNER.md` W8).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

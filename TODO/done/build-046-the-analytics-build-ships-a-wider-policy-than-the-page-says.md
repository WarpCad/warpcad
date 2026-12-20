---
title: The analytics build ships a wider Content Security Policy than the page and the decision record describe
category: build
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-20**, as proposed. The client ID is new on each load and stored nowhere (Q265), the referrer is cut to its
> origin, and the document title is not sent. The one added host is `connect-src https://www.google-analytics.com`.
> Whether GA4 counts the hand-built request is not verified: OWNER.md M14, after the next push and deploy.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`index.html:7-17` and `docs/decisions/ai-partner.md` (decision 8) state two guarantees: injected script "cannot post
the stored API key anywhere but the two hosts the app already talks to", and "`img-src` has no remote host, which closes
the image-beacon exfiltration route". A build with `GA_MEASUREMENT_ID` set, which is the production build, adds
`script-src https://www.googletagmanager.com`, `connect-src https://*.google-analytics.com
https://*.analytics.google.com` and `img-src https://*.google-analytics.com` (`scripts/analytics-build.mjs:21-25`,
`:62-67`). With those:

1. `gtag.js` (third-party code, about 150 kB) runs in the origin whose IndexedDB holds the Anthropic key and the GitHub
   and GitLab tokens.
2. Injected script can post the key to an attacker's own Analytics property (`…/g/collect?tid=G-…`), and an HTML-only
   injection can do it with an `<img>`. This is the known "exfiltrate through Google Analytics" bypass.
3. `www.googletagmanager.com` serves any container, the attacker's included.

- **Attacker:** someone who already has an injection on the origin. None was found in this audit, so this is lost
  defence in depth and a third-party trust question, not a live hole. **Impact if an injection is ever found:** the key
  and tokens leave through a host the policy allows.

The tests do not show the gap: `src/csp.spec.js` reads `index.html` only, so it pins a policy production does not ship;
`e2e/csp.e2e.js:197-250` asserts the Google additions as intended. Related and still open: OWNER.md K2 (turn off
enhanced measurement, which listens for the `history.replaceState` the app calls when it clears a share hash).

Not verified: the live page was not fetched; `TODO/VERIFY.md` records the ID as set on 2026-10-17.

## Affected files

- `index.html:7-17`, `docs/decisions/ai-partner.md` (decision 8), `docs/decisions/analytics.md`
- `scripts/analytics-build.mjs:21-25`, `:62-67`, `vite.config.js` (the `analyticsSources` plugin)
- `src/analytics/`, `src/csp.spec.js`, `e2e/csp.e2e.js:197-250`

## Proposed fix

**Decided 2026-12-18 (owner): send the page view with our own `fetch` and drop `gtag.js`.** One request to
`/g/collect` from `src/analytics/` with the fields a page view needs. This removes the script host, the cookies and the
third-party code from the key's origin. The collect host stays in `connect-src`, so route 2 above narrows (no `img-src`
host, no script host) but does not close. Analytics' own reports may show fewer derived fields.
Offered and not chosen: keeping `gtag.js` and correcting the record, and turning analytics off for the app origin.

`csp.spec.js` gains the case that pins the policy the analytics build really ships.

OWNER.md K2: this settles its step 2 (enhanced measurement is a `gtag.js` feature) for the app origin. Its data
retention and Google signals steps are server-side settings and stay with K2. When this task lands, note that in K2.

## Effort

M

## Testing

- Unit: `src/csp.spec.js`: the shipped policy for a build with an ID, pinned host by host; `scripts/analytics-build.spec.js`
  follows. `src/analytics/*.spec.js` with `fetch` mocked (one request, no document content, no path beyond
  the origin's).
- E2E: `e2e/csp.e2e.js` updated to the new policy; Chromium only is enough for the policy text, all three engines for
  "no `securitypolicyviolation`".
- No UI: Interaction model does not apply. **Documentation:** `docs/privacy.md`, if what is sent changes.
- **Acceptance scenarios:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Analytics: Google Analytics 4 (page views only)

**Status:** accepted 2026-10-17 (`TODO/build-007`). The owner asked for Google Analytics 4 by name
and decided on 2026-10-16 to use a separate GA property for WarpCad and **no consent banner**. This
record is short on the winner and honest about the alternatives, as `CLAUDE.md`'s Library decisions
section asks. GA4 is a third-party service, not an npm dependency: nothing is added to
`package.json`.

**Amended 2026-12-20 (`TODO/build-046`, owner decision of 2026-12-18): the app sends the page view
with its own `fetch`. Google's `gtag.js` is no longer loaded,** so no third-party script runs in the
origin that holds the user's API key and tokens, and no cookie is set.

## What the app needs

- A light count of visits to the hosted app (GitHub Pages, custom domain `app.warpcad.com`). The
  expected audience is small, mostly the owner.
- **Inert by default.** A build without a measurement ID makes no request and allows no Google
  host in its Content-Security-Policy.
- **Nothing private leaves the browser**: no URL hash (`#/gist/<id>`, `#/help/…`), no document
  content, project name, AI key or IndexedDB data.
- No backend of our own (`docs/decisions/hosting.md`), so the target is a hosted service.
- Nothing from `npm run dev`, a local preview or a test run.

## Options compared

Numbers fetched 2026-10-17 from the GitHub API and by downloading each script. The GA4 column
describes GA4 with its own `gtag.js`, as chosen then; see "Decision" for what ships now.

| | **Google Analytics 4** | Plausible (hosted or self-hosted) | GoatCounter (hosted or self-hosted) | Umami (self-hosted or cloud) | No analytics |
|---|---|---|---|---|---|
| Needs a server we run | No (Google hosts it) | Hosted plan is paid; self-hosting needs a server and a database | Free hosted tier for non-commercial use; self-hosting is one binary | Cloud free tier, or self-host | No |
| Cookies | Yes (`_ga`, `_ga_<id>`) | No | No | No | n/a |
| Script size (minified / gzip) | `gtag.js` **439,625 / 152,842 bytes**, loaded from Google, plus about 1.1 / 0.7 kB of our own loader | 2,841 / 1,285 bytes | 9,213 / 3,319 bytes | 4,810 / 2,333 bytes | 0 |
| Licence | Proprietary service | AGPL-3.0 | EUPL-1.2 | MIT | n/a |
| Stars | n/a | 29,519 | 6,067 | 39,434 | n/a |
| Issues, open / closed | n/a | 60 / 753 | 50 / 582 | 109 / 2,241 | n/a |
| Latest release | n/a (service) | v3.2.1, 2026-05-15 | v2.7.0, 2025-12-15 | v3.4.0, 2026-09-17 | n/a |
| Contributors | n/a | 100+ | 65 | 100+ | n/a |
| CSP footprint | Three hosts across `script-src`, `connect-src`, `img-src` (below) | One host | One or two hosts | One host (self-hosted: our own) | none |
| Why it might be right | Already used by the owner on another site; free; no server | Privacy-first, tiny | Smallest to run, free for small sites | Self-hosted, MIT | The most private |

### Rejection table

| Option | Why not (here) |
|---|---|
| Plausible | A better privacy story and 1/100th of the script, but the hosted plan costs money and the owner asked for GA4; self-hosting would add the server this project deliberately does not have. Stays a drop-in later: swap `src/analytics/analytics.js` and the hosts in `scripts/analytics-build.mjs`. |
| GoatCounter | Same reasoning: cookie-free and tiny, but the owner chose GA4. The best replacement if the cookie note becomes a problem. |
| Umami | Needs a server and a database for the self-hosted path; the cloud tier was not asked for. |
| No analytics | The status quo. Gives the owner no sign of whether the hosted app is used at all, which is the point of the task. |
| GA4 via Tag Manager (a GTM container) | Adds `gtm.js`, a second container to maintain and a wider CSP, for the same page view. |

The owner's choice of service stands. The cookie and the 150 kB script that counted against GA4
went away in `build-046`; if Google as a recipient ever matters (a wider audience, the EU/UK),
GoatCounter or Plausible is the move, and the consent decision reopens either way.

## Decision

**GA4 as the service, with a hand-written sender**, `src/analytics/analytics.js`: one `fetch` POST
to `https://www.google-analytics.com/g/collect` per load. No dependency and no third-party script.

Three ways to get there were weighed on 2026-12-18:

| Option | Outcome |
|---|---|
| Our own `fetch` to `/g/collect` | **Chosen.** Removes the script host, the cookies and the third-party code from the key's origin. |
| Keep `gtag.js` and correct the record | Rejected: about 150 kB of Google's code would keep running beside the stored key and tokens, and `www.googletagmanager.com` serves any container, an attacker's included. |
| Turn analytics off for the app's origin | Rejected: the owner wants the count of visits. |

**The cost.** `/g/collect` is the endpoint `gtag.js` itself uses; Google does not document it or
promise it stays. The documented Measurement Protocol (`/mp/collect`) needs an API secret, which a
public page cannot keep. If Google changes the endpoint, visits stop being counted and nothing else
breaks. Reports show fewer derived fields than with the tag.

### The measurement ID

It is public (it is in every visitor's page) but comes only from build configuration, never from
source: the Actions **variable** `GA_MEASUREMENT_ID` (`vars.GA_MEASUREMENT_ID`) is passed by
`.github/workflows/pages.yml` to `npm run build`, which reads `GA_MEASUREMENT_ID` or
`VITE_GA_MEASUREMENT_ID` (`scripts/analytics-build.mjs`, `measurementId()`) and bakes it in as
`__GA_MEASUREMENT_ID__` (`vite build` only; the dev server always gets `''`). Only a well-formed
`G-XXXXXXXX` value counts, so a typo or a pasted `UA-` ID is ignored rather than used. Unset the
variable and the next deploy sends nothing.

### Inert unless every gate passes (`initAnalytics`, unit-tested with mocks)

A valid ID; a production build; `https:`; a host that is not `localhost`, `127.0.0.1`, `[::1]` or
`*.localhost` (so `vite preview` and `npm run dev` never report); not an automated browser
(`navigator.webdriver`, so Playwright never reports); and no Do Not Track or Global Privacy
Control signal. The request is sent after the `load` event so it never competes with first paint
(`TODO/build-002`).

### What is sent

One POST with no body; everything is in the query. `src/analytics/analytics.spec.js` pins the list of
fields.

| Field | Value |
|---|---|
| `v`, `tid`, `en` | `2`, the measurement ID, `page_view` |
| `dl` | The app's **origin + pathname only**, taken once at start. The hash and the query string are never sent. A deploy under a sub-path keeps the sub-path. |
| `dr` | The **origin only** of another website that linked here; left out when there is none, or it is the app itself |
| `ul`, `sr` | Browser language, screen size |
| `cid`, `sid`, `sct`, `_ss` | A random visitor number made new on each load, and the start of a one-view session |
| `npa` | `1`: no ad personalisation |

- **No title, no document content.** The document title is left out, unlike the tag.
- The request itself carries what any request does: user agent, the `Origin` header and the IP
  address, from which Google derives a coarse location.
- **IP handling.** GA4 does not log or store IP addresses; it derives a coarse location and
  discards the address.
- **Cookies.** None. The request is sent with `credentials: 'omit'` and nothing is written to
  cookies or web storage, so **every load counts as a new visitor**: "users" in the reports means
  page loads. There is no consent banner (owner decision); the privacy page (`docs/privacy.md`) says
  what is sent and lists the opt-outs. Cookies `_ga` and `_ga_<id>` set by the earlier tag are no
  longer read or sent to Google.
- **Not in code's control, owner's checklist** (`TODO/OWNER.md` K2): the data stream's event data
  retention and Google signals settings. Enhanced measurement, the third setting once listed there,
  is a `gtag.js` feature and no longer applies to the app.

### CSP: the host added, and only with an ID

`index.html` as committed has no Google host. A build given a valid ID gains exactly one (build-only
Vite plugin, `addAnalyticsSources()`):

| Directive | Added | Why |
|---|---|---|
| `connect-src` | `https://www.google-analytics.com` | The page view's `fetch` |

No `script-src` or `img-src` entry, no wildcard and no regional host. `src/csp.spec.js` pins the
whole shipped policy, and `e2e/csp.e2e.js` asserts on the production build that the `fetch` raises no
violation while a Google script, a Google image and every other Google host are refused.
**What stays open:** injected script could send data to this host under another Analytics property
(`ai-partner.md` decision 8). **If real hits ever fail with a CSP error in the console, widen by that
one host and record it here.**

### What was not verified here

No event sent by this sender has reached Google: it is proved with `fetch` mocked and with Google's
hosts stubbed in the browser. Whether GA4 counts a request with these fields is the owner's Realtime
check after the next deploy (`TODO/OWNER.md` M14).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Gather load-time statistics from real visits
category: perf
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-03 at the owner's request
depends: []
status: done
---

**What shipped (2026-12-03).** As proposed. Two additions: the recorder waits up to one second for the
first-contentful-paint entry, which browsers can deliver after the first frame is shown (the new E2E spec failed
on 3 of 9 projects without it), and a spec runs the real SDK with a capturing transport to check what leaves it.
The allowed names live in `src/core/loadMetrics.js` and the gates shared with page views in
`src/core/visitGates.js`. Benchmark: `bench/results/2026-12-03-perf-007.md`; "no Sentry file before usable" holds
under `slow4g`, and on localhost fails the same way before and after. No deploy has happened, so nothing is
claimed about arrival in Sentry (`TODO/OWNER.md` W7). The consent assumption is Q172.

## Goal

Know how long the hosted app takes to load for the people who use it, so a change that makes it
slower is seen and a fix can be shown to have worked.

Today there are lab numbers only. `bench/bundle-load.mjs` (`perf-002`, `perf-005`) loads the app on
one Mac, in headless browsers with software graphics and a simulated network. Its own results file
lists "a real phone, a real GPU, a real network" as not measured.

Done means:

1. Each page load records its stages as browser User Timing entries named `warpcad:load:*`, visible in
   DevTools on any build, with no account needed.
2. The hosted web app sends those stages to Sentry as metrics, with nothing that identifies a person or a project.
3. Anyone with the Sentry project can read the median, p75 and p95 of each stage, split by release, first
   or repeat visit, and screen size. `bench/README.md` says how.
4. `docs/privacy.md` tells visitors what is sent and how to stop it.

## Research (2026-12-03)

| Option | What it gives | Verdict |
|---|---|---|
| **Sentry metrics** (`Sentry.metrics.distribution`) | Our own timings, with p50 to p99, grouped by attributes | **Use.** `@sentry/vue` 11.11.0 is installed and the deployed page already allows its host. No new dependency, no new host, tracing stays off. Every plan includes 5 GB of metrics. |
| Sentry tracing (`browserTracingIntegration`) | Page-load spans and Web Vitals, automatically | No. `docs/decisions/error-reporting.md` rules tracing out, and `errorReporting.js` blocks the integration because it times the frame path. It does not know when the 3D view is drawn. |
| GA4 custom events | Our own timings in the analytics already deployed | No. Google's own guide gets p75 by exporting to BigQuery and writing SQL. The GA decision is page views only. |
| `web-vitals` 6.2.3 (Apache-2.0) | LCP, INP, CLS, FCP, TTFB | No. It collects but does not store. FCP and TTFB need a few lines without it. INP and CLS are not load times. LCP does not fit (below). |
| Chrome UX Report (CrUX) | Google's public data from Chrome users | No. Only sites above an undisclosed traffic level are included, and it has no Safari or Firefox. |
| Lighthouse CI | Lab scores on each build | No. It repeats what `bench/bundle-load.mjs` does, in Chromium only, and does not know when our 3D view is ready. |
| Our own endpoint | Anything | No. The project has no backend (`docs/decisions/hosting.md`). |

Not compared: paid monitoring services and Cloudflare Web Analytics. Both add a new third-party host.

**Why not LCP.** An element counts for Largest Contentful Paint only if it is an image, a video with a
poster, an element with a background image, or text (Paint Timing spec, "timing-eligible"). A
`<canvas>` is none of these, so LCP would time a label and ignore the model view.

Sources: <https://docs.sentry.io/platforms/javascript/guides/vue/metrics/>,
<https://docs.sentry.io/product/metrics/>, <https://docs.sentry.io/pricing/>,
<https://w3c.github.io/paint-timing/>, <https://web.dev/articles/vitals-ga4>,
<https://developer.chrome.com/docs/crux/methodology>, <https://www.npmjs.com/package/web-vitals>.

## Interaction model

Does not apply. No control, panel or gesture is added.

## Documentation

- **Page:** `docs/privacy.md`. It now says page views are the one thing the hosted app reports, so that
  opening must change. Add a "Load times" section: what is sent, what is never sent, and that the opt-outs apply.
- **Example:** extend "Try it: check what a visit sends". Reload, open DevTools, **Performance**, and find
  the `warpcad:load:*` entries. Then turn on Do Not Track, reload, and see no metrics request.
- **Media:** none.

## Affected files

- `src/loadTimings.js` (new): records the stages. Sits beside `src/firstFrame.js`.
- `src/core/errorReporting.js`: sends them. It stays the only file that calls Sentry.
- `src/main.js`: wires the two together.
- `docs/decisions/load-statistics.md` (new), `docs/decisions/error-reporting.md`, `docs/privacy.md`, `bench/README.md`

## Proposed fix

**1. Stages.** All in milliseconds from navigation start. Subtract `activationStart` if the page was prerendered.

| Metric | Moment |
|---|---|
| `load.ttfb` | `responseStart` of the navigation entry |
| `load.fcp` | `first-contentful-paint`, where the browser reports it |
| `load.boot` | first line of `main.js` runs |
| `load.mounted` | `app.mount()` returns |
| `load.frame` | viewport has `data-webgl="ready"` and `data-frames-rendered` of 1 or more |
| `load.shown` | second `requestAnimationFrame` callback after `load.frame` |
| `load.no_frame` | a count, sent when no frame was drawn within `FIRST_FRAME_TIMEOUT_MS` |

`load.frame` is the same test as the bench's `frame`, so lab and field can be compared there. Do not call
`load.shown` "usable". The bench's `usable` also needs the Library's Cube row laid out, and it was
measured at laptop width only.

**2. Attributes.** Fixed words only, never free text.

- `visit`: `first` or `repeat`. Repeat means `navigator.serviceWorker.controller` was set **before**
  `startPwa` runs. Later is too late: the worker uses `clientsClaim`, so it takes over during a first visit.
- `nav`: `navigate`, `reload`, `back_forward` or `prerender`.
- `form`: `phone`, `tablet` or `laptop`, from the window width.
- `installed`: whether the app runs as an installed PWA.
- `network`: `effectiveType`, or `unknown` (Firefox and Safari do not report it).

Sentry adds the release and the browser name itself.

**3. Skip loads that would spoil the numbers.** If the tab was hidden at any time before `load.shown`, send
nothing. Browsers pause animation frames in hidden tabs, so the time would be huge and wrong.

**4. Send.** Hold the stages until the SDK is ready, then call `Sentry.metrics.distribution(name, value,
{ unit: 'millisecond', attributes })`. Keep today's order: the SDK is fetched after the first frame
(`perf-006`), and this must not move it earlier. Send nothing unless all of these hold:

- a DSN is set, the build is production, and the page is `https:` on a host that is not this machine
- `navigator.webdriver` is not true
- Do Not Track and Global Privacy Control are off
- the app is not in the native shell (`src/native/shell.js`). The App Store label declares crash data
  only, so sending timings from the iOS app would make it false.

Share these checks with `initAnalytics` instead of copying them.

**5. Enforce privacy in one place.** Add `beforeSendMetric` to `Sentry.init`. It drops any metric not named
in the table and removes any attribute not listed above, apart from those Sentry adds (release,
environment, SDK name and version). In 11.11.0 shared scope attributes are merged in **after** this
callback, so it cannot see them. The app must never call `Sentry.setAttribute` or `setAttributes`;
add a test that fails if it does. Each metric also carries Sentry's trace id, so say on the privacy
page that timings and a crash report from the same page load may share an id.

**6. Read it.** In `bench/README.md`, give the steps for p50, p75 and p95 of `load.frame` by release and
by `visit`, and these warnings:

- Always show the number of loads beside a percentile. Under about 50 loads, quote the median only.
  The audience is small.
- People who leave before the SDK arrives are not counted, so the slowest loads are under-counted.
- Compare first visits with first visits. Mixing them with repeats hides changes.

**Assumption, taken from the owner's request:** sending timings needs no new consent banner, as with page
views (`docs/decisions/analytics.md`). Log it as a question in `TODO/OWNER.md` and go on.

**Not in this task:** time until a saved project is back on screen after a reload. That needs a signal from
the restore and evaluation path. File it as its own task once these numbers exist.

## Effort

M

## Testing

- **Unit** (`src/loadTimings.spec.js`, `src/core/errorReporting.spec.js`), with Sentry, the clock and the
  DOM mocked: each stage's value; prerender subtraction; a hidden tab sends nothing; first or repeat is read
  before `startPwa`; a missing FCP or `effectiveType` does not throw; no frame sends `load.no_frame`; each
  gate in step 4 blocks sending by itself; `beforeSendMetric` drops an unknown name and an unknown
  attribute; an error inside the recorder never stops the app from booting.
- **E2E** (`e2e/load-timings.e2e.js`, opens `/`): the `warpcad:load:*` entries exist, are in order, and no
  metrics request leaves the page. All three engines and all three viewports, because the stages depend
  on WebGL and layout. The closed-tab and real-network cases stay unit-only.
- **Performance target:** with a dummy DSN, `node bench/bundle-load.mjs --runs 7` before and after:
  `frame` and `usable` medians move less than the run-to-run spread, and no Sentry file is fetched
  before `usable`.
- **After the next deploy** (agent, with the Sentry tools): `load.frame` arrives with a release and a
  `visit`, and nothing outside the list. The 5 GB quota allows at least 350,000 loads a month if every
  metric were the 2 KB maximum; read the real size from Sentry's Stats page. If no deploy has happened,
  say so and claim nothing.
- **Acceptance scenarios:** 1 (as for `perf-006`).
- **Closed findings re-run:** `build-004` (silent without a DSN, scrubbed), `build-007` (page view gates,
  since the checks are shared), `perf-006` (SDK after the first frame).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

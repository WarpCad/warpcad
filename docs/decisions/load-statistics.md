# Load-time statistics: Sentry metrics

**Status:** accepted 2026-12-03 (`TODO/perf-007`).

## What the app needs

- How long the hosted app takes to load for real visitors, by release, first or repeat visit and
  screen size, as median, p75 and p95.
- A moment that means "the 3D view is on screen", which only the app knows.
- No new dependency, host or backend; nothing that identifies a person or a project.
- No cost on the cold load path.

## Options compared (researched 2026-12-03)

| Option | What it gives | Verdict |
|---|---|---|
| **Sentry metrics** (`Sentry.metrics.distribution`) | Our own timings, p50 to p99, grouped by attributes | **Chosen.** `@sentry/vue` is already installed and the deployed page already allows its host. Tracing stays off. Every plan includes 5 GB of metrics. |
| Sentry tracing (`browserTracingIntegration`) | Page-load spans and Web Vitals, automatically | Rejected, below |
| GA4 custom events | Our timings in the analytics already deployed | Rejected, below |
| `web-vitals` 6.2.3 (Apache-2.0) | LCP, INP, CLS, FCP, TTFB | Rejected, below |
| Chrome UX Report | Google's public data from Chrome users | Rejected, below |
| Lighthouse CI | Lab scores on each build | Rejected, below |
| Our own endpoint | Anything | Rejected, below |

Not compared: paid monitoring services and Cloudflare Web Analytics, which each add a third-party host.
Stars, issue ratios and maintainer counts were not collected: no package is being added. Collect them
before adding one.

## Rejection table

| Option | Why not |
|---|---|
| Sentry tracing | `error-reporting.md` rules tracing out and `errorReporting.js` blocks the integration, because it times the frame path. It does not know when the 3D view is drawn. |
| GA4 custom events | Google's own guide gets p75 by exporting to BigQuery and writing SQL. The analytics decision is page views only. |
| `web-vitals` | It collects but does not store. First paint and first byte need a few lines without it; INP and CLS are not load times. |
| Chrome UX Report | Only sites above an undisclosed traffic level, and no Safari or Firefox. |
| Lighthouse CI | Repeats `bench/bundle-load.mjs`, in Chromium only, and does not know when the view is ready. |
| Our own endpoint | The project has no backend (`hosting.md`). |

**Why not Largest Contentful Paint.** Only images, video posters, background images and text are
eligible (Paint Timing, "timing-eligible"). A `<canvas>` is none of these, so LCP would time a label.

Sources: <https://docs.sentry.io/platforms/javascript/guides/vue/metrics/>,
<https://docs.sentry.io/product/metrics/>, <https://docs.sentry.io/pricing/>,
<https://w3c.github.io/paint-timing/>, <https://web.dev/articles/vitals-ga4>,
<https://developer.chrome.com/docs/crux/methodology>, <https://www.npmjs.com/package/web-vitals>.

## How it works

- `src/loadTimings.js` writes each stage to User Timing as `warpcad:load:*` on every build.
- `sendLoadMetrics` in `src/core/errorReporting.js` hands them to the SDK after it has started. The SDK
  is still fetched only after the first frame (`perf-006`).
- The names and the fixed words live in `src/core/loadMetrics.js`. `scrubMetric` (`beforeSendMetric`)
  drops anything else. **Never call `Sentry.setAttribute` or `setAttributes`:** shared attributes are
  merged after that callback. A spec scans the source for it.
- Gates (`src/core/visitGates.js`, shared with page views): production, `https:`, not this machine,
  not automated, no Do Not Track or Global Privacy Control. Also nothing without a DSN or in the
  native shell, whose App Store label declares crash data only.
- A load whose tab was hidden before the first frame was shown is dropped.
- **The browser is one word the app works out** (`browserEngine`, `TODO/perf-008`, owner's decision
  2026-12-03). The first real data had no browser: with `dataCollection.userInfo` off, SDK 11.11.0
  marks every metric envelope `infer_user_agent: "never"`. Turning user info on would also let Sentry
  infer the IP address, so it stays off. The word names the engine, and the user agent is never sent.
- Not measured: the time until a saved project is back on screen after a reload.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

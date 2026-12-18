# Error reporting: Sentry (`@sentry/vue`; source maps uploaded with `curl`)

**Status:** accepted 2026-10-17 (`TODO/build-004`). The user asked for Sentry by name; this record
still compares it against real alternatives, as `CLAUDE.md`'s Library decisions section requires.

## What the app needs

- Production errors from the Pages deploy (`app.warpcad.com`) with **readable stack traces**.
- **No secret in the bundle or the repository.** Only the DSN (submit-only by design) may be public.
- **Inert by default.** No DSN: nothing is sent and nothing extra is allowed by the CSP. No auth
  token: nothing is uploaded and nothing about the build changes.
- **Nothing private leaves the browser**: no document content, no AI key or GitHub token
  (`src/storage/tokenStorage.js`), no URL hash fragment (`#/gist/<id>`), no IndexedDB contents.
- No backend of our own (`docs/decisions/hosting.md`), so the reporting target must be a hosted
  service or a third-party instance.

## Options compared

Numbers fetched 2026-10-17 from the npm registry and the GitHub and GitLab APIs.

| | Sentry (`@sentry/vue`) | GlitchTip (Sentry-compatible, self-hosted or hosted) | Bare `window.onerror` POST | No reporting |
|---|---|---|---|---|
| Source-map unminifying | Yes (`@sentry/vite-plugin` upload) | Yes (accepts the same SDK and source-map uploads) | No (we would build symbolication) | n/a |
| Vue error handler, unhandled rejections | Yes (`app.config.errorHandler`, global handlers) | Same SDK | Hand-written | n/a |
| Needs a server we run | No (hosted) | Yes, or a paid hosted plan | Yes (an endpoint, storage, rate limiting, abuse control) | No |
| SDK in the bundle | See "Bundle cost" below | Same SDK | ~0 | 0 |
| SDK licence | MIT (npm `license` field) | Same SDK | n/a | n/a |
| Server licence | Server is FSL (not used; we use their hosted service) | MIT, self-hostable | n/a | n/a |
| Stars | `getsentry/sentry-javascript` 8,762; `getsentry/sentry` 45,590 | GitLab `glitchtip-backend` 361, `glitchtip-frontend` 69 | n/a | n/a |
| Issues, open / closed (SDK repo) | 420 open / 9,191 closed (4.4% open) | not published in a comparable form | n/a | n/a |
| Last release | `@sentry/vue` 11.8.0 on 2026-10-15 (2 days before this record) | GitLab last activity 2026-10-16 | n/a | n/a |
| Maintainers | Company-staffed: 100+ contributors on the SDK repo; the npm scope is published by the `sentry-bot` account | Small team (a company, but far fewer contributors) | Us | n/a |

### Rejection table

| Option | Why not |
|---|---|
| GlitchTip | Someone must run or pay for an instance, which this static-only, no-backend project does not have, and the SDK in the browser would be the same Sentry SDK anyway. It stays a drop-in later: it speaks the Sentry protocol, so only the DSN changes (and the CSP host). |
| Bare `window.onerror` POST | Needs an endpoint we do not have, no source-map support (so no readable stacks, the main goal), and every privacy rule below would be ours to get wrong with no battle-tested grouping, rate limiting or dedupe. |
| No reporting, rely on user reports | This is the status quo. It misses every error a user does not bother to describe, and gives no stack at all from a phone. The cost of reporting is bounded by the scrubbing rules below. |

## Decision

**Sentry**, the hosted service, with `@sentry/vue` 11.8.0 as a production dependency and
source maps uploaded by a `curl` step in the Pages workflow. (`@sentry/vite-plugin` was used first
and dropped on 2026-10-17, `build-009`; see the next section.)

### Change 2026-10-17 (`build-009`): no build plugin

`@sentry/vite-plugin` 11.8.0 pulled the build-time package `sentry@0.45.0`, licensed
**`FSL-1.1-Apache-2.0`** (source-available, not open source). `npm run licenses` checks production
dependencies only and never saw it, and nothing of it reached `dist/`, but it does not fit an AGPL
project's toolchain. The project owner ruled to drop the plugin. The Sentry decision itself stands.

- `package.json` and the lockfile no longer contain the plugin, `@sentry/bundler-plugins`, `sentry`
  or any FSL package (`scripts/sentry-upload.spec.js` guards it).
- `build.sourcemap` is still `'hidden'` only when `SENTRY_AUTH_TOKEN` is set. The
  *Upload source maps to Sentry* step in `.github/workflows/pages.yml` then creates the release and
  posts each bundle file (with a `Sourcemap` header) and its `.map` to
  `POST /api/0/organizations/{org}/releases/{version}/files/` with `curl --fail`, under the name
  `~/<BASE_PATH>/assets/<file>`. The next step deletes every `.map` from `dist/`.
- Release name: `SENTRY_RELEASE` for the upload and `VITE_SENTRY_RELEASE` for `Sentry.init` are the
  same expression (the commit SHA); the spec checks they stay equal.
- Behaviour change from the plugin: an upload error now **fails the job** (the plugin only logged),
  so a Sentry outage can block a deploy. Chosen deliberately: a silent pass would ship unreadable
  stacks unnoticed. With `SENTRY_DSN` set but the token, org or project missing, the step warns and
  skips.
- Not confirmed against a live project: the legacy release-files API is documented by Sentry, but
  was not exercised here. See `TODO/VERIFY.md` build-009.

### Licence result (`npm run licenses`)

- `npm run licenses` (production dependencies, the existing allow-list, unchanged) **passes** with
  `@sentry/vue` installed: every package in its tree is MIT, ISC, BSD or Apache-2.0.
- **Resolved by `build-009` (history):** `@sentry/vite-plugin` pulled the
  npm package `sentry@0.45.0`, which declares **`FSL-1.1-Apache-2.0`** (Functional Source License;
  converts to Apache-2.0 two years after each release; it forbids offering a competing product).
  It is a **build-time-only** dependency (the upload CLI), it is not in `--production`, and nothing
  of it reaches `dist/`. It is therefore outside the allow-list's scope, and the list was not
  edited. The rest of the plugin tree (`@sentry/bundler-plugins`, `glob`, `dotenv`, `magic-string`,
  `oxc-parser`, `supports-color`) is MIT, BlueOak-1.0.0 or BSD-2-Clause. If the FSL package is not
  acceptable in a copyleft project's *build* toolchain, the fallback is to drop the plugin and
  upload with `curl` against Sentry's API in the workflow (more code, no new licence).

### Keys: what is secret

| Value | Secret? | Where | Why |
|---|---|---|---|
| DSN | No (by design) | GitHub Actions **variable** `SENTRY_DSN`, passed to the build as `VITE_SENTRY_DSN` | The browser must use it; it can only submit events. |
| Auth token | **Yes** | GitHub Actions **secret** `SENTRY_AUTH_TOKEN`, never `VITE_`-prefixed | Uploads releases and source maps. Create it with only `project:releases` and `org:read`, named for this repo's Pages workflow so it can be revoked alone. |
| Org, project slug | No | Actions variables `SENTRY_ORG`, `SENTRY_PROJECT` | Names only. |

Chosen storage: a **repository secret** (the `build` job declares no `environment`, so an
environment-scoped secret would be empty there). The token is read in exactly one place, the
`npm run build` step's `env:` in `.github/workflows/pages.yml`, which has no `pull_request`
trigger, so forks never receive it. The workflow never `echo`es an env value. Local use: a
gitignored `.env.sentry.local` (covered by `.env.*` and `*.local`), or leave it unset.

### Build

- `build.sourcemap` is `'hidden'` **only when `SENTRY_AUTH_TOKEN` is set**: maps are generated,
  the bundle carries no `//# sourceMappingURL`, the workflow uploads them and then deletes every
  `dist/**/*.map`, so Pages never serves them. With no token the build
  is unchanged (no maps, no plugin). The logic is `sentryBuildOptions()` in
  `scripts/sentry-build.mjs`, unit-tested.
- Release name: `SENTRY_RELEASE` (the commit SHA in CI), the same value as `VITE_SENTRY_RELEASE`
  given to `Sentry.init`. A mismatch is the usual reason Sentry shows minified frames.

### CSP: the ingest host (the part that needs the project owner)

The Sentry ingest host depends on the region of the project the owner creates: EU
(`*.ingest.de.sentry.io`), US (`*.ingest.us.sentry.io`) or the legacy global host
(`*.ingest.sentry.io`). The code does not guess. **The host is read from the DSN at build time**
(`connectSrcFromDsn()` in `scripts/sentry-build.mjs`) and the **exact host of that DSN** (for
example `https://o123.ingest.us.sentry.io`, narrower than any wildcard) is appended to the
production `connect-src` by a build-only Vite plugin. Consequences:

- `index.html` as committed is unchanged and has no Sentry host, so a build without a DSN allows
  nothing extra, which is the tightest possible default.
- Only an `https:` DSN is honoured; anything malformed adds nothing (and then Sentry's own requests
  would be blocked, visible as a console CSP error, never as a widened policy).
- `connect-src` is never widened to `https:` or to a wildcard. `e2e/csp.e2e.js` asserts that the
  policy contains no `https:`/`*` source and at most this one extra host.

### Runtime and privacy (`src/core/errorReporting.js`)

- No DSN: `initErrorReporting()` returns without calling `Sentry.init`.
- **`dataCollection` with every optional collector off** (user info, cookies, headers, bodies, query strings, GraphQL, AI, DB, queue arguments, stack-frame variables). Sentry 11 removed `sendDefaultPii` from the SDK (checked in the installed types and code) and its `dataCollection` defaults are *on*, so leaving it out would have sent more, not less; **no replay**, **no tracing** (`tracesSampleRate: 0` and the tracing,
  replay and feedback integrations removed), no console, DOM or history breadcrumbs, Vue
  `attachProps: false` (component props can hold document content), no user, project name or
  document content in tags or context.
- **One scrubbing function** (`scrubEvent`, with `scrubBreadcrumb`) is the single place that
  decides. It removes `request.data`, cookies, `extra`, and the `x-api-key`, `authorization` and
  cookie headers; it drops any event or breadcrumb whose text matches an API-key pattern
  (Anthropic `sk-ant-…`, GitHub `ghp_…`/`github_pat_…`, GitLab `glpat-…`), including a key **split across two
  fields** (it also tests all string values joined); it strips the fragment from `request.url` and
  the referrer, and drops any other event or breadcrumb that still contains a URL fragment.
  - Refinement of the original wording: an event whose only fragment is its own `request.url` (the
    SDK adds `location.href` automatically) is **kept with the fragment removed**, not dropped.
    Dropping it would discard every error raised while the Help overlay (`#/help/<page>`) is open.
- What is still sent: the error message and stack, the browser and OS, the release, and the page
  URL without its fragment. Messages written for the user that quote a body, part, variable or
  file name are `UserFacingError`s (`src/core/userError.js`): an unhandled one reports its fixed `code`
  (for example `document.deleteBodies/already-deleted`), never its message. As a backstop for a site that
  still throws a plain `Error`, `scrubEvent` replaces every double-quoted span in an exception message
  with `"…"`. The residual risk is a plain `Error` that quotes a name without double quotes, or an error
  that crossed the kernel worker boundary as plain data; `errorReporting.spec.js` greps `src/` so a new
  plain `Error` interpolating a name fails the suite. (`TODO/core-082`.)
- **Breadcrumb URLs are reduced, not listed** (`TODO/core-122`). The earlier rule dropped breadcrumbs that
  named a gist, and was never extended when GitLab snippets (`io-044`, `io-045`) or the hosted repository
  were added, so `https://gitlab.com/api/v4/snippets/<id>/files/HEAD/<name>.warpcad/raw` and
  `https://api.github.com/repos/<owner>/<repo>/contents/<path>` passed unchanged. Now every URL in a kept
  breadcrumb (any string field, relative or absolute) becomes its origin plus the fixed label `/…`: no path,
  query, credentials or fragment, whichever host it names. A backend added later is safe by default. The gist
  and fragment drop rules stay as a second layer. `PRIVATE-TOKEN` joins the removed headers.
  `src/core/errorReportingStorage.spec.js` drives each storage client's real requests through the scrubber
  and fails when a file in `src/storage/` reaches the network, or names a host, that the spec does not list.
- **Paths and project file names in exception text.** After the double-quoted spans, an absolute POSIX
  path (two or more segments, or `~/…`), a Windows drive path, a UNC path and any `*.warpcad` / `*.ndjson`
  name become `<path>` and `<file>`. Residual risk: a file name with spaces and no quotes keeps the words
  before its last one, and a one-segment path such as `/secret` is not a path to the pattern.
- **Not confirmed:** whether a native file error (`src/native/files.js`, `call()`) reaches Sentry
  uncaught. The text scrubbing above covers its path if it does. A spec that rejects each `plugin:fs|*`
  call at its call site would settle it; it was not written here (it needs a mock of the Tauri bridge per call
  site, not a cheap change).

### The native app (`TODO/build-035`, owner decision 2026-11-07, confirmed 2026-11-13: on)

The release build of the iPhone and iPad app reports the way the hosted app does: the same
`errorReporting.js`, the same scrubbing, the same DSN rule. What the shell adds:

- **The CSP host.** The native bundle has no CSP meta tag (`TODO/build-032`), so the shell's policy in
  `src-tauri/tauri.conf.json` decides, and that file names no Sentry host. `scripts/release-config.mjs`
  (in `warpcad-native`) reads `VITE_SENTRY_DSN`, takes its host with this repository's own
  `connectHostFromDsn`, and prints a `--config` patch with the complete policy plus that one host.
  `ios-release.sh` passes it to `cargo tauri ios build`. Same rule as the web build: one exact host, never
  a wildcard, a malformed DSN is an error (here it stops the release, not just the report).
- **A release cannot build without a DSN.** `ios-release.sh` refuses validate and upload with none, so the
  privacy manifest cannot declare crash data the build never sends, nor the reverse. `--install` (the
  owner's own device) never looks the DSN up and never reports. The DSN comes from the environment or the
  macOS Keychain (`warpcad-sentry-dsn`), like the team ID.
- **The manifest.** `PrivacyInfo.xcprivacy` declares `NSPrivacyCollectedDataTypeCrashData`: not linked, not
  tracking, purpose app functionality. A Rust test (`the_privacy_manifest_declares_the_crash_data_the_release_build_reports`)
  holds it, and the committed CSP, to this.
- **What is not covered.** `@sentry/vue` sees errors in the web view. It does not see a Rust panic or iOS
  killing the web content process (`TODO/build-033` reloads it and says nothing).
- **Not verified here.** No real DSN was read and no event was sent when this was built. The check
  "throw an error in the Mac shell and see one event arrive, with no project text in it" is in `TODO/VERIFY.md`.

### Bundle cost

Measured with `npm run build` (Vite 8), main chunk `dist/assets/index-*.js`, with no DSN and no
token (the SDK is bundled either way, because `main.js` imports it statically so errors during
mount are caught):

| | minified | gzip |
|---|---|---|
| Before (`@sentry/vue` absent) | 1,706.27 kB | 509.01 kB |
| After | 1,823.98 kB | 548.92 kB |
| Delta | +117.71 kB | **+39.91 kB (+7.8%)** |

A dynamic `import('@sentry/vue')` behind the DSN check would take the cost off builds without a
DSN, at the price of missing errors thrown before the chunk loads. Not done; revisit if the
bundle budget matters more than first-seconds coverage.

### Build behaviour verified (production build, fake token, unreachable `SENTRY_URL`)

- Hidden maps are generated (`map:` sizes in the build log), the bundle and service worker carry
  **no** `sourceMappingURL`, and `dist/` holds **zero** `.map` files afterwards (including
  `sw.js.map`, which needed `workbox.sourcemap: false`: Workbox runs after the Sentry plugin).
- The token string does not appear in any `dist/` file.
- A failed upload (no network) logs `[sentry-vite-plugin] Error …` but does **not** fail the
  build, and the maps are still deleted. A Sentry outage therefore cannot block a deploy; the cost
  is unreadable stacks for that release. Watch for the log line.
- With no token: no maps, no plugin, bundle byte-identical to a build without Sentry's build code.

### Not verified here

A real event reaching a real Sentry project with a readable stack needs the owner's DSN and token,
which the implementing session did not have. Everything else (no-DSN inertness, init options,
scrubbing, hidden maps and deletion, the CSP host) is proved with mocks at the SDK boundary and
with production builds. The operator checklist is in `TODO/VERIFY.md`.

## Loading (`TODO/perf-003`)

The SDK is not in the boot chunk. `initErrorReporting` fetches `@sentry/vue` after boot, and only
when `VITE_SENTRY_DSN` is set; without a DSN nothing is fetched and nothing is installed. Until the
SDK lands, errors from `window` `error`, `unhandledrejection` and Vue's `app.config.errorHandler`
(which still calls any previous handler) are kept in a bounded buffer of 20, then captured once
through the same `beforeSend` scrubber after `Sentry.init`. `errorReportingReady()` resolves to
whether initialisation succeeded.

### Change 2026-11-19 (`perf-006`): the fetch waits for the first drawn frame

`perf-003` moved the SDK out of the boot chunk, but `initErrorReporting` still started the
`import('@sentry/vue')` during boot, before mount. With a DSN set (the deploy) the 144 kB gzip chunk
was then on the cold path. Without a DSN the chunk is emitted and never fetched, which is why
`perf-003`'s local numbers missed it.

Now `src/main.js` passes `schedule: afterFirstFrame` (`src/firstFrame.js`). The early listeners and
the Vue error handler still go in before mount, so the buffer is unchanged; only the fetch waits,
until `[data-testid="viewport"]` reports `data-frames-rendered` of 1 or more and the main thread is
idle (`requestIdleCallback`, 2 s timeout), or 8 s after boot if no frame is ever drawn.

Trade-off, stated plainly:

- **Lost**: an error is no longer reported by Sentry's own handlers during the boot window, and
  anything past the buffer's 20 entries (newest kept) is dropped. Nothing else is lost: the buffered
  errors are captured after `Sentry.init`, through the same scrubber, with their original stacks.
- **Lost, new**: breadcrumbs (`fetch`, `xhr`, console-free by design) from before the SDK starts are
  not recorded, and a page that is closed before the first frame plus idle never reports its
  buffered errors (the SDK never loaded).
- **Gained**: with a DSN the cold load no longer fetches the 144 kB chunk before the app is usable.
  Measured on a dummy-DSN build (`bench/results/2026-11-19-perf-006.md`).

## Load-time metrics (`TODO/perf-007`)

The same SDK and the same file also send load timings as metrics: `load-statistics.md`. Tracing stays
off. Metrics have their own scrubber, `scrubMetric`, which allows only the listed names and attributes.
A metric carries the SDK's trace id, so timings and a crash report from one page load may share it.

## Operator steps

1. Create a Sentry project (platform: Vue / browser) and copy its DSN.
2. Create an auth token (`project:releases`, `org:read`) named for this repository's Pages workflow.
3. GitHub → Settings → Secrets and variables → Actions: variables `SENTRY_DSN`, `SENTRY_ORG`,
   `SENTRY_PROJECT`; secret `SENTRY_AUTH_TOKEN`.
4. Run the Pages workflow with `workflow_dispatch`; the log should show the plugin uploading, and
   the Sentry release list should show the commit SHA.
5. Smoke test with a production build and the real DSN and token: throw from the browser console
   and check the event arrives with a readable stack. Do not add a test button to the app.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

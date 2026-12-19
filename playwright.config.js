// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig, devices } from '@playwright/test'
import { slotProblem } from './scripts/agents/guard.mjs'
import { findWorkspace } from './scripts/agents/workspace.mjs'

// In an agent lane a bare `playwright test` would run beside the other lanes' heavy work, so refuse it.
const SLOT_PROBLEM = slotProblem({ workspace: findWorkspace(), env: process.env, argv: process.argv })
if (SLOT_PROBLEM) throw new Error(SLOT_PROBLEM)

/**
 * The default run is against the **production build** served by `vite preview` (`TODO/build-015`),
 * not the dev server: it is faster per spec (no on-demand module transforms) and it tests the code
 * that ships. The dev server relaxes the Content-Security-Policy for its HMR websocket
 * (`vite.config.js`), so only the built `index.html` carries the exact production policy, and only
 * the build registers the production service worker.
 *
 * `E2E_DEV=1` is the explicit opt-out, for debugging and for the specs that are dev-only (live MCP
 * access, scripted AI mode): `E2E_DEV=1 npx playwright test e2e/ai-scripted.e2e.js`.
 *
 * Specs that read the app's stores call `window.__e2eImport('/src/…')` (`src/e2eHooks.js`), which only an
 * e2e build (`VITE_E2E_HOOKS=1`, set in the `webServer` command below) contains; a bundle has no `/src` URLs.
 *
 * Specs read `process.env.E2E_PREVIEW === '1'` to tell the two apart, so the config sets it here,
 * before any worker loads this file (workers inherit the environment).
 */
if (process.env.E2E_DEV === '1') delete process.env.E2E_PREVIEW
else process.env.E2E_PREVIEW = '1'

/**
 * Two orthogonal axes, per CLAUDE.md: **viewport** (Responsive Layout's three
 * reference form factors) and **engine** (Browser Support's three rendering
 * engines). "All-Chromium coverage across all three viewports is not the same
 * claim as verified on every supported browser," so the matrix is the product of
 * both, not either one alone.
 *
 * `render-001` is the first spec to need this: it is WebGL, canvas, and touch
 * input from line one, which is exactly the surface that "defaults to all three
 * engines". A later spec with no WebGL/canvas/touch/persistence involvement may
 * legitimately pin itself to fewer projects with `test.skip`, but the default
 * lives here.
 */

const VIEWPORTS = [
  { name: 'phone', viewport: { width: 390, height: 844 }, touch: true },
  { name: 'tablet', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'laptop', viewport: { width: 1440, height: 900 }, touch: false },
]

const ENGINES = [
  { name: 'chromium', device: devices['Desktop Chrome'] },
  { name: 'firefox', device: devices['Desktop Firefox'] },
  { name: 'webkit', device: devices['Desktop Safari'] },
]

const browserProjects = ENGINES.flatMap((engine) =>
  VIEWPORTS.map((size) => ({
    name: `${engine.name}-${size.name}`,
    // Playwright's default testMatch only picks up `*.spec.js`/`*.test.js`;
    // this project's app-level specs are `*.e2e.js` (CLAUDE.md's Project
    // Structure), so they have to be matched explicitly or they silently never
    // run — which would be the worst possible failure mode for the one gate
    // that proves the app is reachable.
    testMatch: /.*\.e2e\.js/,
    // `*.story.e2e.js` drives the built Storybook, not the app, so the `storybook-*` projects own it.
    testIgnore: /.*\.story\.e2e\.js/,
    use: {
      ...engine.device,
      viewport: size.viewport,
      // Firefox's Playwright build does not implement touch emulation; the
      // phone/tablet projects there still prove layout and click behaviour,
      // and the touch-specific assertions skip themselves (see the spec).
      hasTouch: size.touch && engine.name !== 'firefox',
      // The production build registers a service worker that precaches the whole app and then shows
      // a "ready to work offline" strip at a moment no spec controls, which resizes the canvas under
      // a snapshot (found by `build-015`). So the default run blocks the worker on every engine, and
      // the specs that exercise it opt in with `test.use({ serviceWorkers: 'allow' })`
      // (`pwa-update`, `help`). WebKit's Playwright build also cannot route requests a worker issues,
      // so a stubbed API call would reach the real network.
      ...(process.env.E2E_PREVIEW === '1' ? { serviceWorkers: 'block' } : {}),
    },
  })),
)

/**
 * Smoke projects: the `@smoke`-tagged subset, on Chrome at laptop width (`chromium-laptop`) and on
 * Safari's engine at iPad width (`webkit-tablet`, the Responsive Layout tablet row, 820×1180, touch).
 * This is what GitHub Actions runs (`.github/workflows/ci.yml`); the full 9-way matrix stays a local
 * run (`npm run test:e2e:headless`), because on free hosted runners it is hours of minutes. Smoke
 * tests carry `{ tag: '@smoke' }`; add one only when a scenario is a regression gate for the whole
 * app, not for a single feature.
 */
const SMOKE_BROWSERS = ['chromium-laptop', 'webkit-tablet']
const smokeProjects = browserProjects
  .filter((project) => SMOKE_BROWSERS.includes(project.name))
  .map((project) => ({ ...project, name: `smoke-${project.name}`, grep: /@smoke/ }))

/**
 * Storybook projects (`TODO/testing-038`): `e2e/*.story.e2e.js` proves a base component in isolation,
 * one project per engine, at one fixed viewport (a story is a component, not a layout). They run
 * against the built Storybook that the `webServer` below serves on `STORYBOOK_ORIGIN`. The rotation
 * (`scripts/e2e-rotate.mjs`) adds the project of each engine in the pair; the full run has all three.
 */
const STORYBOOK_ORIGIN = 'http://127.0.0.1:6006'
const storybookProjects = ENGINES.map((engine) => ({
  name: `storybook-${engine.name}`,
  testMatch: /.*\.story\.e2e\.js/,
  use: { ...engine.device, viewport: { width: 800, height: 600 }, baseURL: STORYBOOK_ORIGIN, serviceWorkers: 'block' },
}))

/**
 * Every docs picture is recorded twice from the same spec (`TODO/docs-030`): the `docs-<size>` project
 * in `prefers-color-scheme: light` writes `x.png` / `x.gif`, the `docs-<size>-dark` twin writes
 * `x.dark.png` / `x.dark.gif`. `support.js` reads the project's `colorScheme` to name movies.
 */
const THEMES = [
  { scheme: 'light', suffix: '', file: '' },
  { scheme: 'dark', suffix: '-dark', file: '.dark' },
]

/**
 * Docs-media projects (`TODO/docs-005`). Chromium only, on purpose: these are pictures
 * for humans, not a cross-engine behaviour gate. Software GL keeps pixels independent of
 * the contributor's GPU; `deviceScaleFactor: 2` is the one fixed choice for crisp images.
 * Baselines are generated on one pinned platform (the maintainer's Mac) — see CONTRIBUTING.md.
 */
const docsProjects = VIEWPORTS.flatMap((size) => THEMES.map((theme) => ({
  name: `docs-${size.name}${theme.suffix}`,
  testMatch: /.*\.docs\.js/,
  // The paced movies (`@movie`) drive real drags at human speed under a screencast. Measured alone
  // with three workers (laptop, 2026-10-30): 8-22 s each, and the getting-started tour is over 30 s,
  // so under the full matrix the 30 s default is a budget the movies do not have. 120 s is the
  // ceiling for a slow frame under load; a real hang still fails, just later. See TODO/testing-013.
  timeout: 120_000,
  // Drops the default `-{projectName}-{platform}` suffix so the file name is exactly what
  // the markdown links to: `docs/screenshots/<name>.png`.
  snapshotPathTemplate: `{testDir}/../docs/screenshots/{arg}${theme.file}{ext}`,
  use: {
    ...devices['Desktop Chrome'],
    viewport: size.viewport,
    hasTouch: size.touch,
    deviceScaleFactor: 2,
    colorScheme: theme.scheme,
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
    // The picture must not depend on when the service worker finishes precaching (see above).
    ...(process.env.E2E_PREVIEW === '1' ? { serviceWorkers: 'block' } : {}),
  },
})))

const PREVIEW = process.env.E2E_PREVIEW === '1'

/**
 * Build and serve Storybook only when the run can reach a story spec: a `storybook-*` project is
 * named, or no project is (the full matrix). A `--project=docs-*` or one-engine run skips the ~8 s build.
 */
const NAMES_PROJECT = process.argv.some((arg) => arg === '-p' || arg.startsWith('--project'))
const WANTS_STORYBOOK = process.env.WARPCAD_STORYBOOK === '1' || process.argv.some((arg) => arg.includes('storybook-')) || !NAMES_PROJECT

/**
 * Whether this run names a `docs-*` project. Only the launching process sees the `--project`
 * flags; each worker re-loads this config with different argv and would otherwise drop the
 * project it was handed ("Project docs-laptop not found in the worker process"), failing every
 * test. The answer is passed down in the environment, which workers inherit.
 */
const WANTS_DOCS = process.env.WARPCAD_DOCS_PROJECTS === '1' || process.argv.some((arg) => arg.includes('docs-'))
if (WANTS_DOCS) process.env.WARPCAD_DOCS_PROJECTS = '1'

const LIVE_OUT = 'dist-live-bridge'
// The plain e2e build gets its own folder too, so `dist/` only ever holds a build made to ship.
const E2E_OUT = 'dist-e2e'
const LIVE_ORIGIN = 'http://127.0.0.1:5185'
const ORIGIN = PREVIEW ? 'http://localhost:5184' : 'http://localhost:5183'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // The dev-only docs (`E2E_DEV=1 npm run docs:*`) share one dev server, and the live-bridge
  // stills hold a lease: two tabs holding one at once make the bridge refuse as ambiguous. Light
  // and dark run as separate projects, so `serial` (within one worker) is not enough: one worker.
  // `WARPCAD_E2E_WORKERS` is set by `scripts/e2e-rotate.mjs` when the machine is busy (TODO/testing-068),
  // so the count is lowered here and nowhere else; the test timeout is deliberately not raised.
  workers: process.env.E2E_DEV === '1' && WANTS_DOCS ? 1 : Number.parseInt(process.env.WARPCAD_E2E_WORKERS ?? '', 10) || undefined,
  // Agent-oriented reporter: terse console summary, failure detail in one markdown file
  // (test-report-for-coding-agents/, gitignored). Lean options keep token use low.
  // A CLI --reporter flag REPLACES this whole list, silently dropping the progress reporter
  // below. To change the console view, keep it:
  //   --reporter=list,./scripts/test-progress/playwright.mjs
  reporter: [
    [
      '@zenai/playwright-coding-agent-reporter',
      {
        outputDir: 'test-report-for-coding-agents',
        silent: false,
        singleReportFile: true,
        verboseErrors: true,
        maxInlineErrors: 5,
        maxErrorLength: 1500,
        capturePageState: false,
        includeScreenshots: false,
        includeConsoleErrors: false,
        includeNetworkErrors: false,
        includeVideo: false,
        showCodeSnippet: true,
      },
    ],
    // Writes .test-progress/playwright.json for the progress/ETA mod.
    ['./scripts/test-progress/playwright.mjs'],
    // Standard Playwright HTML report (playwright-report/, gitignored). `open: 'never'` keeps
    // it from launching a server and blocking an unattended run on failure.
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  webServer: [{
    // `WARPCAD_LIVE_ACCESS=explicit` (`TODO/ai-059`): the shared dev host keeps live access off until
    // a spec turns it on, so specs in parallel projects never take each other's calls. The automatic
    // access a person gets from `npm run dev` is proved on a server of its own, `ai-live-bridge-preview.e2e.js`.
    command: PREVIEW ? `VITE_E2E_HOOKS=1 npx vite build --outDir ${E2E_OUT} && npx vite preview --outDir ${E2E_OUT} --port 5184 --strictPort --bypass-lock` : 'WARPCAD_LIVE_ACCESS=explicit VITE_E2E_HOOKS=1 npm run dev',
    url: ORIGIN,
    // A preview server serves whatever `dist/` it was started on, so reusing one risks a stale
    // build; the command above rebuilds, so only reuse it when asked (`E2E_REUSE=1`).
    reuseExistingServer: !process.env.CI && (!PREVIEW || process.env.E2E_REUSE === '1'),
    timeout: PREVIEW ? 180_000 : 60_000,
  },
  // The preview live bridge (`e2e/ai-live-bridge-preview.e2e.js`) needs a build made with
  // `VITE_LIVE_BRIDGE=1`, which makes the header treat the bridge as available (the phone's grouped
  // AI menu). It therefore gets its own build folder and port; every other spec keeps the plain
  // build above, where the bridge is `unavailable`, exactly like the hosted app.
  ...(WANTS_STORYBOOK
    ? [{
        command: 'npx storybook build -o storybook-static --quiet && node scripts/serve-static.mjs storybook-static 6006',
        url: `${STORYBOOK_ORIGIN}/iframe.html`,
        reuseExistingServer: !process.env.CI && process.env.E2E_REUSE === '1',
        timeout: 120_000,
      }]
    : []),
  ...(PREVIEW
    ? [{
        // `--bypass-lock`: Vite's command lock refuses a second `vite preview` of the same project,
        // and the app preview above is one, so both can't run in one Playwright run without it.
        // Explicit access here too (`TODO/ai-059`), for the same reason as the dev host above.
        command: `VITE_E2E_HOOKS=1 VITE_LIVE_BRIDGE=1 npx vite build --outDir ${LIVE_OUT} && WARPCAD_LIVE_ACCESS=explicit npx vite preview --outDir ${LIVE_OUT} --host 127.0.0.1 --port 5185 --strictPort --bypass-lock`,
        url: LIVE_ORIGIN,
        reuseExistingServer: !process.env.CI && process.env.E2E_REUSE === '1',
        timeout: 180_000,
      }]
    : []),
  ],
  use: {
    baseURL: ORIGIN,
  },
  projects: [
        // Repo guards that assert on files rather than on a page — one run is
        // enough, so they stay out of the 9-way browser matrix.
        { name: 'guards', testMatch: /(naming|docs-media)\.spec\.js/ },
        ...browserProjects,
        ...smokeProjects,
        ...storybookProjects,
        ...docsProjects,
      ],
})

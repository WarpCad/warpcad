---
title: One command runs WarpCad for a local agent, and the app offers the connection itself
category: ai
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-06
depends: []
status: done
---

> **What shipped (2026-12-06).** `npm start` (`scripts/start.mjs`), the shared `claudeMcpAddLine`, the
> **Connect an agent** card in the Assistant (state in `src/stores/connectCard.js`), a **Copy setup
> command** row in the Live MCP access sheet, and the docs. Differences from the plan: the card has its
> own lease control and the sheet keeps its own (the native sheet's copy rows are unchanged, so the card is
> not yet the single shared component); the card sits at the top of the Assistant's chat (a user with no key
> reaches the same steps through **Live MCP access…**), and nothing auto-opens on load; `docs/screenshots/ai-connect-found.png`
> and the real-browser clone-to-first-cube drive are left open (see `TODO/OWNER.md` Q193 and M-ai058).
> `mcp-add` and the preview port are unchanged (`--dev` already names 5183, the address `npm start` serves).

## Goal

Owner, 2026-12-06: "running locally with the dev mcp server is too complex. You have to build with
flags, etc. It should be *easy* to download and start and get an agent connected. The process should
be the same as when you run a native mac warpcad. Open warpcad (in any browser, not just chrome), it
should discover that the mcp server is available via the dev server (like it would discover the mcp
server is available in the native mac app) and let you start things. If it needs a special prompt,
that should be offered to be copied to the clipboard so you can start the agent properly."

Today a fresh clone needs four commands, two of them mode-specific, before an agent can connect
(`docs/mcp.md`, "Live mode"):

```sh
npm install
npm run mcp:install                 # the MCP SDK lives in mcp/package.json, a second install
npm run mcp:add -- --dev            # or --preview: a different port (5183 vs 4173), a different registration
npm run dev                         # or: VITE_LIVE_BRIDGE=1 npm run build && npm run preview
```

After that, the app finds the bridge but doesn't tell you. You have to know to open **Assistant →
Live MCP access…**, and only there do you find the lease, the endpoint and the starter prompt. The
native app's sheet also offers **Copy Claude Code command** (the `claude mcp add` line,
`src/native/mcp.js:166`); the dev and preview sheets don't, so registration means going back to the
terminal for `mcp:add`. A user who registered for `--dev` and then started the preview server gets
a connection refusal and no explanation.

**Done when** a fresh clone takes two commands, `npm install` then `npm start`, and from there
everything happens in the app, in Chromium, Firefox and WebKit alike:

1. `npm start` installs `mcp/`'s dependencies if they are missing or stale, builds with the live
   bridge, serves on one fixed port, and prints the URL. It needs no flags and no environment
   variables, and doesn't touch the MCP client's configuration.
2. The open tab discovers the local host without being asked, the same way the native app does,
   and shows a **Connect an agent** card in the Assistant panel. The card walks through three steps:
   **Enable access** (the existing lease choice), **Copy setup command** (the `claude mcp add` line
   for this server's address, which Claude Code needs once), and **Copy starter prompt** (the
   existing `StarterCopy` buttons). Then it shows **Waiting for an agent…** until the first call
   arrives, and then the existing **MCP agent · connected** chip.
3. The native app shows the same card from the same component, so the flow is the same on a Mac app
   and on a local browser copy.
4. A default `npm run build` still carries no bridge, so the GitHub Pages deploy is unchanged and
   the hosted app still gets the **Browser agents** block.

## Interaction model

- **Precondition** — WarpCad is served on this computer by `npm start` or `npm run dev`, or runs as
  the native app. A hosted copy (`app.warpcad.com`) shows no card: its live state is `unavailable`,
  and **Live MCP access…** keeps its Browser agents explanation (`TODO/ai-024`).
- **Trigger** — no click. On load, when `useLiveBridge` resolves to a host (dev HMR socket, preview
  transport, or native), the Assistant panel shows the **Connect an agent** card at the top. It
  stays reachable afterwards from **Assistant → Live MCP access…** and from the header entry
  (`e2e/live-mcp-header-entry.e2e.js`). **Not now** hides it for the session; it comes back on the
  next load until an agent has connected once on this origin (remembered in `localStorage`, UI
  state only, never in the document).
- **Feedback** — each step ticks when done. **Enable access** shows the lease countdown. **Copy
  setup command** and **Copy starter prompt** show the existing "Copied" confirmation. The footer
  moves from **Waiting for an agent…** to **MCP agent · connected**, and the card folds into the
  chip, as `mcp-connected-assistant.e2e.js` already expects.
- **Placement** — n/a (no geometry).
- **Selection response** — n/a.
- **Selection count** — n/a.
- **Small-screen behavior** — at 390 px the card sits at the top of the Assistant bottom sheet, the
  three steps stack, and every button stays at tap size. The sheet opens to its half height once,
  on discovery, so the card is seen without covering the whole viewport.

## Documentation

- **Page** — `docs/mcp.md`, "Live mode": replace the four-command "Try it" with `npm install` +
  `npm start`. The `--dev` / `--preview` / `VITE_LIVE_BRIDGE` material moves to a short "Other ways
  to run it" subsection for contributors. Also `README.md`'s quick start and the `run-warpcad` skill
  (`.claude/skills/run-warpcad/SKILL.md`), which today tells agents to build with the flag.
- **Example** — "In your WarpCad folder run `npm install`, then `npm start`. Open the address it
  prints (`http://localhost:5183`) in any browser. The Assistant shows **Connect an agent**. Choose
  **15 minutes** and **Enable access**. Tap **Copy setup command**, paste it into a terminal and
  press Return (once per computer). Start Claude Code, tap **Copy starter prompt** and paste it as
  your first message. The card says **MCP agent · connected**. Ask *add a 40 mm cube*."
- **Media** — a new shot `docs/screenshots/ai-connect-found.png` (the card at phone, tablet and
  laptop, light and dark) from `e2e/docs/ai-live-bridge.docs.js`, embedded in `docs/mcp.md`; refresh
  `ai-connect-starter.png`, whose sheet layout changes.

## Affected files

- `package.json` — `"start": "node scripts/start.mjs"`
- `scripts/start.mjs` (new), `scripts/start.spec.js` (new)
- `mcp/livePreview.js` — serve the flagged build on the start port; `scripts/mcp-add.mjs` (names one
  URL for both hosts, see fix 2)
- `vite.config.js:178-205` — port comments; the dev port stays 5183
- `src/composables/useLiveBridge.js` — expose "host found" and "first call seen" to the UI
- `src/components/ai/ConnectAgentCard.vue` (new), shared by the browser and native sheets
- `src/components/ai/ConnectClaudeCode.vue`, `src/components/ai/NativeMcpAccess.vue` — use the card's
  setup-command row instead of their own copies
- `src/native/mcp.js:166` — move the `claude mcp add` line builder to a framework-free spot both
  paths share (`src/ai/bridge/protocol.js` beside `liveEndpointUrl`, or `src/ai/mcpPrompts.js`)
- `src/ai/mcpInstructions.js` — see fix 5
- `docs/mcp.md`, `README.md`, `.claude/skills/run-warpcad/SKILL.md`

## Proposed fix

1. **`npm start`** (`scripts/start.mjs`):
   - If `mcp/node_modules` is missing, or `mcp/package-lock.json` is newer than it, run
     `npm --prefix mcp ci`. Don't do this in a root `postinstall`: the Pages build and CI don't need
     the MCP SDK.
   - Run `vite build` with `VITE_LIVE_BRIDGE=1`, which leaves `mcp/livePreview.js`'s marker in `dist/`.
   - Run `vite preview --port 5183 --strictPort --host 127.0.0.1`, then print the app URL and the
     `claude mcp add` line.
   - On a busy port, say which command is probably holding it (`npm run dev` uses the same port),
     rather than Vite's bare error.
   - `npm run preview` and Playwright's preview server keep 4173 and don't change.
2. **One port, one registration.** `npm start` and `npm run dev` both answer `/mcp` on 5183, and
   only one of them can hold it at a time, so a single `claude mcp add --transport http warpcad
   http://127.0.0.1:5183/mcp` works for both and never goes stale when the user switches.
   `mcp:add -- --dev` and `--preview` stay as scripted equivalents (`--preview` keeps 4173 for
   tests). The native app keeps its own 5184 and token, and its card shows its own line.
3. **Discovery card** (`ConnectAgentCard.vue`), mounted in the Assistant panel when the live state
   isn't `unavailable`. It uses the existing lease control, the existing `StarterCopy` buttons, and
   a new **Copy setup command** row. The card doesn't detect whether Claude Code is already
   registered, and doesn't need to: after the first connection it collapses, and the step stays
   one tap away under **Live MCP access…**. "Connected" comes from the first tool call the bridge
   receives (`useLiveBridge` already sets the chip from it).
4. **Any browser.** The tab's link is same-origin in every path (the HMR socket on dev, the preview
   transport on `npm start`), so nothing here depends on Chrome or WebMCP. Keep the WebKit and
   Chromium local-network notes from `ConnectClaudeCode.vue`, and show them only when they apply.
5. **The starter prompt is help, not a requirement.** Check what `/mcp__warpcad__start` adds over
   the server's `initialize` instructions (`src/ai/mcpInstructions.js`). Put anything an agent needs
   to work on the open project into `instructions`, so that a plain first message ("add a 40 mm
   cube") works. The copy button stays on the card for clients that ignore `instructions`.
6. Access is still off by default and still needs an explicit lease. Discovery shows the card; it
   never enables anything (`docs/decisions/ai-partner.md`, trust model).

**Open question, default taken (reversible):** "easy to download" is read as *clone, `npm install`,
`npm start`*. A published `npx warpcad` that downloads a prebuilt bridge build without a clone is
a separate, larger task (packaging, versioning, the `mcp/` SDK as a dependency). Not filed. If the
owner wants it, it becomes its own `build-` task after this one.

## Effort

M

## Testing

- **Unit** — `scripts/start.spec.js`: installs `mcp/` deps when missing or stale and skips the
  install when current; builds with `VITE_LIVE_BRIDGE=1`; starts preview on 5183 with
  `--strictPort`; turns a busy port into the named message (child processes mocked).
  `useLiveBridge.spec.js`: the "host found" and "first call seen" states for dev, preview, native and
  unavailable. `mcp-add.spec.js`: `--dev` registers 5183, the address `npm start` serves too. A shared setup-command
  builder test covers the native token header and the plain loopback line.
- **E2E** — new `e2e/ai-connect-agent-card.e2e.js` at `/`: the card appears on load under the
  preview bridge with no click; **Enable access**; both copy buttons put the expected text on the
  clipboard; a stand-in client (`mcp/claudeCodeStandIn.js`) makes one call; the card folds into
  **MCP agent · connected**; **Not now** hides it and it comes back after a reload. Extend
  `ai-live-bridge-preview.e2e.js` to run against the `npm start` port. The hosted (unflagged) build
  shows no card (`live-bridge-opt-out.e2e.js` pattern).
- **Responsive** — the card spec at phone, tablet and laptop, with a snapshot at each.
- **Engines** — Chromium, Firefox and WebKit. The owner asked for "any browser", and loopback rules
  differ by engine (WebKit's mixed-content block, Chromium's local-network prompt).
- **Drive** — from a clean `git clone` into a scratch folder: `npm install`, `npm start`, open the
  URL in Safari and Firefox, follow the card with a real Claude Code session, and time it from
  clone to the first cube.
- **Acceptance** — re-drive 25 (An MCP agent edits the project you have open) and 27 (An in-browser
  agent adds ten cubes, which must still work with the card present).
- **Closed findings re-run** — `ai-023` (access off by default), `ai-024` (the hosted copy's Browser
  agents block) and `ai-026` (the native sheet, now sharing the card).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

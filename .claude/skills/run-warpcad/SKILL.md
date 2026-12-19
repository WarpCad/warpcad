---
name: run-warpcad
description: Launch WarpCad locally so you can look at it, drive it in a browser, or let an MCP agent edit the open project. Use whenever asked to run, start, open, screenshot, or check the WarpCad app, or to confirm a change works in the real app. Builds a production bundle and serves it with the preview server; do not use the dev server unless debugging.
---

# Run WarpCad locally

Run the app the fast way: build once, then serve the build.

```bash
cd /Users/johncole/src/@WarpCad/warpcad
npm run build      # vite build -> dist/
npm run preview    # vite preview: serves dist/ on a local port (4173 by default)
```

Leave `npm run preview` running in the background (`run_in_background`), read the
`Local: http://localhost:<port>/` URL it prints, and open that URL in the browser.
Rebuild (`npm run build`) after source changes; the preview server serves whatever
is in `dist/` when it started, so stop it and restart it after a rebuild if it has
cached the old files.

## In a lane

When `node scripts/agents/lane.mjs status` says `You are in lane a<n>` (the folder is under
`~/src/@WarpCad/.agents/a<n>/`), several sessions run at once, so:

- **Use the current folder**, not `/Users/johncole/src/@WarpCad/warpcad`. That is the owner's main checkout: never
  build or serve from it.
- **Serve on the lane's own port**, which the lane's settings put in `WARPCAD_LANE_PORT` (4183 for `a1`, 4193,
  4203, 4213):

  ```bash
  npm run build                                                   # queues for the heavy-work slot
  npm run preview -- --port "$WARPCAD_LANE_PORT" --strictPort     # open http://localhost:$WARPCAD_LANE_PORT/
  ```

  Never 4173, the e2e ports or 5183: another lane or the owner may be using them. `--strictPort` makes a taken
  port an error instead of a quiet move to another one.
- `npm start`, `npm run dev` and the live MCP endpoint use fixed ports, so they are not for a lane.

## Why not `npm run dev`

`npm run dev` (`vite`, fixed port 5183) runs every module through the dev server on
each request, so first load and every change are much slower than a build served from
disk. Use it only when you are debugging something that needs the dev server: HMR
behaviour or a stack trace with unminified source. For everything else, build and preview.

## Live MCP editing (an agent changes the open project)

The live MCP endpoint lets an MCP client edit the project open in the browser tab. It runs on
both servers, but a build has to be made for it on purpose:

- **`npm start` (preferred, `TODO/ai-058`):** one command builds with the flag and serves on port 5183 (the same port and registration as `npm run dev`). Needs no flags.
- **Preview (what Playwright uses):** build with the flag, then preview. The flag leaves a marker in `dist/`,
  and the preview server mounts the endpoint only when it finds that marker.

  ```bash
  npm run mcp:add -- --preview          # once: registers http://127.0.0.1:4173/mcp with the MCP client
  VITE_LIVE_BRIDGE=1 npm run build
  npm run preview
  ```

- **Dev:** `npm run mcp:add -- --dev`, then `npm run dev` (endpoint at `http://127.0.0.1:5183/mcp`).
  Use this only when the task also needs the dev server.

A default build (`npm run build` with no flag) carries no endpoint, and `npm run preview` after it
serves none. So for a live-editing task, always rebuild with `VITE_LIVE_BRIDGE=1`.

Access is on as soon as a WarpCad tab is open (`TODO/ai-059`): nothing needs doing in the window,
and any number of MCP sessions may be connected. Calls are refused with "no WarpCad tab is
connected" until a tab is open (open it), and with "live MCP access is off" only if the user turned
it off in the tab (leave it off; ask). After restarting the server the tab reconnects on its own.
`WARPCAD_LIVE_ACCESS=explicit` restores off-until-enabled.

`WARPCAD_LIVE_BRIDGE=0` turns the endpoint off on either server.

## Notes

- `npm run build` also runs the PWA and help build steps; a failing build means the app
  cannot be previewed, so fix the build error first rather than falling back to dev.
- Playwright (`npm run test:e2e:headless`) starts its own server. Do not start a second
  preview on the same port while an e2e run is in progress.
- Stop a background preview server when finished (`TaskStop`), so the port is free for
  the next run.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

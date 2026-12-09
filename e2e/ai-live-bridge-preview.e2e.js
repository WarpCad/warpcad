// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { preview } from 'vite'

import { connectMcpClient } from '../mcp/claudeCodeStandIn.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * The live MCP bridge on the **preview** host, the one `npm start` serves (`docs/decisions/ai-partner.md`,
 * Decision 11, amended 2026-11-06 and 2026-12-07), against the production build made with
 * `VITE_LIVE_BRIDGE=1` (`dist-live-bridge`, built by the 5185 web server in `playwright.config.js`).
 * The tab reaches the host over Server-Sent Events and `POST`, not Vite's HMR socket.
 *
 * `TODO/ai-059`: nothing is done in the WarpCad window. Access is on as soon as the tab connects,
 * two MCP clients at once (two Claude Code sessions) do not block each other, and restarting the
 * server does not need the tab reloaded. The shared 5185 server runs with explicit access so the
 * other specs that use it stay independent; this spec starts its own server from the repo's real
 * `vite.config.js`, without that setting, so it gets what a person running `npm start` gets.
 *
 * `TODO/FIND-ai-062`: the flow runs twice, once with the stand-in speaking MCP 2025-11-25 (a session
 * per client, ended by DELETE) and once speaking 2026-07-28 (no session: the host counts the client
 * by its address and name). Each run has its own port, because the file's tests run in parallel.
 *
 * Engines: Chromium only here. The route is plain same-origin HTTP, so WebKit and Firefox are not
 * expected to differ, but nothing in this repo has shown that yet; that is still open.
 */

const REQUEST = 'add a 40 mm cube and a 20 mm sphere on top'
/** @type {ReadonlyArray<{ protocol: import('../mcp/claudeCodeStandIn.js').StandInProtocol, port: number }>} */
const RUNS = [
  { protocol: '2025-11-25', port: 5186 },
  { protocol: '2026-07-28', port: 5187 },
]

/**
 * A preview server like `npm start`'s: the flagged build, the real config, automatic access.
 *
 * @param {number} port
 */
async function startPreview(port) {
  delete process.env.WARPCAD_LIVE_ACCESS
  return preview({
    configFile: 'vite.config.js',
    logLevel: 'silent',
    build: { outDir: 'dist-live-bridge' },
    preview: { host: '127.0.0.1', port, strictPort: true },
  })
}

/** @param {import('vite').PreviewServer} server */
const stop = (server) => server.close()

for (const { protocol, port } of RUNS) {
  test(`MCP ${protocol} clients drive the open tab with nothing done in it, and it rides out a server restart (TODO/ai-059, TODO/FIND-ai-062)`, async ({ page }, testInfo) => {
    test.skip(process.env.E2E_PREVIEW !== '1', 'the preview bridge exists only in the flagged preview build: E2E_PREVIEW=1 npx playwright test e2e/ai-live-bridge-preview.e2e.js')
    test.skip(testInfo.project.name !== 'chromium-laptop', 'The preview bridge is verified once at the laptop target and in Chromium; layout is covered elsewhere.')
    test.setTimeout(120_000)
    const origin = `http://127.0.0.1:${port}`
    /** @param {string} url */
    const connect = async (url) => {
      const client = await connectMcpClient(url, { protocol })
      // A run that fell back to the other revision would prove nothing new.
      expect(client.protocol).toBe(protocol)
      return client
    }

    let server = await startPreview(port)
    /** @type {Awaited<ReturnType<typeof connectMcpClient>>[]} */
    const clients = []
    try {
      await page.goto(`${origin}/`)
      await expect(page.getByTestId('viewport')).toBeVisible()
      // Two clients at once, as two Claude Code sessions on one computer are: neither blocks the other.
      const client = await connect(`${origin}/mcp`)
      const other = await connect(`${origin}/mcp`)
      clients.push(client, other)

      const cube = await client.call('create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [40, 40, 40] }, request: REQUEST })
      expect(cube.isError, cube.text).toBe(false)
      const sphere = await other.call('create', { op: 'primitive.sphere', positionMm: [0, 0, 50], request: REQUEST })
      expect(sphere.isError, sphere.text).toBe(false)
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
      await clickAssistant(page)
      await expect(page.getByTestId('ai-bridge-chip')).toHaveText('MCP agent · connected')

      // Restart the server, as stopping and rerunning `npm start` does. The tab is not touched.
      for (const open of clients.splice(0)) await open.close()
      await stop(server)
      server = await startPreview(port)
      const again = await connect(`${origin}/mcp`)
      clients.push(again)
      await expect
        .poll(async () => (await again.call('describe_scene', {})).isError, { timeout: 30_000, message: 'the tab reconnects on its own' })
        .toBe(false)
      const third = await again.call('create', { op: 'primitive.cuboid', positionMm: [80, 0, 0], params: { size: [10, 10, 10] }, request: 'one more cube after the restart' })
      expect(third.isError, third.text).toBe(false)
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')

      // Turning access off in the tab still refuses.
      await page.getByTestId('ai-bridge-chip').click()
      await expect(page.getByTestId('ai-connect-sheet')).toBeVisible()
      await page.getByTestId('ai-connect-disable').click()
      await expect(page.getByTestId('ai-connect-status')).toContainText('off')
      const refused = await again.call('create', { op: 'primitive.cuboid', positionMm: [-80, 0, 0], request: REQUEST })
      expect(refused.isError).toBe(true)
      expect(refused.text).toMatch(/live MCP access is off/i)
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')
    } finally {
      for (const open of clients) await open.close().catch(() => {})
      await stop(server)
    }
  })
}

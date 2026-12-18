// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { openApp, settle, shot } from './support.js'

/**
 * Docs media for `docs/claude-code.md` (warpcad.github.io `TODO/docs-055`): the guide's worked
 * box-and-lid, built by **the real server** (`mcp/server.js` over stdio) with the calls the page
 * lists, then opened with **File ▾ → Open…**. Laptop only.
 */

const NAME = 'box.warpcad'
const REQUEST = 'make a 60 × 40 × 20 mm box with 2 mm walls and a lid'
const mcpRequire = createRequire(join(process.cwd(), 'mcp', 'package.json'))
const { Client } = mcpRequire('@modelcontextprotocol/client')
const { StdioClientTransport } = mcpRequire('@modelcontextprotocol/client/stdio')

/** @param {string} file */
async function buildBox(file) {
  const client = new Client({ name: 'docs-media', version: '0.0.0' })
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [join(process.cwd(), 'mcp', 'server.js'), file], stderr: 'ignore' })
  )
  /** @type {(name: string, args: object) => Promise<string>} */
  const call = async (name, args) => {
    const result = await client.callTool({ name, arguments: args })
    const text = result.content[0].text
    expect(result.isError ?? false, text).toBe(false)
    return text
  }
  const block = (z, size) => ({ create: { op: 'primitive.cuboid', positionMm: [0, 0, z], params: { size } } })
  try {
    await call('record_prompt', { prompt: REQUEST })
    const built = await call('apply_records', {
      request: REQUEST,
      rationale: 'Box with a lid',
      steps: [block(0, [60, 40, 20]), block(2, [56, 36, 16]), { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: '@2' }] } }],
    })
    const [id] = built.match(/bool-[\w-]+/) ?? []
    await call('operate', {
      op: 'modify.splitWithJoint',
      operands: [{ id }],
      params: { axis: 'z', offsetMm: 14, joint: 'tongue', clearanceMm: 0.2, names: ['Base', 'Lid'] },
      request: REQUEST,
    })
    await call('set_color', { id, part: 'Lid', opacity: 0.35, request: REQUEST })
    expect(await call('measure', { ids: [id] })).toContain('60')
    await call('check_printability', { ids: [id] })
    await call('record_response', { response: 'Built the box: 60 × 40 × 20 mm with 2 mm walls, split into Base and Lid.' })
  } finally {
    await client.close()
  }
}

test.describe('docs media: WarpCad with Claude Code', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('claude-code-box still', async ({ page }) => {
    const dir = mkdtempSync(join(tmpdir(), 'warpcad-claude-code-docs-'))
    try {
      const file = join(dir, NAME)
      await buildBox(file)
      await openApp(page)
      const chooser = page.waitForEvent('filechooser')
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-open').click()
      await (await chooser).setFiles(file)
      const viewport = page.getByTestId('viewport')
      await expect(viewport).toHaveAttribute('data-body-count', '1')
      await page.getByTestId('timeline-toggle').click()
      await expect(page.getByTestId('timeline-panel')).toBeVisible()
      await settle(page)
      await shot(page, 'claude-code-box.png')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

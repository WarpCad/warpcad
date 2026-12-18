// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { devOnlySpecs, skipsOnPreview, unlistedDevHints } from './e2e-dev.mjs'

/** @type {string[]} */
const dirs = []
/** @param {Record<string, string>} files @returns {string} */
function scratch(files) {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-dev-'))
  dirs.push(dir)
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body)
  return dir
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('skipsOnPreview', () => {
  it('reads a dev-only skip in every spelling the specs use', () => {
    expect(skipsOnPreview(`test.skip(process.env.E2E_PREVIEW === '1', 'x')`)).toBe(true)
    expect(skipsOnPreview(`    test.skip(process.env.E2E_PREVIEW == '1', 'x')`)).toBe(true)
    expect(skipsOnPreview(`test.skip(process.env['E2E_PREVIEW'] === '1', 'x')`)).toBe(true)
    expect(skipsOnPreview(`test.skip(PREVIEW, 'x')`)).toBe(true)
  })
  it('leaves a preview-only skip alone', () => {
    expect(skipsOnPreview(`test.skip(process.env.E2E_PREVIEW !== '1', 'x')`)).toBe(false)
    expect(skipsOnPreview(`test.skip(!PREVIEW, 'x')`)).toBe(false)
    expect(skipsOnPreview(`const PREVIEW = process.env.E2E_PREVIEW === '1'`)).toBe(false)
  })
})

describe('devOnlySpecs', () => {
  it('lists the specs with a dev-only skip, sorted, and not the story or plain ones', () => {
    const dir = scratch({
      'b.e2e.js': `test.skip(process.env.E2E_PREVIEW === '1', 'dev')`,
      'a.e2e.js': `test.skip(PREVIEW, 'dev')`,
      'c.e2e.js': `test('plain', () => {})`,
      'd.e2e.js': `test.skip(process.env.E2E_PREVIEW !== '1', 'preview only')`,
      'e.story.e2e.js': `test.skip(PREVIEW, 'story')`,
    })
    expect(devOnlySpecs(dir)).toEqual(['a.e2e.js', 'b.e2e.js'])
  })
})

describe('the standing dev-only list cannot miss a spec', () => {
  it('every e2e spec that skips on the preview build is on the list (a new one joins it on its own)', () => {
    expect(unlistedDevHints()).toEqual([])
  })
  it('a spec naming the dev run in a skip message but not recognised would be reported', () => {
    const dir = scratch({ 'odd.e2e.js': `test.skip(isBuilt(), 'dev only: E2E_DEV=1 npx playwright test e2e/odd.e2e.js')\nconst x = process.env.E2E_PREVIEW` })
    expect(unlistedDevHints(dir)).toEqual(['odd.e2e.js'])
  })
})

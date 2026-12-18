// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { piAndCube } from '../../core/__fixtures__/piScenes.js'
import { createDocument } from '../../core/document.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry, toStrictWire } from './index.js'
import { STRICT_UNSUPPORTED, keywordsOf } from './schema.js'

/**
 * `TODO/FIND-ai-056`: `set_color`, the Inspector's Color control for an agent.
 */

const tools = createToolRegistry()
const LOCAL = { origin: 'local' }

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input @param {string} [origin] */
function run(document, input, origin = 'ai') {
  return /** @type {any} */ (tools.run(makeContext({ document, origin }), 'set_color', input))
}

function oneCube() {
  const document = createDocument()
  document.append({ id: 'a-1', op: 'primitive.cuboid', name: 'A 1', params: { size: [10, 10, 10], center: [0, 0, 5] } }, LOCAL)
  return document
}

/** @param {import('../../core/document.js').WarpDocument} document */
const lastRecord = (document) => /** @type {any} */ (document.entries.at(-1))

describe('set_color', () => {
  it('is a write tool on the ai and mcp transports, with a strict-wire schema', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) expect(tools.toolsFor(transport).map((tool) => tool.name)).toContain('set_color')
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'set_color'))
    expect(tool.inputSchema.required).toEqual(['id'])
    const wire = /** @type {any} */ (toStrictWire(tool.inputSchema))
    for (const keyword of STRICT_UNSUPPORTED) expect(keywordsOf(wire).has(keyword), keyword).toBe(false)
  })

  for (const origin of ['ai', 'mcp']) {
    it(`writes colour and opacity as one record with origin ${origin}`, () => {
      const document = oneCube()
      const before = document.entries.length
      const result = run(document, { id: 'a-1', color: '#FF0000', opacity: 0.3 }, origin)
      expect(result.error).toBeUndefined()
      expect(document.entries.length).toBe(before + 1)
      expect(lastRecord(document).origin).toBe(origin)
      expect(lastRecord(document).record).toMatchObject({ op: 'style.recolor', colorOverride: 0xff0000, colorAlpha: 0.3 })
      expect(result.colored).toEqual({ id: 'a-1', color: '#ff0000', opacity: 0.3 })
      expect(document.bodies()[0].colorOverrides).toEqual([expect.objectContaining({ color: 0xff0000, colorAlpha: 0.3 })])
    })
  }

  it('keeps the colour on screen when only the opacity changes, and the opacity when only the colour does', () => {
    const document = oneCube()
    run(document, { id: 'a-1', color: '#00ff00' })
    run(document, { id: 'a-1', opacity: 0.5 })
    expect(document.bodies()[0].colorOverrides?.[0]).toMatchObject({ color: 0x00ff00, colorAlpha: 0.5 })
    run(document, { id: 'a-1', color: '#0000ff' })
    expect(document.bodies()[0].colorOverrides?.[0]).toMatchObject({ color: 0x0000ff, colorAlpha: 0.5 })
  })

  // `TODO/FIND-ai-073`: the theme decides the colour of a body with no colour of its own, so an
  // opacity alone must not write one (it wrote the dark theme's, whatever theme was showing).
  it('writes no colour for opacity alone on a body with no colour of its own', () => {
    const document = oneCube()
    const result = run(document, { id: 'a-1', opacity: 0.3 })
    expect(result.error).toBeUndefined()
    const record = lastRecord(document).record
    expect(record).toMatchObject({ op: 'style.recolor', colorAlpha: 0.3 })
    expect('colorOverride' in record).toBe(false)
    expect(document.bodies()[0].colorOverrides).toEqual([{ colorAlpha: 0.3 }])
    expect(result.colored).toEqual({ id: 'a-1', opacity: 0.3 })
  })

  it('writes no colour for opacity alone on a group whose parts keep recipe colours, whole or one part', () => {
    const document = piAndCube()
    run(document, { id: 'pi-1', opacity: 0.3 })
    const whole = lastRecord(document).record
    expect('colorOverride' in whole).toBe(false)
    expect(whole.keepPartColors).toBeUndefined()
    run(document, { id: 'pi-1', part: 'ethernet', opacity: 0.4 })
    expect('colorOverride' in lastRecord(document).record).toBe(false)
  })

  it('back to solid on a body with no colour of its own still writes no colour', () => {
    const document = oneCube()
    run(document, { id: 'a-1', opacity: 0.3 })
    run(document, { id: 'a-1', opacity: 1 })
    expect('colorOverride' in lastRecord(document).record).toBe(false)
    expect(document.bodies()[0].colorOverrides).toEqual([{ colorAlpha: 1 }])
  })

  it('tells the model the theme colours a body with no colour of its own', () => {
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'set_color'))
    expect(tool.description).not.toMatch(/keeps the colour on screen/)
    expect(tool.description).toMatch(/theme/)
  })

  it('reads no scene theme: the tool imports nothing from src/render/', () => {
    const source = readFileSync(new URL('./style.js', import.meta.url), 'utf8')
    expect(source).not.toMatch(/from '\.\.\/\.\.\/render\//)
  })

  it('colours one part of a group, leaving the whole body alone', () => {
    const document = piAndCube()
    const result = run(document, { id: 'pi-1', part: 'ethernet', opacity: 0.4 })
    expect(result.error).toBeUndefined()
    expect(lastRecord(document).record).toMatchObject({ op: 'style.recolor', subPart: 'ethernet', colorAlpha: 0.4 })
    expect(document.bodies().find((body) => body.id === 'pi-1')?.colorOverrides?.every((override) => override.subPart === 'ethernet')).toBe(true)
  })

  it.each([
    [{ id: 'a-1' }, /nothing to change/],
    [{ id: 'a-1', color: 'red' }, /#rrggbb/],
    [{ id: 'a-1', color: '#ff00' }, /#rrggbb/],
    [{ id: 'a-1', opacity: 0.05 }, /0\.1 to 1/],
    [{ id: 'a-1', opacity: 1.5 }, /0\.1 to 1/],
    [{ id: 'nope', opacity: 0.5 }, /nope/],
    [{ id: 'a-1', part: 'x', opacity: 0.5 }, /single solid/],
  ])('refuses %j, changing nothing', (input, message) => {
    const document = oneCube()
    const before = document.entries.length
    expect(run(document, input).error).toMatch(message)
    expect(document.entries.length).toBe(before)
  })

  it('refuses a part the group does not have, naming the ones it has', () => {
    const document = piAndCube()
    const before = document.entries.length
    expect(run(document, { id: 'pi-1', part: 'nonesuch', opacity: 0.5 }).error).toMatch(/no part named "nonesuch".*ethernet/)
    expect(document.entries.length).toBe(before)
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { loadProjectText } from '../../../mcp/projectFile.js'
import { createDocument } from '../../core/document.js'
import { publishReadiness } from '../../core/gistReadiness.js'
import { promptsForBody } from '../../core/prompt.js'
import { requestFor } from '../webmcp/toolShape.js'
import { createTabEndpoint } from './tabEndpoint.js'

/**
 * `TODO/ai-031` in the open tab: WebMCP and the live bridge both run through the tab endpoint,
 * which builds a fresh tool context per call. So the endpoint is where the recorded prompt is
 * remembered between calls — per transport — and where it becomes `ctx.request`, which today a
 * WebMCP call only fills with a summary of its own arguments.
 */

function setup() {
  const doc = createDocument()
  let t = 1_000_000
  const endpoint = createTabEndpoint({ document: () => doc, now: () => t, sleep: async (ms) => void (t += ms) })
  return { doc, endpoint }
}

const DUCT = 'a 140 × 250 mm fan duct, 1.6 mm walls'
const BOX = { op: 'primitive.cuboid', positionMm: [0, 0, 0] }
const SPHERE = { op: 'primitive.sphere', positionMm: [0, 0, 40] }
const WEBMCP = /** @type {const} */ ({ origin: 'webmcp', groupBy: 'idle' })

/**
 * A call the way `src/ai/webmcp/register.js` sends it: `request` is the args summary.
 *
 * @param {number} id @param {string} name @param {any} input
 */
const webmcpCall = (id, name, input) => {
  const request = requestFor(name, input)
  return { type: /** @type {const} */ ('call'), id, name, input, ...(request === undefined ? {} : { request }) }
}

describe('the tab endpoint remembers the recorded prompt', () => {
  it('WebMCP: record_prompt, then a create — the body is linked and its intent is the prompt', async () => {
    const { doc, endpoint } = setup()
    const recorded = (await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)).result
    expect(recorded.prompt).toEqual({ id: expect.any(String), text: DUCT, truncated: false })
    const made = (await endpoint.handle(webmcpCall(2, 'create', BOX), WEBMCP)).result
    expect(made.error).toBeUndefined()
    const bodyId = made.applied[0].bodyId
    expect(doc.entries[0].origin).toBe('webmcp')
    // Not the `create {"op":…}` summary a WebMCP write carried before.
    expect(doc.entries[0].intent).toBe(DUCT)
    expect(promptsForBody(doc, bodyId).map((p) => p.id)).toEqual([recorded.prompt.id])
  })

  it('a rationale still composes with the prompt', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)
    await endpoint.handle(webmcpCall(2, 'create', { ...BOX, rationale: 'the shell' }), WEBMCP)
    expect(doc.entries[0].intent).toBe(`${DUCT}\n— the shell`)
  })

  it('the prompt is per transport: an MCP call never picks up a WebMCP prompt', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)
    await endpoint.handle({ type: 'call', id: 2, name: 'create', input: BOX })
    expect(doc.entries[0].origin).toBe('mcp')
    expect(doc.entries[0].intent).toBeUndefined()
    expect(doc.prompts()[0].produced).toEqual([])
  })

  it('a new prompt starts a new Undo AI turn group, even inside the idle gap', async () => {
    const { endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: 'first' }), WEBMCP)
    await endpoint.handle(webmcpCall(2, 'create', BOX), WEBMCP)
    await endpoint.handle(webmcpCall(3, 'record_prompt', { prompt: 'second' }), WEBMCP)
    await endpoint.handle(webmcpCall(4, 'create', SPHERE), WEBMCP)
    expect(endpoint.turns).toHaveLength(2)
  })

  it('recording a prompt alone is not an Undo AI turn', async () => {
    const { endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)
    expect(endpoint.turns).toHaveLength(0)
  })

  it('Undo AI turn takes the bodies back and leaves the prompt (what was asked is history)', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)
    await endpoint.handle(webmcpCall(2, 'create', BOX), WEBMCP)
    endpoint.undoLast()
    expect(doc.entries).toHaveLength(0)
    expect(doc.prompts()).toHaveLength(1)
  })

  it('reset (a new project) forgets the prompt', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'record_prompt', { prompt: DUCT }), WEBMCP)
    endpoint.reset()
    await endpoint.handle(webmcpCall(2, 'create', BOX), WEBMCP)
    expect(doc.entries[0].intent).toMatch(/^create /)
  })
})

/**
 * `TODO/FIND-ai-065`: over the live bridge (`mcp` origin) a write's `request` records the prompt
 * when `record_prompt` was skipped, and the binding is carried to the next call.
 */
describe('the tab endpoint records a write’s request as the prompt (ai-065)', () => {
  /** @param {number} id @param {string} name @param {any} input @param {string} [request] */
  const bridgeCall = (id, name, input, request) => ({ type: /** @type {const} */ ('call'), id, name, input, ...(request === undefined ? {} : { request }) })

  it('one prompt across separate calls, whitespace aside, and one Undo AI turn for them', async () => {
    const { doc, endpoint } = setup()
    const first = (await endpoint.handle(bridgeCall(1, 'create', BOX, DUCT))).result
    expect(first.replyOwed).toMatch(/record_response/)
    const second = (await endpoint.handle(bridgeCall(2, 'create', SPHERE, `  ${DUCT}\n`))).result
    expect(second.replyOwed).toBeUndefined()
    expect(doc.prompts()).toHaveLength(1)
    expect(doc.prompts()[0].produced).toHaveLength(2)
    expect(endpoint.turns).toHaveLength(1)
  })

  it('a different request is a second prompt and a second Undo AI turn', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(bridgeCall(1, 'create', BOX, DUCT))
    await endpoint.handle(bridgeCall(2, 'create', SPHERE, 'now a ball'))
    expect(doc.prompts().map((p) => p.text)).toEqual([DUCT, 'now a ball'])
    expect(endpoint.turns).toHaveLength(2)
  })

  it('record_prompt first and the same request on the writes stays one prompt', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(bridgeCall(1, 'record_prompt', { prompt: DUCT }))
    await endpoint.handle(bridgeCall(2, 'create', BOX, DUCT))
    await endpoint.handle(bridgeCall(3, 'create', SPHERE, DUCT))
    expect(doc.prompts()).toHaveLength(1)
    expect(endpoint.turns).toHaveLength(1)
  })

  it('a read that carries a request records nothing', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(bridgeCall(1, 'describe_scene', {}, DUCT))
    expect(doc.prompts()).toEqual([])
  })

  it('WebMCP keeps its rule: the args summary is never recorded as a prompt', async () => {
    const { doc, endpoint } = setup()
    await endpoint.handle(webmcpCall(1, 'create', BOX), WEBMCP)
    expect(doc.prompts()).toEqual([])
  })
})

describe('the owner’s tugboat project (TODO/FIND-ai-065 regression)', () => {
  const text = readFileSync(new URL('../__fixtures__/tugboat.warpcad', import.meta.url), 'utf8')

  it('is agent-made with no prompt, and readiness names the missing request', () => {
    const tug = loadProjectText(text, 'toy-tugboat-bath-toy.warpcad')
    expect(tug.entries.length).toBeGreaterThan(10)
    expect(new Set(tug.entries.map((entry) => entry.origin))).toEqual(new Set(['mcp']))
    expect(tug.prompts()).toEqual([])
    const readiness = publishReadiness(tug)
    expect(readiness.gaps.some((gap) => /no recorded request/.test(gap) && /record_prompt/.test(gap) && /record_response/.test(gap))).toBe(true)
  })

  it('replaying its first request on an empty document records one prompt', async () => {
    const tug = loadProjectText(text, 'toy-tugboat-bath-toy.warpcad')
    const request = /** @type {string} */ (tug.entries[0].intent).split('\n— ')[0]
    expect(request).toMatch(/^Build a toy tugboat/)
    const { doc, endpoint } = setup()
    const steps = [{ create: { ...BOX, params: { size: [128, 46, 20] } } }]
    const result = (await endpoint.handle({ type: 'call', id: 1, name: 'apply_records', input: { steps, rationale: 'hull' }, request })).result
    expect(result.error).toBeUndefined()
    expect(doc.prompts()).toEqual([{ id: expect.any(String), text: request, produced: expect.any(Array) }])
    expect(doc.prompts()[0].produced.length).toBeGreaterThan(0)
  })
})

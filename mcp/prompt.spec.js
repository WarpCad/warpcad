// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createToolRegistry } from '../src/ai/tools/index.js'
import { promptsForBody } from '../src/core/prompt.js'
import { LIVE_SERVER_INSTRUCTIONS } from './liveHttp.js'
import { createProjectSession, loadProjectText, writeToolNames } from './projectFile.js'
import { SERVER_INSTRUCTIONS, mcpToolDefinitions } from './server.js'

/**
 * `TODO/ai-031` over the closed-file MCP server: `record_prompt` writes the file (it changes no
 * record, so the session must notice the prompt itself), and the session remembers the recorded
 * prompt for its later calls — the writes link to it and carry it as their design intent when
 * the client sends no `request` of its own.
 */

vi.setConfig({ testTimeout: 30_000 })

const DUCT = 'a 140 × 250 mm fan duct, 1.6 mm walls'
const CUBE = { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] } }

/** @type {string} */
let dir
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'warpcad-prompt-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('the MCP session and record_prompt', () => {
  it('record_prompt writes the file and echoes the stored text and id', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    const result = await session.call('record_prompt', { prompt: DUCT })
    expect(result.error).toBeUndefined()
    expect(result.prompt).toEqual({ id: expect.any(String), text: DUCT, truncated: false })
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.prompts()).toEqual([{ id: result.prompt.id, text: DUCT, produced: [] }])
  })

  it('later writes in the session link to it and carry it as intent', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    const recorded = await session.call('record_prompt', { prompt: DUCT })
    const made = await session.call('create', { ...CUBE, rationale: 'outer shell' })
    expect(made.error).toBeUndefined()
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.promptOf(recorded.prompt.id)?.produced).toEqual(made.applied[0].recordIds)
    expect(saved.entries[0].intent).toBe(`${DUCT}\n— outer shell`)
    expect(promptsForBody(saved, made.applied[0].bodyId).map((p) => p.text)).toEqual([DUCT])
  })

  it('a client’s own, different request still wins for intent, and (ai-065) is recorded as its own prompt', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('record_prompt', { prompt: DUCT })
    const made = await session.call('create', CUBE, { request: 'just the base' })
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.entries[0].intent).toBe('just the base')
    // Before ai-065 the write linked to the recorded prompt; a different request is now a second prompt.
    expect(saved.prompts().map((p) => p.text)).toEqual([DUCT, 'just the base'])
    expect(saved.prompts()[1].produced).toEqual(made.applied[0].recordIds)
  })

  it('a refused record_prompt writes nothing', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const before = readFileSync(file, 'utf8')
    const refused = await session.call('record_prompt', { prompt: '   ' })
    expect(refused.error).toBeDefined()
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  it('record_prompt takes the file lock like every write, and gets no `request` of its own', () => {
    const tools = createToolRegistry()
    expect(writeToolNames(tools).has('record_prompt')).toBe(true)
    const definition = mcpToolDefinitions(tools).find((d) => d.name === 'record_prompt')
    expect(definition).toBeDefined()
    expect(Object.keys(definition?.inputSchema.properties ?? {})).not.toContain('request')
  })
})

describe('the MCP session records a write’s request as the prompt (TODO/FIND-ai-065)', () => {
  it('separate calls, each re-reading the file, end with one prompt in merge.prompts', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    const first = await session.call('create', CUBE, { request: DUCT })
    expect(first.error).toBeUndefined()
    expect(first.replyOwed).toMatch(/record_response/)
    // The app (or another client) saves the file between calls: the session re-reads it.
    const other = createProjectSession({ path: file, tools: createToolRegistry() })
    await other.call('set_description', { description: 'A duct.' })
    const second = await session.call('create', { ...CUBE, positionMm: [40, 0, 0] }, { request: `${DUCT}  ` })
    expect(second.replyOwed).toBeUndefined()
    const third = await session.call('create', { ...CUBE, positionMm: [80, 0, 0] }, { request: DUCT })
    expect(third.error).toBeUndefined()
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.prompts()).toHaveLength(1)
    expect(saved.prompts()[0].text).toBe(DUCT)
    expect(saved.prompts()[0].produced).toHaveLength(3)
    expect(readFileSync(file, 'utf8')).toMatch(/"prompts"/)
  })

  it('a refused write with a request leaves no prompt in the file', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const refused = await session.call('create', { op: 'no.such.op', positionMm: [0, 0, 0] }, { request: DUCT })
    expect(refused.error).toBeDefined()
    expect(loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson').prompts()).toEqual([])
  })
})

describe('the MCP session and record_response (TODO/ai-032)', () => {
  it('lands the reply in the file under the lock, after record_prompt in an earlier call', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    const recorded = await session.call('record_prompt', { prompt: DUCT })
    await session.call('create', CUBE)
    const result = await session.call('record_response', { response: 'Built it.\n\nProblems met: none' })
    expect(result.error).toBeUndefined()
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.promptOf(recorded.prompt.id)?.responses).toEqual([{ id: result.response.id, text: 'Built it.\n\nProblems met: none' }])
    expect(writeToolNames(createToolRegistry()).has('record_response')).toBe(true)
  })

  it('with no prompt recorded, refuses and writes nothing', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const before = readFileSync(file, 'utf8')
    const refused = await session.call('record_response', { response: 'done' })
    expect(refused.error).toMatch(/record_prompt/)
    expect(readFileSync(file, 'utf8')).toBe(before)
  })
})

describe('the MCP session and set_description (TODO/io-023)', () => {
  it('writes the description to the file under the lock, though it touches no row', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const result = await session.call('set_description', { description: 'A **wall** duct for a closet.' })
    expect(result.error).toBeUndefined()
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'duct.ndjson')
    expect(saved.description()).toBe('A **wall** duct for a closet.')
    expect(writeToolNames(createToolRegistry()).has('set_description')).toBe(true)
  })

  it('a refused set_description writes nothing', async () => {
    const file = join(dir, 'duct.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const before = readFileSync(file, 'utf8')
    const refused = await session.call('set_description', { description: 42 })
    expect(refused.error).toBeDefined()
    expect(readFileSync(file, 'utf8')).toBe(before)
  })
})

describe('the MCP session readies a gist (TODO/io-040)', () => {
  it('set_project_name and stage_gist_files write the file under the lock, though they touch no row', async () => {
    const file = join(dir, 'clip.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    expect((await session.call('set_project_name', { name: 'Cable clip' })).error).toBeUndefined()
    expect((await session.call('stage_gist_files', { files: [{ kind: 'stl' }] })).error).toBeUndefined()
    const saved = loadProjectText(readFileSync(file, 'utf8'), 'clip.ndjson')
    expect(saved.name()).toBe('Cable clip')
    expect(saved.gistExtras()).toEqual([{ kind: 'stl', name: 'cable-clip.stl', ids: [] }])
    const writers = writeToolNames(createToolRegistry())
    expect(writers.has('set_project_name')).toBe(true)
    expect(writers.has('stage_gist_files')).toBe(true)
    expect(writers.has('get_publish_readiness')).toBe(false)
  })

  it('get_publish_readiness and a refused stage write nothing', async () => {
    const file = join(dir, 'clip.ndjson')
    const session = createProjectSession({ path: file, tools: createToolRegistry() })
    await session.call('create', CUBE)
    const before = readFileSync(file, 'utf8')
    const readiness = await session.call('get_publish_readiness', {})
    expect(readiness.error).toBeUndefined()
    expect(readiness.gaps.length).toBeGreaterThan(0)
    expect((await session.call('stage_gist_files', { files: [{ kind: 'note', name: 'README', text: 'x' }] })).error).toBeDefined()
    expect(readFileSync(file, 'utf8')).toBe(before)
  })
})

describe('the instructions name record_prompt, inside the budget', () => {
  for (const [name, text] of /** @type {const} */ ([
    ['SERVER_INSTRUCTIONS', SERVER_INSTRUCTIONS],
    ['LIVE_SERVER_INSTRUCTIONS', LIVE_SERVER_INSTRUCTIONS],
  ])) {
    it(`${name}: one line to call record_prompt first with the user's request, at most 2,048 characters`, () => {
      const lines = text.split('\n').filter((line) => line.includes('record_prompt'))
      expect(lines).toHaveLength(1)
      expect(lines[0]).toMatch(/^Call `record_prompt` first with the user’s whole request, as received, in one call/)
      expect(text.length).toBeLessThanOrEqual(2048)
    })
  }
})

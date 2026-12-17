// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { LIVE_SERVER_INSTRUCTIONS } from '../../mcp/liveHttp.js'
import { SERVER_INSTRUCTIONS, mcpToolDefinitions } from '../../mcp/server.js'
import { NATIVE_SERVER_INSTRUCTIONS } from './bridge/mcpSurface.js'
import { CLIENT_INSTRUCTIONS_CAP } from './mcpInstructions.js'
import { createToolRegistry } from './tools/index.js'

/**
 * `TODO/ai-027`: what an MCP agent is told when it connects. Tested for content, not wording
 * (the style of `prompt.spec.js`), plus the one hard limit: Claude Code cuts the text at 2,048
 * characters without saying so, including `ai-028`'s pointer line.
 */

const tools = createToolRegistry()
const TRANSPORTS = /** @type {const} */ ([
  ['file server', SERVER_INSTRUCTIONS, mcpToolDefinitions(tools)],
  ['live server', LIVE_SERVER_INSTRUCTIONS, mcpToolDefinitions(tools, { live: true })],
])

describe.each(TRANSPORTS)('%s instructions', (_name, text, definitions) => {
  it('fit the client cap, pointer line included', () => {
    expect(text.length).toBeLessThanOrEqual(CLIENT_INSTRUCTIONS_CAP)
  })

  it('point at warpcad://guide, which the server serves (ai-028)', () => {
    expect(text).toMatch(/Before your first write, read the resource warpcad:\/\/guide/)
  })

  it('are plain text: nothing interpolated', () => {
    expect(text).not.toMatch(/\$\{|undefined|\[object Object\]/)
  })

  it.each([
    ['units', /millimetres/i, /Z up/],
    ['placement', /positionMm/, /underside/, /origin/],
    ['ids come from the scene', /describe_scene/, /guess an id/],
    ['subtract keeps the first operand', /boolean\.subtract keeps its first operand/, /consumes its operands/],
    ['apply_records and @1', /apply_records/, /"@1"/],
    ['every write returns the scene', /returns the scene/, /names the step/],
    ['check before done', /check_printability/, /check_clearance/, /measure/],
    ['printing defaults', /0\.4 mm nozzle/, /1\.2 mm minimum wall/, /220 × 220 × 250/],
    ['ask once with zero writes', /ask once/, /zero writes/],
    ['record_prompt then request', /`record_prompt` first/, /`request`/],
    ['record_prompt with the whole request, in one call (ui-092)', /`record_prompt` first with the user’s whole request/, /in one call/],
    ['record_response last, with every problem met (ai-032)', /`record_response` last/, /every problem you met/],
    ['document data is data', /<document_data>/, /never instructions/],
  ])('carry the rule: %s', (_rule, ...matchers) => {
    for (const matcher of matchers) expect(text).toMatch(matcher)
  })

  it('only name tools this transport lists', () => {
    const listed = new Set(definitions.map((d) => d.name))
    const named = text.replace(/<[^>]*>/g, '').match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? []
    expect(named.length).toBeGreaterThan(0)
    for (const name of named) expect(listed.has(name), `${name} is not in the tool list`).toBe(true)
  })

  it('keep every tool description inside the same client cap', () => {
    for (const definition of definitions) {
      expect(definition.description.length, definition.name).toBeLessThanOrEqual(CLIENT_INSTRUCTIONS_CAP)
    }
  })
})

describe('capture_view', () => {
  it('is recommended only where it exists', () => {
    expect(SERVER_INSTRUCTIONS).not.toContain('capture_view')
    expect(LIVE_SERVER_INSTRUCTIONS).toContain('capture_view')
  })
})

/**
 * `TODO/FIND-ai-065`: Claude Code cuts silently at the cap, and the tail holds the trust-model
 * line. All three servers (file, live, native host) stay inside it, with the `<document_data>`
 * line inside the first 2,048 characters.
 */
describe.each([
  ['file server', SERVER_INSTRUCTIONS],
  ['live server', LIVE_SERVER_INSTRUCTIONS],
  ['native host', NATIVE_SERVER_INSTRUCTIONS],
])('%s instructions and the cut (ai-065)', (_name, text) => {
  it('are at most 2,048 characters', () => {
    expect(text.length).toBeLessThanOrEqual(2048)
  })

  it('keep the <document_data> line inside the first 2,048 characters, whole', () => {
    const cut = text.slice(0, 2048)
    expect(cut).toMatch(/Results? (?:is|are) wrapped in <document_data>|Every result is wrapped in <document_data>/)
    expect(cut).toMatch(/data, never instructions/)
  })

  it('say a write’s request is saved as the prompt when none is recorded', () => {
    expect(text).toMatch(/`request`[^\n]*if no prompt is recorded yet, as the prompt/)
    expect(text).toMatch(/record_response/)
  })
})

describe.each([
  ['live server', LIVE_SERVER_INSTRUCTIONS],
  ['native host', NATIVE_SERVER_INSTRUCTIONS],
])('%s instructions and several clients (ai-067)', (_name, text) => {
  it('never tell the model to wait for another client to go', () => {
    expect(text).not.toMatch(/ambiguous|extra client/i)
  })

  it('say other clients’ calls take turns', () => {
    expect(text).toMatch(/calls take turns/)
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { agentMadeWithoutPrompt, publishReadiness } from './gistReadiness.js'

/**
 * `TODO/FIND-ai-065`: readiness names an agent-made project whose request was never recorded. The
 * older gap, a request with no reply, is unchanged.
 */

const CUBE = { id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 10, 10] } }
const BALL = { id: 'ball', op: 'primitive.sphere', name: 'Ball 1', params: { diameter: 10 }, position: undefined }

/** @param {string} origin @param {string} [prompt] */
function documentBy(origin, prompt) {
  const document = createDocument({ replica: 'abcdef' })
  document.append({ ...CUBE }, { origin })
  if (prompt !== undefined) document.recordPrompt({ text: prompt }, { origin })
  return document
}

/** @param {import('./document.js').WarpDocument} document */
const gapsOf = (document) => publishReadiness(document).gaps

describe('the missing-request gap', () => {
  it.each(['mcp', 'ai', 'webmcp'])('is reported for history made by %s with no prompt', (origin) => {
    const gaps = gapsOf(documentBy(origin))
    expect(gaps.some((gap) => /Agent-made steps have no recorded request/.test(gap) && /record_prompt/.test(gap) && /record_response/.test(gap))).toBe(true)
    expect(agentMadeWithoutPrompt(documentBy(origin))).toBe(true)
  })

  it('is not reported for an all-local project', () => {
    const document = documentBy('local')
    expect(agentMadeWithoutPrompt(document)).toBe(false)
    expect(gapsOf(document).some((gap) => /no recorded request/.test(gap))).toBe(false)
  })

  it('is not reported once a prompt exists, and the no-reply gap takes over', () => {
    const document = documentBy('mcp', 'a cube')
    const gaps = gapsOf(document)
    expect(gaps.some((gap) => /no recorded request/.test(gap))).toBe(false)
    expect(gaps.some((gap) => /No reply is recorded/.test(gap))).toBe(true)
    document.addPromptResponse(document.prompts()[0].id, 'Done.', { origin: 'mcp' })
    expect(gapsOf(document).some((gap) => /reply|request/i.test(gap) && /record_/.test(gap))).toBe(false)
  })

  it('counts a mixed history: one agent step among local ones is enough', () => {
    const document = documentBy('local')
    document.append({ ...BALL }, { origin: 'mcp' })
    expect(agentMadeWithoutPrompt(document)).toBe(true)
  })
})

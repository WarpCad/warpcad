// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { listPrompts, promptMessages } from '../mcpPrompts.js'
import { guideFor } from '../prompt.js'
import { createToolRegistry } from '../tools/index.js'
import { NATIVE_SERVER_INSTRUCTIONS, nativeSurface } from './mcpSurface.js'

/**
 * `TODO/ai-069`: the surface the page hands the native host carries the guide and the prompts,
 * so `resources/list`, `resources/read`, `prompts/list` and `prompts/get` have something to
 * relay. The text stays here, in the web repository; the Rust host copies none of it.
 */

const surface = nativeSurface(createToolRegistry())

/**
 * What the Rust host does with a prompt and its arguments (`mcp/mod.rs`, `get_prompt`), in the
 * same words, so the surface is tested as the host reads it.
 *
 * @param {string} name
 * @param {Record<string, unknown>} [args]
 * @returns {{ messages: any[] } | { error: string }}
 */
function relay(name, args = {}) {
  const prompt = surface.prompts.find((candidate) => candidate.name === name)
  if (!prompt) return { error: `There is no prompt ${JSON.stringify(name)}. The prompts are: ${surface.prompts.map((p) => p.name).join(', ')}.` }
  /** @type {Record<string, string>} */
  const filled = {}
  for (const argument of prompt.arguments) {
    const value = args[argument.name]
    if (value === undefined || value === null || value === '') {
      if (argument.required) return { error: argument.missing ?? '' }
      continue
    }
    if (typeof value !== 'string') return { error: argument.notString }
    if ([...value].length > argument.maxChars) {
      return { error: argument.tooLong.replace('{length}', String([...value].length)).replace('{max}', String(argument.maxChars)) }
    }
    filled[argument.name] = value
  }
  if (Object.keys(filled).length === 0) return { messages: prompt.messages ?? [] }
  return {
    messages: (prompt.template ?? []).map((message) =>
      message.content.type === 'text'
        ? {
            ...message,
            content: {
              type: 'text',
              text: Object.entries(filled).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, JSON.stringify(value)), message.content.text),
            },
          }
        : message
    ),
  }
}

describe('nativeSurface resources (ai-069)', () => {
  it('names every warpcad:// resource the instructions tell an agent to read', () => {
    const named = [...NATIVE_SERVER_INSTRUCTIONS.matchAll(/warpcad:\/\/[a-z-]+(?:\/[a-z-]+)*/g)].map((match) => match[0])
    expect(named.length).toBeGreaterThan(0)
    const sent = surface.resources.map((resource) => resource.uri)
    for (const uri of named) expect(sent).toContain(uri)
  })

  it('sends the live guide as the one copy of its text', () => {
    const guide = surface.resources.find((resource) => resource.uri === 'warpcad://guide')
    expect(guide?.text).toBe(guideFor({ live: true }))
    expect(guide?.mimeType).toBe('text/markdown')
    expect(guide?.annotations).toEqual({ audience: ['assistant'], priority: 1 })
    expect(guide?.name).toBe('guide')
  })
})

describe('nativeSurface prompts (ai-069)', () => {
  it('lists the same prompts, titles and arguments as the web hosts', () => {
    const listed = surface.prompts.map(({ name, title, description, arguments: args }) => ({
      name,
      title,
      description,
      arguments: args.map(({ name: argName, description: argDescription, required }) => ({ name: argName, description: argDescription, required })),
    }))
    expect(listed).toEqual(listPrompts())
  })

  it.each([
    ['start', {}],
    ['build', { request: 'a 40 mm "cube" with a 10 mm hole\nthrough it' }],
    ['check-print', {}],
    ['check-print', { body: 'Body 1' }],
  ])('relays %s %j as the web hosts build it', (name, args) => {
    const expected = promptMessages(name, args, { live: true })
    expect(relay(name, args)).toEqual({ messages: 'messages' in expected ? expected.messages : [] })
  })

  it('refuses a missing, wrong or oversized argument in the web hosts’ words', () => {
    const build = (/** @type {unknown} */ request) => promptMessages('build', { request }, { live: true })
    expect(relay('build')).toEqual({ error: /** @type {{ error: string }} */ (promptMessages('build', {}, { live: true })).error })
    expect(relay('build', { request: 3 })).toEqual({ error: /** @type {{ error: string }} */ (build(3)).error })
    const long = 'x'.repeat(2001)
    expect(relay('build', { request: long })).toEqual({ error: /** @type {{ error: string }} */ (build(long)).error })
  })

  it('does not grow the instructions past the 2,048-character cut', () => {
    expect(surface.instructions.length).toBeLessThanOrEqual(2048)
  })
})

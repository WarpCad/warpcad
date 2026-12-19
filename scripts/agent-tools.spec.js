// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { createToolRegistry } from '../src/ai/tools/index.js'
import { creatableOps } from '../src/ai/tools/create.js'
import { OPERATIONS } from '../src/ai/tools/operate.js'
import { checkInput } from '../src/ai/tools/schema.js'
import { registry as kernelRegistry } from '../src/core/kernel/registry.js'
import {
  DEFAULTS,
  EXAMPLES,
  NO_OWN_ERRORS,
  errorCasesFor,
  optionalParamKeys,
  renderOps,
  renderPage,
  renderTools,
  runErrorCase,
} from './agent-tools.mjs'

/**
 * `warpcad.github.io TODO/docs-058`: `docs/agent-tools.md` is generated from the tool registry, so
 * a tool added or changed without regenerating the page fails here. Plain Node, no DOM.
 */

const ROOT = join(import.meta.dirname, '..')
const read = (/** @type {string} */ path) => readFileSync(join(ROOT, path), 'utf8')
const registry = createToolRegistry()
const names = registry.tools.map((tool) => tool.name)

/** The `###` headings in a block, in order. */
const headingsOf = (/** @type {string} */ text) => [...text.matchAll(/^### `([^`]+)`/gm)].map((m) => m[1])
/** One entry: from its heading to the next. */
const entryOf = (/** @type {string} */ text, /** @type {string} */ name) => {
  const start = text.indexOf(`### \`${name}\`\n`)
  const next = text.indexOf('\n### ', start + 4)
  return text.slice(start, next === -1 ? undefined : next)
}

describe('the committed page is current', () => {
  it('docs/agent-tools.md matches what the registry generates (npm run docs:agent)', () => {
    expect(read('docs/agent-tools.md')).toBe(renderPage(read('docs/agent-tools.md')))
  })

  it('goes stale when a tool is added', () => {
    const extra = {
      name: 'zz_new_tool',
      description: 'A new tool nobody documented.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      transports: ['ai', 'mcp'],
      run: () => ({}),
    }
    const grown = { ...registry, tools: [...registry.tools, extra] }
    expect(renderPage(read('docs/agent-tools.md'), { registry: grown })).not.toBe(read('docs/agent-tools.md'))
  })

  it('goes stale when a tool’s description changes', () => {
    const changed = { ...registry, tools: registry.tools.map((tool) => (tool.name === 'measure' ? { ...tool, description: 'Different.' } : tool)) }
    expect(renderPage(read('docs/agent-tools.md'), { registry: changed })).not.toBe(read('docs/agent-tools.md'))
  })

  it('links llms.txt and llms-full.txt, is linked from the guide, and its slug is locked', () => {
    const page = read('docs/agent-tools.md')
    expect(page).toContain('https://app.warpcad.com/llms.txt')
    expect(page).toContain('https://app.warpcad.com/llms-full.txt')
    expect(read('docs/agent-prompting.md')).toContain('](agent-tools.md)')
    expect(read('docs/README.md')).toContain('](agent-tools.md)')
    expect(JSON.parse(read('docs/help-slugs.json')).slugs).toContain('agent-tools')
  })
})

describe('every tool has a complete entry', () => {
  const text = renderTools(registry)

  it('has every tool once, in the registry’s order', () => {
    expect(headingsOf(text)).toEqual(names)
  })

  it('gives an example that is valid input, and no example for a tool that is gone', () => {
    for (const tool of registry.tools) {
      const example = EXAMPLES[tool.name]
      expect(example, `an example for ${tool.name}`).toBeDefined()
      expect(tool.validate ? tool.validate(example) : checkInput(tool.inputSchema, example), tool.name).toEqual([])
    }
    for (const name of Object.keys(EXAMPLES)) expect(names, `EXAMPLES.${name}`).toContain(name)
  })

  it('says what every optional parameter does when left out, and nothing about gone ones', () => {
    const wanted = optionalParamKeys(registry)
    expect(wanted.filter((key) => DEFAULTS[key] === undefined)).toEqual([])
    expect(Object.keys(DEFAULTS).filter((key) => !wanted.includes(key))).toEqual([])
  })

  it('shows an error the tool really returns, and every such case writes nothing', () => {
    for (const name of names) {
      const cases = errorCasesFor(name)
      if (NO_OWN_ERRORS.includes(name)) {
        expect(cases, name).toEqual([])
        continue
      }
      expect(cases.length, `an error case for ${name}`).toBeGreaterThan(0)
      for (const errorCase of cases) {
        const { result, wrote } = runErrorCase(name, errorCase)
        expect(typeof result.error, `${name}: ${errorCase.when}`).toBe('string')
        // A bad schema would prove nothing about the tool.
        expect(result.error, `${name}: ${errorCase.when}`).not.toBe('invalid input')
        expect(wrote, `${name}: ${errorCase.when}`).toBe(false)
      }
    }
  })

  it('delete_bodies: parameters, an example call and the unknown-id error', () => {
    const entry = entryOf(text, 'delete_bodies')
    expect(entry).toContain('| `ids` |')
    expect(entry).toContain('"ids"')
    expect(entry).toContain('The document has no body \\"cuboid-abcdef-99\\"')
  })

  it('names units', () => {
    expect(entryOf(text, 'create')).toMatch(/\| `positionMm` \|[^\n]*\| mm \|/)
    expect(entryOf(text, 'check_printability')).toMatch(/\| `nozzleMm` \|[^\n]*\| mm \| `?0\.4/)
    expect(entryOf(text, 'set_reference_scale')).toMatch(/\| `fromPx` \|[^\n]*\| px \|/)
  })
})

describe('every shape and operation is listed with its parameters', () => {
  const text = renderOps()

  it('has every creatable op and every operate op', () => {
    expect(headingsOf(text)).toEqual([...creatableOps(kernelRegistry), ...Object.keys(OPERATIONS)])
  })

  it('shows a create op’s defaults with units', () => {
    expect(entryOf(text, 'primitive.cuboid')).toMatch(/\| `size` \|[^\n]*\| mm \| `\[40,40,40\]` \|/)
  })
})

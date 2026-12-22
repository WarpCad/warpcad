// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { printedAllowables } from '../../core/analysis/materials.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry, toStrictWire } from './index.js'
import { STRICT_UNSUPPORTED, keywordsOf } from './schema.js'

/**
 * `TODO/ai-077` — `list_print_materials`: the sourced material table for the Assistant, with
 * ranges and sources. It adds no figure of its own: every number is the core table's.
 */

const tools = createToolRegistry()

/** @param {any} input @param {string} [origin] */
function run(input, origin = 'ai') {
  return /** @type {any} */ (tools.run(makeContext({ document: createDocument(), origin }), 'list_print_materials', input))
}

describe('list_print_materials', () => {
  it('lists every material with value, range and source for each figure', () => {
    const result = run({})
    expect(result.error).toBeUndefined()
    expect(result.known).toEqual(['pla', 'petg'])
    expect(result.materials.map((/** @type {any} */ m) => m.id)).toEqual(['pla', 'petg'])
    for (const material of result.materials) {
      for (const key of ['tensileStrengthMpa', 'modulusMpa', 'softeningTemperatureC', 'densityGPerCm3', 'creepFactor']) {
        const figure = material[key]
        expect(figure.min, key).toBeLessThanOrEqual(figure.value)
        expect(figure.max, key).toBeGreaterThanOrEqual(figure.value)
        expect(figure.source, key).toMatch(/retrieved/)
      }
      expect(material.leastCertain).toMatch(/\d/)
    }
    expect(result.notCovered.join(' ')).toMatch(/safety factor/i)
    expect(result.units).toMatch(/MPa/)
    expect(result.orientation).toBeNull()
  })

  it('returns one material, in any case, with the core table’s figures', () => {
    const result = run({ material: 'PETG' })
    expect(result.materials).toHaveLength(1)
    expect(result.materials[0].id).toBe('petg')
    expect(result.materials[0].tensileStrengthMpa.value).toBeCloseTo(47, 6)
    expect(result.materials[0].softeningTemperatureC.value).toBeGreaterThan(60)
  })

  it('refuses an unknown material with a sentence listing the known ones', () => {
    const result = run({ material: 'unobtainium' })
    expect(result.materials).toBeUndefined()
    expect(result.error).toMatch(/unobtainium/)
    expect(result.error).toMatch(/pla, petg/)
  })

  it('a load across the layers is weaker than one along them, and matches core', () => {
    const across = run({ material: 'pla', buildDirection: [0, 0, 1], loadDirection: [0, 0, 1] })
    const along = run({ material: 'pla', buildDirection: [0, 0, 1], loadDirection: [1, 0, 0] })
    const a = across.materials[0].oriented
    const b = along.materials[0].oriented
    expect(a.layerAngleDeg).toBeCloseTo(90, 6)
    expect(b.allowableStressMpa.value).toBeCloseTo(52.3, 6)
    expect(a.allowableStressMpa.value).toBeCloseTo(52.3 * 0.7, 6)
    expect(a.allowableStressMpa.value).toBeLessThan(b.allowableStressMpa.value)
    expect(a.allowableStressMpa.max).toBeLessThanOrEqual(b.allowableStressMpa.max)
    expect(a.safetyFactorApplied).toBe(false)
    const core = /** @type {any} */ (printedAllowables({ material: 'pla', buildDirection: [0, 0, 1], stressDirection: [0, 0, 1] }))
    expect(a.allowableStressMpa.min).toBeCloseTo(core.allowableStressMpa.min, 9)
    expect(across.orientation).toEqual({ buildDirection: [0, 0, 1], loadDirection: [0, 0, 1] })
  })

  it('orients every material when none is named', () => {
    const result = run({ buildDirection: [0, 0, 1], loadDirection: [0, 0, 1] })
    expect(result.materials.map((/** @type {any} */ m) => m.oriented.allowableStressMpa.value)).toHaveLength(2)
  })

  it('refuses one direction without the other, and a zero-length direction', () => {
    expect(run({ buildDirection: [0, 0, 1] }).error).toMatch(/together/)
    expect(run({ material: 'pla', buildDirection: [0, 0, 0], loadDirection: [1, 0, 0] }).error).toMatch(/zero length/)
  })

  it('is offered on ai, mcp and webmcp, never writes, and its schema survives the strict wire', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp', 'webmcp'])) {
      expect(tools.toolsFor(transport, transport === 'webmcp' ? { live: true } : {}).map((tool) => tool.name), transport).toContain('list_print_materials')
    }
    const document = createDocument()
    const before = JSON.stringify(document.bodies())
    run({ material: 'pla' }, 'mcp')
    expect(JSON.stringify(document.bodies())).toBe(before)
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'list_print_materials'))
    expect(tool.inputSchema.required ?? []).toEqual([])
    const wire = /** @type {any} */ (toStrictWire(tool.inputSchema))
    for (const keyword of STRICT_UNSUPPORTED) expect(keywordsOf(wire).has(keyword), keyword).toBe(false)
  })

  it('TODO/ai-053: every description names its unit', () => {
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'list_print_materials'))
    expect(tool.description).toMatch(/MPa/)
    expect(tool.description).toMatch(/°C/)
    expect(tool.description).not.toMatch(/\bGPa\b/)
    expect(tool.inputSchema.properties.buildDirection.description).toMatch(/\[x, y, z\]/)
  })
})

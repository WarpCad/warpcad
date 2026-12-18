// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { parseProject, serializeProject } from './project.js'
import { buildNameIndex, describeRow } from './timelineLabel.js'

/**
 * `TODO/FIND-ai-073`: a colour override may carry an opacity and no colour, so a body with no
 * colour of its own draws in the theme's colour at that opacity and follows a theme switch. The
 * compatibility plan is in `docs/decisions/document-sync.md` ("Compatibility plan: `ai-073`").
 */

const LOCAL = { origin: 'local' }
const MERGE = { origin: 'merge' }
const cube = { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }

/** @param {string} [replica] */
function oneCube(replica) {
  return createDocument({ ...(replica === undefined ? {} : { replica }), actions: [structuredClone(cube)] })
}

/** @param {import('./document.js').WarpDocument} document */
const overridesOf = (document) => document.bodies().find((body) => body.id === 'cube-1')?.colorOverrides

/** @param {import('./document.js').WarpDocument} document */
const lastRecord = (document) => /** @type {any} */ (document.entries.at(-1)?.record)

/** @param {import('./document.js').WarpDocument} document */
function reload(document) {
  const parsed = parseProject(serializeProject(document))
  const reloaded = createDocument()
  reloaded.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, { merge: parsed.merge })
  return reloaded
}

describe('an opacity with no colour (ai-073)', () => {
  it('is written as a record with colorAlpha and no colorOverride, and read back with no colour', () => {
    const document = oneCube()
    document.setColorOverride('cube-1', { colorAlpha: 0.3 }, LOCAL)
    const record = lastRecord(document)
    expect(record).toMatchObject({ op: 'style.recolor', colorAlpha: 0.3 })
    expect('colorOverride' in record).toBe(false)
    expect(overridesOf(document)).toEqual([{ colorAlpha: 0.3 }])
  })

  it('keeps an alpha of 1 on a colourless record, which is what makes it an override at all', () => {
    const document = oneCube()
    document.setColorOverride('cube-1', { colorAlpha: 1 }, LOCAL)
    expect(lastRecord(document)).toMatchObject({ op: 'style.recolor', colorAlpha: 1 })
    expect(overridesOf(document)).toEqual([{ colorAlpha: 1 }])
  })

  it.each([
    [{}, /colour, an opacity, or both|`color`/],
    [{ keepPartColors: true, colorAlpha: 0.5 }, /keepPartColors/],
    [{ colorAlpha: 0 }, /colorAlpha/],
  ])('refuses %j', (override, message) => {
    const document = oneCube()
    const before = document.entries.length
    expect(() => document.setColorOverride('cube-1', /** @type {any} */ (override), LOCAL)).toThrow(message)
    expect(document.entries.length).toBe(before)
  })

  it('survives save and load unchanged, and Undo takes it back', () => {
    const document = oneCube()
    document.setColorOverride('cube-1', { colorAlpha: 0.5 }, LOCAL)
    const reloaded = reload(document)
    expect(overridesOf(reloaded)).toEqual([{ colorAlpha: 0.5 }])
    expect(serializeProject(reloaded)).toBe(serializeProject(document))
    document.undo()
    expect(overridesOf(document)).toBeUndefined()
    document.redo()
    expect(overridesOf(document)).toEqual([{ colorAlpha: 0.5 }])
  })

  it('a later colour pick replaces it whole, and a later opacity with no colour replaces a colour', () => {
    const document = oneCube()
    document.setColorOverride('cube-1', { colorAlpha: 0.5 }, LOCAL)
    document.setColorOverride('cube-1', { color: 0xff0000, colorAlpha: 0.5 }, LOCAL)
    expect(overridesOf(document)).toEqual([{ color: 0xff0000, colorAlpha: 0.5 }])
    document.setColorOverride('cube-1', { colorAlpha: 0.4 }, LOCAL)
    expect(overridesOf(document)).toEqual([{ colorAlpha: 0.4 }])
  })

  it('names the History row by its opacity, with no colour to claim', () => {
    const document = oneCube()
    document.setColorOverride('cube-1', { colorAlpha: 0.5 }, LOCAL)
    const names = buildNameIndex(document.entries.map((entry) => entry.record))
    expect(describeRow(lastRecord(document), names)).toBe('Opacity 50 % on Cube 1')
  })

  it('merges with a copy that set a colour: the same answer both ways, and the colourless line kept as written', () => {
    // Two recolours of one body on two copies both supersede it: the merge flags the one that folds
    // second as broken (`docs/decisions/document-sync.md`), whichever kind it is.
    const human = oneCube('hhhhhh')
    const other = oneCube('oooooo')
    human.setColorOverride('cube-1', { colorAlpha: 0.3 }, LOCAL)
    other.setColorOverride('cube-1', { color: 0x00ff00 }, LOCAL)
    const humanFirst = oneCube('hhhhhh')
    humanFirst.setColorOverride('cube-1', { colorAlpha: 0.3 }, LOCAL)
    const otherFirst = oneCube('oooooo')
    otherFirst.setColorOverride('cube-1', { color: 0x00ff00 }, LOCAL)

    human.mergeFrom(other.mergeState(), MERGE)
    otherFirst.mergeFrom(humanFirst.mergeState(), MERGE)
    expect(serializeProject(human)).toBe(serializeProject(otherFirst))
    expect(overridesOf(human)).toEqual(overridesOf(otherFirst))
    const recolors = human.entries.filter((entry) => /** @type {any} */ (entry.record).op === 'style.recolor')
    expect(recolors).toHaveLength(2)
    const colourless = recolors.map((entry) => /** @type {any} */ (entry.record)).find((record) => record.colorOverride === undefined)
    expect(colourless).toMatchObject({ op: 'style.recolor', target: 'cube-1', supersedes: 'cube-1', colorAlpha: 0.3 })
    // The row in force is the one not flagged; the flagged one's override does not apply.
    const broken = new Set(human.timeline().filter((row) => row.broken).map((row) => row.id))
    expect(broken.size).toBe(1)
    const live = /** @type {any} */ (recolors.find((entry) => !broken.has(/** @type {any} */ (entry.record).id))?.record)
    expect(overridesOf(human)).toEqual(live.colorOverride === undefined ? [{ colorAlpha: 0.3 }] : [{ color: 0x00ff00 }])
  })

  it('merges with a copy that set a colour on another body: both overrides stand', () => {
    const second = { id: 'cube-2', op: 'primitive.cuboid', name: 'Cube 2', params: { size: [10, 10, 10], center: [40, 0, 5] } }
    const human = createDocument({ replica: 'hhhhhh', actions: [structuredClone(cube), structuredClone(second)] })
    const other = createDocument({ replica: 'oooooo', actions: [structuredClone(cube), structuredClone(second)] })
    human.setColorOverride('cube-1', { colorAlpha: 0.3 }, LOCAL)
    other.setColorOverride('cube-2', { color: 0x00ff00 }, LOCAL)
    human.mergeFrom(other.mergeState(), MERGE)
    expect(overridesOf(human)).toEqual([{ colorAlpha: 0.3 }])
    expect(human.bodies().find((body) => body.id === 'cube-2')?.colorOverrides).toEqual([{ color: 0x00ff00 }])
    expect(reload(human).bodies().find((body) => body.id === 'cube-1')?.colorOverrides).toEqual([{ colorAlpha: 0.3 }])
  })

  it('an old file loads unchanged: a colour saved beside an opacity is still a colour', () => {
    // As `ui-174`'s slider wrote it before this change: the dark theme's body colour, saved.
    const old = [
      JSON.stringify(cube),
      JSON.stringify({ id: 'cube-1-color-1', op: 'style.recolor', target: 'cube-1', supersedes: 'cube-1', colorOverride: 0x9fc0e8, colorAlpha: 0.3 }),
      JSON.stringify({ warpcad: 'project-state', version: 1 }),
    ].join('\n')
    const parsed = parseProject(old)
    const document = createDocument()
    document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, { merge: parsed.merge })
    expect(overridesOf(document)).toEqual([{ color: 0x9fc0e8, colorAlpha: 0.3 }])
    expect(/** @type {any} */ (document.entries.at(-1)?.record)).toEqual({
      id: 'cube-1-color-1',
      op: 'style.recolor',
      target: 'cube-1',
      supersedes: 'cube-1',
      colorOverride: 0x9fc0e8,
      colorAlpha: 0.3,
    })
  })
})

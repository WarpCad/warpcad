// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { conditionContextOf, describeCondition, evaluateCondition } from './condition.js'
import { createDocument } from './document.js'
import { parseProject, serializeProject } from './project.js'
import { volumeOf } from './kernel/group.js'
import { bindParam, defineFormula, setVariable } from './variables.js'

/** @typedef {import('./kernel/registry.js').OpRecord} OpRecord */

/**
 * @param {OpRecord[]} records
 * @returns {import('./document.js').DocumentEntry[]}
 */
function entriesOf(records) {
  return records.map((record) => ({ record, origin: 'local' }))
}

/** @param {any} model */
const pi = (model) => ({ id: 'pi-1', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1', params: { model } })

/** @param {any[]} values */
const onPi = (values) => ({ ref: 'pi-1', param: 'model', in: values })

const cube = { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [6, 6, 6] } }

/**
 * @param {OpRecord[]} records
 * @param {any} when
 */
function verdict(records, when) {
  const entries = entriesOf(records)
  return evaluateCondition(when, conditionContextOf(entries, entries.length))
}

describe('evaluateCondition — one enum param, membership only (TODO/ui-052)', () => {
  it('`in: [4]` is active on a Pi 4 and inactive on a Pi 5', () => {
    expect(verdict([pi(4), cube], onPi([4])).state).toBe('active')
    expect(verdict([pi(5), cube], onPi([4])).state).toBe('inactive')
  })

  it('`in: [3, 4]` is active on either, and inactive on a Pi 5', () => {
    expect(verdict([pi(3), cube], onPi([3, 4])).state).toBe('active')
    expect(verdict([pi(4), cube], onPi([3, 4])).state).toBe('active')
    expect(verdict([pi(5), cube], onPi([3, 4])).state).toBe('inactive')
  })

  it('reads the ref from the log, so a ref placed *after* the conditioned record still evaluates', () => {
    // Deliberate deviation from the task's ordering rule, stated in its retirement note: a
    // condition reads a *param*, which no condition can change, so a cycle is impossible
    // either way — and "drop the enclosure, then the Pi" is an ordinary order that the
    // ordering rule would have made un-conditionable on the whole body.
    expect(verdict([cube, pi(5)], onPi([4])).state).toBe('inactive')
    expect(verdict([cube, pi(4)], onPi([4])).state).toBe('active')
  })

  it('a deleted ref is reported by name — never read as true or false', () => {
    const tombstone = { id: 'pi-1-delete', op: 'body.delete', target: 'pi-1', supersedes: 'pi-1' }
    const result = verdict([pi(4), cube, tombstone], onPi([4]))
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/Raspberry Pi 1/)
    expect(result.reason).toMatch(/deleted/)
  })

  it('a ref that is not in the document at all is reported by its id', () => {
    const result = verdict([cube], onPi([4]))
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/pi-1/)
  })

  it('a suppressed ref counts as absent', () => {
    const entries = entriesOf([pi(4), cube])
    entries[0] = { ...entries[0], suppressed: true }
    const result = evaluateCondition(onPi([4]), conditionContextOf(entries, entries.length))
    expect(result.state).toBe('invalid')
  })

  it('a param the ref\'s op does not have is reported by name', () => {
    const result = verdict([pi(4), cube], { ref: 'pi-1', param: 'spec', in: ['m10 hex'] })
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/spec/)
  })

  it('a current value no longer in the schema is reported, naming it', () => {
    const result = verdict([pi(7), cube], onPi([4]))
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/7/)
  })

  it('an `in` value that is not in the schema is reported, naming it', () => {
    const result = verdict([pi(4), cube], onPi([4, 9]))
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/9/)
  })

  it('a condition on a number param is refused — enum params only', () => {
    const result = verdict([pi(4), cube], { ref: 'pi-1', param: 'clearance', in: [5] })
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/choice/)
  })

  it('a malformed condition is reported rather than guessed at', () => {
    for (const bad of [null, {}, { ref: 'pi-1', param: 'model' }, { ref: 'pi-1', param: 'model', in: [] }, { ref: 3, param: 'model', in: [4] }]) {
      expect(verdict([pi(4), cube], bad).state).toBe('invalid')
    }
  })
})

describe('describeCondition — the words the chip and the Inspector use', () => {
  it('names the body, the param label and the option labels', () => {
    const entries = entriesOf([pi(5), cube])
    const text = describeCondition(onPi([4]), conditionContextOf(entries, entries.length))
    expect(text.sentence).toBe("Only when Raspberry Pi 1's Model is Pi 4")
    expect(text.chip).toBe('if Raspberry Pi 1 = Pi 4')
  })

  it('joins several values with "or"', () => {
    const entries = entriesOf([pi(5), cube])
    const text = describeCondition(onPi([3, 4]), conditionContextOf(entries, entries.length))
    expect(text.sentence).toBe("Only when Raspberry Pi 1's Model is Pi 3 or Pi 4")
    expect(text.chip).toBe('if Raspberry Pi 1 = Pi 3 or Pi 4')
  })
})

describe('`{ var, in }` — a condition that reads a project variable (TODO/core-050)', () => {
  const piModel = {
    id: 'var-1',
    op: 'var.define',
    params: { name: 'piModel', kind: 'enum', value: 4, label: 'Pi model', options: [{ value: 4, label: 'Pi 4' }, { value: 5, label: 'Pi 5' }] },
  }
  const fan = { id: 'var-2', op: 'var.define', params: { name: 'fan', kind: 'boolean', value: false } }
  const wall = { id: 'var-3', op: 'var.define', params: { name: 'wall', kind: 'number', value: 2, unit: 'mm' } }

  it('is active while the variable holds one of `in`, inactive otherwise', () => {
    expect(verdict([piModel, cube], { var: 'piModel', in: [4] }).state).toBe('active')
    expect(verdict([piModel, cube], { var: 'piModel', in: [5] }).state).toBe('inactive')
    expect(verdict([fan, cube], { var: 'fan', in: [true] }).state).toBe('inactive')
    expect(verdict([fan, cube], { var: 'fan', in: [false] }).state).toBe('active')
  })

  it('reads the variable from the log, wherever it is defined', () => {
    expect(verdict([cube, piModel], { var: 'piModel', in: [4] }).state).toBe('active')
  })

  it('is invalid, by name, for a missing variable, a number variable, or a value it does not offer', () => {
    const missing = verdict([cube], { var: 'piModel', in: [4] })
    expect(missing.state).toBe('invalid')
    expect(missing.reason).toMatch(/piModel/)
    const number = verdict([wall, cube], { var: 'wall', in: [2] })
    expect(number.state).toBe('invalid')
    expect(number.reason).toMatch(/choice/)
    const stranger = verdict([piModel, cube], { var: 'piModel', in: [9] })
    expect(stranger.state).toBe('invalid')
    expect(stranger.reason).toMatch(/9/)
  })

  it('refuses a condition that mixes the two forms, or names no variable', () => {
    for (const bad of [{ var: 'piModel', ref: 'pi-1', param: 'model', in: [4] }, { var: '', in: [4] }, { var: 'piModel', in: [] }]) {
      expect(verdict([piModel, cube], bad).state).toBe('invalid')
    }
  })

  it('a ref condition still works when the body reads its param from a variable', () => {
    const bound = { ...pi({ $var: 'piModel' }) }
    expect(verdict([piModel, bound, cube], onPi([4])).state).toBe('active')
    expect(verdict([piModel, bound, cube], onPi([5])).state).toBe('inactive')
  })

  it('describes itself with the variable\'s label and option labels', () => {
    const entries = entriesOf([piModel, cube])
    const text = describeCondition(/** @type {any} */ ({ var: 'piModel', in: [4] }), conditionContextOf(entries, entries.length))
    expect(text.sentence).toBe('Only when Pi model is Pi 4')
    expect(text.chip).toBe('if piModel = Pi 4')
  })
})

describe('another field of the target is measured (TODO/core-115)', () => {
  const LOCAL = { origin: 'local' }
  const bolt = { id: 'bolt', op: 'hardware.bolt', name: 'Bolt', params: { spec: 'm3 socket', length: 8 } }
  const gated = {
    id: 'c',
    op: 'primitive.cuboid',
    name: 'C',
    params: { size: [5, 5, 5], center: [40, 0, 0] },
    when: { ref: 'bolt', param: 'spec', in: ['m3 socket'] },
  }

  /** @param {ReturnType<typeof createDocument>} document */
  const measureLength = (document) => {
    defineFormula(document, { name: 'len', formula: 'Base.width', unit: 'mm' }, LOCAL)
    bindParam(document, 'bolt', 'length', 'len', LOCAL)
  }

  /** @param {{ measuredFirst: boolean }} order */
  function scene({ measuredFirst }) {
    const document = createDocument()
    document.append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [20, 20, 20] } }, LOCAL)
    document.append(bolt, LOCAL)
    if (measuredFirst) measureLength(document)
    document.append(gated, LOCAL)
    if (!measuredFirst) measureLength(document)
    return document
  }

  /** @param {ReturnType<typeof createDocument>} document */
  const ids = (document) => document.bodies().map((body) => body.id)

  it.each([
    ['after', false],
    ['before', true],
  ])('a condition on the Spec holds with the length binding added %s it', (_when, measuredFirst) => {
    const document = scene({ measuredFirst })
    expect(document.brokenSteps()).toEqual([])
    expect(ids(document)).toEqual(['base', 'bolt', 'c'])
  })

  it('loads from the saved file with the same bodies', () => {
    const document = scene({ measuredFirst: false })
    const parsed = parseProject(serializeProject(document))
    const reloaded = createDocument()
    reloaded.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, { merge: parsed.merge })
    expect(reloaded.brokenSteps()).toEqual([])
    expect(ids(reloaded)).toEqual(ids(document))
    expect(ids(reloaded)).toContain('c')
  })

  it('a condition on the measured field itself is still refused, by name', () => {
    const document = scene({ measuredFirst: false })
    const context = conditionContextOf(document.entries, document.entries.length)
    const result = evaluateCondition({ ref: 'bolt', param: 'length', in: [8] }, context)
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/Bolt's length is bound to "len"/)
  })

  /**
   * @param {string} op
   * @param {Record<string, any>} params
   * @param {string} param
   * @param {any} value
   */
  const read = (op, params, param, value) =>
    verdict([{ id: 't', op, name: 'T', params }, cube], { ref: 't', param, in: [value] })

  it('a param whose own binding cannot resolve is refused, by name', () => {
    const result = read('hardware.bolt', { type: 'socket', spec: { $var: 'size' }, length: 8 }, 'spec', 'm3')
    expect(result.state).toBe('invalid')
    expect(result.reason).toMatch(/T's spec is bound to "size"/)
  })

  it.each([
    ['a bolt Size on its Type', 'hardware.bolt', { type: { $var: 'x' }, spec: 'm3', length: 8 }, 'spec', 'm3', 'type'],
    ['a bolt Fit on its Type', 'hardware.bolt', { type: { $var: 'x' }, spec: 'm3', fit: 'loose' }, 'fit', 'loose', 'type'],
    ['a bolt Fit on its Size', 'hardware.bolt', { type: 'socket', spec: { $var: 'x' }, fit: 'loose' }, 'fit', 'loose', 'spec'],
    ['an old bolt Fit on its Spec', 'hardware.bolt', { spec: { $var: 'x' }, fit: 'loose' }, 'fit', 'loose', 'spec'],
    ['a thread Series on its Size', 'thread.rod', { size: { $var: 'x' }, series: 'coarse' }, 'series', 'coarse', 'size'],
    ['a hinge Bolt on its Pin', 'hinge.butt', { pin: { $var: 'x' }, boltSize: 'm5' }, 'boltSize', 'm5', 'pin'],
  ])('refuses %s, which its choices depend on', (_label, op, params, param, value, culprit) => {
    const result = read(op, params, param, value)
    expect(result.state).toBe('invalid')
    expect(result.reason).toContain(`T's ${culprit} is bound to "x"`)
  })

  it.each([
    ['a bolt Size beside its Fit', 'hardware.bolt', { type: 'socket', spec: 'm3', fit: { $var: 'x' } }, 'spec', 'm3'],
    ['a bolt Type beside its Size', 'hardware.bolt', { type: 'socket', spec: { $var: 'x' } }, 'type', 'socket'],
    ['a thread Size beside its Series', 'thread.rod', { size: 'm6', series: { $var: 'x' } }, 'size', 'm6'],
    ['a hinge Pin beside a number', 'hinge.butt', { pin: 'bolt', angleDeg: { $var: 'x' } }, 'pin', 'bolt'],
  ])('reads %s', (_label, op, params, param, value) => {
    expect(read(op, params, param, value)).toEqual({ state: 'active' })
  })
})

describe('a cut switched off along with its cutting body passes its base through (TODO/core-119)', () => {
  const LOCAL = { origin: 'local' }
  const ON_PI4 = { var: 'piModel', in: [4] }
  const piModel = {
    id: 'var-1',
    op: 'var.define',
    params: { name: 'piModel', kind: 'enum', value: 4, options: [{ value: 3, label: 'Pi 3' }, { value: 4, label: 'Pi 4' }] },
  }

  /** @param {string} id @param {number[]} size @param {number[]} center @param {any} [when] */
  const box = (id, size, center, when) => ({
    id,
    op: 'primitive.cuboid',
    name: id,
    params: { size, center },
    ...(when === undefined ? {} : { when }),
  })

  /** @param {string} id @param {string} op @param {string[]} operands @param {any} [when] */
  const boolean = (id, op, operands, when) => ({
    id,
    op,
    operands,
    consumes: operands,
    ...(when === undefined ? {} : { when }),
  })

  const CASE = box('case', [60, 40, 20], [0, 0, 10])
  const A = box('a', [10, 10, 5], [-15, -20, 10], ON_PI4)
  const B = box('b', [8, 10, 4], [15, -20, 10])
  const CUT4 = boolean('cut-4', 'boolean.subtract', ['case', 'a'], ON_PI4)
  const CUT3 = boolean('cut-3', 'boolean.subtract', ['cut-4', 'b'])

  const WHOLE = 60 * 40 * 20
  const IN_A = 10 * 5 * 5 // half of each cutter is inside the case
  const IN_B = 8 * 5 * 4

  /** @param {import('./kernel/registry.js').OpRecord[]} records */
  function documentOf(records) {
    const document = createDocument()
    for (const record of [piModel, ...records]) document.append(record, LOCAL)
    return document
  }

  /** @param {ReturnType<typeof createDocument>} document */
  const solids = (document) => document.bodies().map((body) => [body.id, Math.round(volumeOf(body.geometry))])

  it('keeps one body and no broken row at both values, live and after a reload', () => {
    const document = documentOf([CASE, A, CUT4, B, CUT3])
    for (const value of [3, 4, 3]) {
      setVariable(document, 'piModel', value, LOCAL)
      const expected = [['cut-3', WHOLE - IN_B - (value === 4 ? IN_A : 0)]]
      expect(document.brokenSteps()).toEqual([])
      expect(solids(document)).toEqual(expected)

      const parsed = parseProject(serializeProject(document))
      const reloaded = createDocument()
      reloaded.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, { merge: parsed.merge })
      expect(reloaded.brokenSteps()).toEqual([])
      expect(solids(reloaded)).toEqual(expected)
    }
  })

  it('passes through when a later step of the switched-off cutting body is what the cut consumes', () => {
    const recolor = { id: 'paint', op: 'style.recolor', target: 'a', supersedes: 'a', params: { color: [1, 0, 0] } }
    const cut = boolean('cut-4', 'boolean.subtract', ['case', 'paint'], ON_PI4)
    const document = documentOf([CASE, A, recolor, cut, B, CUT3])
    setVariable(document, 'piModel', 3, LOCAL)
    expect(document.brokenSteps()).toEqual([])
    expect(solids(document)).toEqual([['cut-3', WHOLE - IN_B]])
  })

  it('does the same for a union with a switched-off second body', () => {
    const union = boolean('cut-4', 'boolean.union', ['case', 'a'], ON_PI4)
    const document = documentOf([CASE, A, union, B, CUT3])
    setVariable(document, 'piModel', 3, LOCAL)
    expect(document.brokenSteps()).toEqual([])
    expect(solids(document)).toEqual([['cut-3', WHOLE - IN_B]])
  })

  it('still leaves the cut out when its base is switched off', () => {
    const base = { ...CASE, when: ON_PI4 }
    const cutter = box('a', [10, 10, 5], [-15, -20, 10])
    const document = documentOf([base, cutter, CUT4])
    setVariable(document, 'piModel', 3, LOCAL)
    expect(document.brokenSteps()).toEqual([])
    expect(solids(document)).toEqual([['a', 500]])
  })

  it('does not overlook a cutting body left out because it is broken', () => {
    const unreadable = { ...A, when: { var: 'nothing', in: [4] } }
    const document = createDocument()
    const off = { ...piModel, params: { ...piModel.params, value: 3 } }
    document.loadEntries(entriesOf([off, CASE, unreadable, CUT4]))
    expect(document.brokenSteps().map((step) => step.id)).toEqual(['a'])
    expect(solids(document)).toEqual([['case', WHOLE]])
  })
})

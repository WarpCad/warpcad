// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/FIND-core-124`: the document settings — the project metadata outside the fold and both
 * undo stacks (standing instructions, build volume, gist, snippet, description, AI step limit,
 * name, staged gist files), plus the view hides and the prompts.
 *
 * 1. **Saves are byte-identical** to the ones captured before the settings table existed
 *    (`__fixtures__/settings-*-written.ndjson`, built by `__fixtures__/settingsGolden.js`), and so
 *    is each scenario's merge state.
 * 2. **The table covers every setting.** Every register the merge carries beyond the fold's own
 *    two is a row of `DOCUMENT_SETTINGS`, in `REGISTER_NAMES` order; every `set…` method of the
 *    document is a row's setter or is named below as not a setting; every row has a sample here.
 * 3. **A failed batch puts every setting back** — the values and the merge state, so the stamps a
 *    rolled-back write would have taken never appear. Looped over the table, so a new row is
 *    covered without a new test; the view hides and the prompts by name.
 * 4. **A failed merge changes no setting**, looped the same way.
 * 5. **Undo and Redo leave every setting alone**, looped the same way: a setting is not an undo
 *    step, and a restore of the state before a step must not take it back.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildSettingsGoldens } from './__fixtures__/settingsGolden.js'
import { createDocument } from './document.js'
import { DOCUMENT_SETTINGS, FOLD_REGISTERS } from './documentSettings.js'
import { applyMergeUndo, mergeSnapshotOf, planMergeUndo } from './mergeUndo.js'
import { REGISTER_NAMES, SECTION_REGISTER_NAMES, canonicalJSON } from './merge/state.js'
import { parseProject, serializeProject } from './project.js'

const files = import.meta.glob(['./__fixtures__/settings-*-written.ndjson'], { query: '?raw', import: 'default', eager: true })
const states = import.meta.glob(['./__fixtures__/settings-merge-states.json'], { query: '?raw', import: 'default', eager: true })

const local = { origin: 'local' }
const MERGE = { origin: 'merge' }

/**
 * A value for each setting that differs from its default. A new row of the table fails the
 * coverage test below until it has one here.
 *
 * @type {Record<string, unknown>}
 */
const SAMPLES = {
  standingInstructions: 'Print on a 220 x 220 mm bed.',
  buildVolume: { widthMm: 180, depthMm: 180, heightMm: 180 },
  gist: { id: 'aa11bb22cc33dd44ee55ff6677889900', public: false, lastRevision: 'a'.repeat(40), owner: 'octocat' },
  description: 'A wall-mounted fan duct.',
  aiRecordsPerTurn: 250,
  name: 'Fan duct',
  gistExtras: [{ kind: 'note', name: 'printing.md', text: 'PETG, 0.2 mm layers.' }],
  snippet: { id: '4100001', public: false, updatedAt: '2026-12-05T10:00:01.000Z', owner: 'warpcad-tester' },
}

/**
 * The document's `set…` methods that are **not** document settings, each with why. A new setter
 * must either be a row of `DOCUMENT_SETTINGS` or be added here with its reason.
 */
const NOT_SETTINGS = {
  setResolution: 'a fold register: changing it re-folds, and it is part of every captured state',
  setSuppressed: 'a row flag, stamped per row',
  setColorOverride: 'writes a record through appendAll',
  setPartHidden: 'writes a record through appendAll',
  setViewHidden: 'the view hides: one stamped switch per body and part, not one register (covered by name below)',
}

/** @param {any} document */
function placeCube(document) {
  const id = document.nextId('cuboid')
  document.append({ id, op: 'primitive.cuboid', name: document.nextName('Cube'), params: { size: [20, 20, 20], center: [0, 0, 10] } }, local)
  return id
}

/**
 * @param {string} text
 * @param {string} replica
 */
function open(text, replica) {
  const parsed = parseProject(text)
  const document = createDocument({ replica })
  document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  return document
}

/**
 * Everything a setting can be seen in: its getter, the merge state and the saved file.
 *
 * @param {any} document
 * @param {import('./documentSettings.js').DocumentSetting} setting
 */
function seen(document, setting) {
  return {
    value: document[setting.get](),
    state: canonicalJSON(document.mergeState()),
    file: serializeProject(document),
  }
}

describe('the settings table covers every document setting', () => {
  it('every register beyond the fold registers is a row, in REGISTER_NAMES order', () => {
    expect(REGISTER_NAMES).toEqual([...FOLD_REGISTERS, ...DOCUMENT_SETTINGS.map((setting) => setting.register)])
    expect(Object.keys(createDocument().mergeState().registers).sort()).toEqual([...REGISTER_NAMES].sort())
  })

  it('the registers saved as a stamp under merge.registers are the fold registers and the state-line rows', () => {
    expect(SECTION_REGISTER_NAMES).toEqual([
      ...FOLD_REGISTERS,
      ...DOCUMENT_SETTINGS.filter((setting) => setting.file === 'stateLine').map((setting) => setting.register),
    ])
  })

  it('every set… method of the document is a row’s setter or is named as not a setting', () => {
    const document = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (createDocument()))
    const setters = Object.keys(document).filter((key) => /^set[A-Z]/.test(key)).sort()
    const named = [...DOCUMENT_SETTINGS.map((setting) => setting.set), ...Object.keys(NOT_SETTINGS)].sort()
    expect(setters).toEqual(named)
    for (const setting of DOCUMENT_SETTINGS) {
      expect(document[setting.get], setting.get).toBeTypeOf('function')
      expect(document[setting.set], setting.set).toBeTypeOf('function')
    }
  })

  it('every row has a sample here that differs from its default, and a fresh document holds the default', () => {
    for (const setting of DOCUMENT_SETTINGS) {
      expect(Object.keys(SAMPLES), `add a sample for "${setting.register}" to SAMPLES`).toContain(setting.register)
      const document = /** @type {any} */ (createDocument())
      expect(setting.same(document[setting.get](), setting.initial()), setting.register).toBe(true)
      document[setting.set](SAMPLES[setting.register], local)
      expect(setting.same(document[setting.get](), setting.initial()), setting.register).toBe(false)
      // A set is a stamped write: the register carries it.
      expect(document.mergeState().registers[setting.register], setting.register).not.toBeNull()
    }
  })
})

describe('a failed batch puts every setting back', () => {
  for (const setting of DOCUMENT_SETTINGS) {
    it(`${setting.register}: the value, the merge state and the save are as before`, () => {
      const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
      placeCube(document)
      const before = seen(document, setting)
      expect(() =>
        document.batch(() => {
          placeCube(document)
          document[setting.set](SAMPLES[setting.register], local)
          throw new Error('boom after the setting')
        })
      ).toThrow('boom after the setting')
      expect(seen(document, setting)).toEqual(before)
      expect(document.entries).toHaveLength(1)
    })
  }

  it('the view hides: a hide inside a failed batch is not left behind, nor its stamp', () => {
    const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
    const id = placeCube(document)
    const state = canonicalJSON(document.mergeState())
    expect(() =>
      document.batch(() => {
        document.setViewHidden(id, { hidden: true }, local)
        throw new Error('boom after the hide')
      })
    ).toThrow('boom after the hide')
    expect(document.viewHidden()).toBeNull()
    expect(document.bodies()[0].viewHidden).toBeUndefined()
    expect(canonicalJSON(document.mergeState())).toBe(state)
  })

  it('the prompts: a prompt recorded inside a failed batch is not left behind', () => {
    const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
    placeCube(document)
    const state = canonicalJSON(document.mergeState())
    expect(() =>
      document.batch(() => {
        document.recordPrompt({ text: 'two cubes' }, { origin: 'mcp' })
        throw new Error('boom after the prompt')
      })
    ).toThrow('boom after the prompt')
    expect(document.prompts()).toEqual([])
    expect(canonicalJSON(document.mergeState())).toBe(state)
  })

  it('a batch that succeeds keeps every setting it wrote, each under one stamp', () => {
    const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
    placeCube(document)
    document.batch(() => {
      for (const setting of DOCUMENT_SETTINGS) document[setting.set](SAMPLES[setting.register], local)
    })
    const registers = document.mergeState().registers
    const stamps = new Set(DOCUMENT_SETTINGS.map((setting) => JSON.stringify(registers[setting.register]?.[1])))
    expect(stamps.size).toBe(1)
    for (const setting of DOCUMENT_SETTINGS) {
      expect(setting.same(document[setting.get](), setting.initial()), setting.register).toBe(false)
    }
  })
})

describe('a failed merge changes no setting', () => {
  for (const setting of DOCUMENT_SETTINGS) {
    it(`${setting.register}: a merge that throws mid-fold leaves it, and the merge state, as they were`, () => {
      const human = /** @type {any} */ (createDocument({ replica: 'hhhhhh' }))
      placeCube(human)
      const other = /** @type {any} */ (open(serializeProject(human), 'oooooo'))
      other[setting.set](SAMPLES[setting.register], local)
      let armed = false
      const trap = { id: other.nextId('cuboid'), op: 'primitive.cuboid', name: 'Trap', params: { size: [5, 5, 5], center: [50, 0, 2.5] } }
      Object.defineProperty(trap, 'when', {
        enumerable: false,
        get() {
          if (armed) throw new Error('boom mid-fold')
          return undefined
        },
      })
      other.append(trap, local)

      const before = seen(human, setting)
      armed = true
      expect(() => human.mergeFrom(other.mergeState(), MERGE)).toThrow('boom mid-fold')
      armed = false
      expect(seen(human, setting)).toEqual(before)

      // And the same merge, not trapped, does bring the setting in.
      human.mergeFrom(other.mergeState(), MERGE)
      expect(setting.same(human[setting.get](), other[setting.get]()), setting.register).toBe(true)
    })
  }
})

describe('Undo and Redo leave every setting alone', () => {
  for (const setting of DOCUMENT_SETTINGS) {
    it(`${setting.register}: set after a step, it survives that step's Undo and Redo, stamp and all`, () => {
      const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
      placeCube(document)
      document[setting.set](SAMPLES[setting.register], local)
      const value = document[setting.get]()
      const register = document.mergeState().registers[setting.register]

      document.undo()
      expect(document.entries).toHaveLength(0)
      expect(document[setting.get](), 'after Undo').toEqual(value)
      expect(document.mergeState().registers[setting.register], 'after Undo').toEqual(register)

      document.redo()
      expect(document.entries).toHaveLength(1)
      expect(document[setting.get](), 'after Redo').toEqual(value)
      expect(document.mergeState().registers[setting.register], 'after Redo').toEqual(register)
    })
  }

  it('the view hides survive an Undo and Redo too', () => {
    const document = /** @type {any} */ (createDocument({ replica: 'aaaaaa' }))
    const id = placeCube(document)
    placeCube(document)
    document.setViewHidden(id, { hidden: true }, local)
    const hidden = document.viewHidden()
    document.undo()
    expect(document.viewHidden()).toEqual(hidden)
    document.redo()
    expect(document.viewHidden()).toEqual(hidden)
  })
})

describe('saves are byte-identical to the build before the settings table', () => {
  const goldens = buildSettingsGoldens()

  if (process.env.WARPCAD_CAPTURE_SETTINGS_GOLDEN === '1') {
    it('captures the golden saves', () => {
      /** @type {Record<string, string>} */
      const captured = {}
      for (const [name, { file, state }] of Object.entries(goldens)) {
        writeFileSync(fileURLToPath(new URL(`./__fixtures__/settings-${name}-written.ndjson`, import.meta.url)), file)
        captured[name] = state
      }
      writeFileSync(fileURLToPath(new URL('./__fixtures__/settings-merge-states.json', import.meta.url)), `${JSON.stringify(captured, null, 2)}\n`)
    })
    return
  }

  /** @type {Record<string, string>} */
  const savedStates = JSON.parse(/** @type {string} */ (states['./__fixtures__/settings-merge-states.json']))

  it('every scenario has a captured save and merge state', () => {
    expect(Object.keys(goldens).length).toBeGreaterThan(0)
    for (const name of Object.keys(goldens)) {
      expect(files[`./__fixtures__/settings-${name}-written.ndjson`], name).toBeTypeOf('string')
      expect(savedStates[name], name).toBeTypeOf('string')
    }
  })

  for (const name of Object.keys(goldens)) {
    it(`${name}: the save and the merge state are unchanged`, () => {
      expect(goldens[name].file).toBe(files[`./__fixtures__/settings-${name}-written.ndjson`])
      expect(goldens[name].state).toBe(savedStates[name])
    })
  }
})

/**
 * `TODO/FIND-core-126`: three columns replace three hand-written lists. The answers are pinned here
 * as literals, so a new row must state its own and an existing answer cannot drift.
 */
const PINNED = {
  // register: [undoneByMergeUndo, savedByTheSave, words]
  standingInstructions: [true, false, 'the standing instructions'],
  buildVolume: [true, false, 'the build volume'],
  gist: [false, true, 'the gist link'],
  description: [true, false, 'the description'],
  aiRecordsPerTurn: [true, false, 'the AI step limit'],
  name: [true, false, 'the project name'],
  gistExtras: [true, false, 'the files staged for the gist'],
  snippet: [false, true, 'the GitLab snippet link'],
}

describe('every row answers the three per-setting questions', () => {
  it('each row has a boolean undoneByMergeUndo, a boolean savedByTheSave and words', () => {
    for (const setting of DOCUMENT_SETTINGS) {
      expect(typeof (/** @type {any} */ (setting).undoneByMergeUndo), `${setting.register} undoneByMergeUndo`).toBe('boolean')
      expect(typeof (/** @type {any} */ (setting).savedByTheSave), `${setting.register} savedByTheSave`).toBe('boolean')
      expect(typeof (/** @type {any} */ (setting).words), `${setting.register} words`).toBe('string')
      expect(/** @type {any} */ (setting).words.length, `${setting.register} words`).toBeGreaterThan(0)
    }
  })

  it('the answers are the ones pinned here, row for row', () => {
    expect(DOCUMENT_SETTINGS.map((setting) => setting.register).sort()).toEqual(Object.keys(PINNED).sort())
    for (const setting of DOCUMENT_SETTINGS) {
      const row = /** @type {any} */ (setting)
      expect([row.undoneByMergeUndo, row.savedByTheSave, row.words], setting.register).toEqual(PINNED[/** @type {keyof typeof PINNED} */ (setting.register)])
    }
  })
})

describe('Undo merge puts back exactly the settings it did before', () => {
  for (const setting of DOCUMENT_SETTINGS) {
    it(`${setting.register}: a merged-in change is ${PINNED[/** @type {keyof typeof PINNED} */ (setting.register)][0] ? '' : 'not '}taken back`, () => {
      const a = createDocument({ replica: 'aaaaaa' })
      placeCube(a)
      const text = serializeProject(a)
      const b = /** @type {any} */ (open(text, 'bbbbbb'))
      b[setting.set](SAMPLES[setting.register], local)
      const base = mergeSnapshotOf(a)
      const result = a.mergeFrom(b.mergeState(), MERGE)
      expect(result.change.registers).toContain(setting.register)
      const plan = /** @type {any} */ (planMergeUndo(base, mergeSnapshotOf(a), mergeSnapshotOf(a), result.change))
      expect(plan.ok).toBe(true)
      expect(Object.keys(plan.settings).includes(setting.register), 'put back').toBe(PINNED[/** @type {keyof typeof PINNED} */ (setting.register)][0])
      applyMergeUndo(a, plan, MERGE)
      const after = /** @type {any} */ (a)[setting.get]()
      const back = PINNED[/** @type {keyof typeof PINNED} */ (setting.register)][0]
      expect(setting.same(after, back ? setting.initial() : SAMPLES[setting.register])).toBe(true)
    })
  }
})

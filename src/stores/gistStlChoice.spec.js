// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — a hand-written localStorage stand-in.
/**
 * `TODO/FIND-io-048`: **Include STL files** and its **Quality**, remembered per project on this
 * device (never in the timeline, never globally), and the sizes each level would publish at,
 * measured off the main thread (here, the export client's main-thread fallback: no `Worker` in Node).
 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'

import { parseProject, serializeProject } from '../core/project.js'
import { useDocumentStore } from './document.js'
import { GIST_STL_KEY_PREFIX, useGistStlChoiceStore } from './gistStlChoice.js'

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Box', params: { size: [20, 20, 20], center: [0, 0, 10] } }
const CYLINDER = { id: 'cyl-1', op: 'primitive.cylinder', name: 'Cylinder', params: { diameter: 16, height: 20, center: [-40, 0, 10] } }

let storage
beforeEach(() => {
  storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  })
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** The project id the open document carries. */
const projectIdOf = () => toRaw(useDocumentStore().raw).mergeState().projectId

describe('the choice, per project', () => {
  it('is off by default, with the design resolution preselected', () => {
    useDocumentStore().append(CUBE)
    const choice = useGistStlChoiceStore()
    expect(choice.includeStl).toBe(false)
    expect(choice.stlQuality).toBe('normal')
    useDocumentStore().setResolution('fine')
    expect(choice.stlQuality).toBe('fine')
  })

  it('is remembered for this project across a reload, under a key naming the project', () => {
    useDocumentStore().append(CUBE)
    const id = projectIdOf()
    expect(id).toBeTruthy()
    const choice = useGistStlChoiceStore()
    choice.setIncludeStl(true)
    choice.setStlQuality('print')
    expect(JSON.parse(storage.get(`${GIST_STL_KEY_PREFIX}${id}`))).toEqual({ includeStl: true, stlQuality: 'print' })

    // A reload: fresh stores, the same project read back.
    const parsed = parseProject(serializeProject(toRaw(useDocumentStore().raw)))
    setActivePinia(createPinia())
    useDocumentStore().load(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    expect(projectIdOf()).toBe(id)
    const again = useGistStlChoiceStore()
    expect(again.includeStl).toBe(true)
    expect(again.stlQuality).toBe('print')
  })

  it('is not global: another project starts off', () => {
    storage.set(`${GIST_STL_KEY_PREFIX}some-other-project`, JSON.stringify({ includeStl: true, stlQuality: 'print' }))
    useDocumentStore().append(CUBE)
    expect(useGistStlChoiceStore().includeStl).toBe(false)
  })

  it('ignores a stored value it cannot read, and an unknown level', () => {
    useDocumentStore().append(CUBE)
    storage.set(`${GIST_STL_KEY_PREFIX}${projectIdOf()}`, '{not json')
    expect(useGistStlChoiceStore().includeStl).toBe(false)
    useGistStlChoiceStore().setStlQuality('ultra')
    expect(useGistStlChoiceStore().stlQuality).toBe('normal')
  })

  it('works, unremembered, where storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    useDocumentStore().append(CUBE)
    const choice = useGistStlChoiceStore()
    choice.setIncludeStl(true)
    expect(choice.includeStl).toBe(true)
  })
})

describe('the precondition', () => {
  it('with no body the option cannot be ticked, and says why', () => {
    const choice = useGistStlChoiceStore()
    expect(choice.canInclude).toBe(false)
    expect(choice.whyNot).toBe('Add a body first: there is nothing to export as STL.')
    useDocumentStore().append(CUBE)
    expect(choice.canInclude).toBe(true)
    expect(choice.whyNot).toBe('')
    // io-050: a hidden body can be ticked, so it still counts.
    useDocumentStore().setViewHidden('cube-1', { hidden: true })
    expect(choice.canInclude).toBe(true)
    expect(choice.whyNot).toBe('')
  })
})

describe('measure — the size at every level, before the tap', () => {
  it('measures each body\'s file at all four levels, growing with the level', async () => {
    const documentStore = useDocumentStore()
    documentStore.append(CUBE)
    documentStore.append(CYLINDER)
    const choice = useGistStlChoiceStore()
    const measuring = choice.measure()
    expect(choice.estimating).toBe(true)
    await measuring
    expect(choice.estimating).toBe(false)
    expect(Object.keys(choice.sizes)).toEqual(['draft', 'normal', 'fine', 'print'])
    for (const level of ['draft', 'normal', 'fine', 'print']) {
      expect(choice.sizes[level].files.map((file) => file.name)).toEqual(['project_box.stl', 'project_cylinder.stl'])
    }
    const cylinder = (level) => choice.sizes[level].files[1].bytes
    expect(cylinder('draft')).toBeLessThan(cylinder('normal'))
    expect(cylinder('fine')).toBeLessThan(cylinder('print'))
    // The cube has no curves: the same size at every level.
    expect(choice.sizes.draft.files[0].bytes).toBe(choice.sizes.print.files[0].bytes)
  })

  it('a change to the project outdates the sizes', async () => {
    const documentStore = useDocumentStore()
    documentStore.append(CUBE)
    const choice = useGistStlChoiceStore()
    await choice.measure()
    expect(choice.sizes.normal.files).toHaveLength(1)
    documentStore.append(CYLINDER)
    expect(choice.sizes).toEqual({})
  })
})

describe('parts (io-050)', () => {
  const build = () => {
    useDocumentStore().append(CUBE)
    useDocumentStore().append(CYLINDER)
    const choice = useGistStlChoiceStore()
    choice.setIncludeStl(true)
    return choice
  }
  const stored = () => JSON.parse(storage.get(`${GIST_STL_KEY_PREFIX}${projectIdOf()}`))
  const rowsOf = (choice) => choice.partRows.map((row) => [row.name, row.hidden, row.ticked])

  it('a visible body starts ticked and a hidden one unticked', () => {
    const choice = build()
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    expect(rowsOf(choice)).toEqual([['Box', false, true], ['Cylinder', true, false]])
    expect(choice.hiddenNames).toEqual(['Cylinder'])
  })

  it('remembers only what differs from the eye, across a reload', () => {
    const choice = build()
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    choice.setPart('cyl-1', true)
    choice.setPart('cube-1', false)
    expect(stored().parts).toEqual({ 'cyl-1': true, 'cube-1': false })
    const parsed = parseProject(serializeProject(toRaw(useDocumentStore().raw)))
    setActivePinia(createPinia())
    useDocumentStore().load(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    const again = useGistStlChoiceStore()
    expect(rowsOf(again)).toEqual([['Box', false, false], ['Cylinder', true, true]])
    again.setPart('cube-1', true)
    again.setPart('cyl-1', false)
    expect(stored().parts).toBeUndefined()
  })

  it('drops an id that is gone from the scene', () => {
    build()
    storage.set(`${GIST_STL_KEY_PREFIX}${projectIdOf()}`, JSON.stringify({ includeStl: true, parts: { 'gone-1': true } }))
    setActivePinia(createPinia())
    useDocumentStore().append(CUBE)
    const again = useGistStlChoiceStore()
    again.setPart('cube-1', false)
    expect(Object.keys(again.parts)).not.toContain('gone-1')
  })

  it('with nothing ticked, the publish is refused', () => {
    const choice = build()
    expect(choice.refusal).toBe('')
    choice.setPart('cube-1', false)
    choice.setPart('cyl-1', false)
    expect(choice.refusal).toBe('Tick a part to include')
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    choice.setPart('cyl-1', true)
    expect(choice.refusal).toBe('')
  })

  it('sizes follow the ticks without measuring again, and a body with no solid says so', async () => {
    const choice = build()
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'b', op: 'primitive.cuboid', name: 'Swallowed', params: { size: [4, 4, 4], center: [200, 0, 5] } })
    documentStore.append({ id: 'c', op: 'primitive.cuboid', name: 'Cutter', params: { size: [8, 8, 8], center: [200, 0, 5] } })
    documentStore.append({ id: 's', op: 'boolean.subtract', name: 'Emptied', target: 'b', operands: ['c'] })
    documentStore.setViewHidden('cyl-1', { hidden: true })
    await choice.measure()
    const names = () => choice.sizes.normal.files.map((file) => file.name)
    expect(names()).toContain('project_box.stl')
    expect(names()).not.toContain('project_cylinder.stl')
    const empty = choice.partRows.find((row) => row.name === 'Emptied')
    expect(empty).toMatchObject({ empty: true, ticked: false })
    choice.setPart('cyl-1', true)
    expect(names()).toContain('project_cylinder.stl')
    expect(choice.sizes.normal.failed).toEqual(['project_emptied.stl'])
  })
})

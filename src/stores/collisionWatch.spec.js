// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

/** @type {any[]} Every question the store asked. */
const requests = vi.hoisted(() => [])

vi.mock('../core/collision.js', async (importOriginal) => {
  const actual = /** @type {typeof import('../core/collision.js')} */ (await importOriginal())
  return {
    ...actual,
    createCollisionChannel: () => {
      const channel = actual.createCollisionChannel()
      return {
        request: (/** @type {import('../core/collision.js').CollisionQuestion} */ question) => {
          requests.push(question)
          return channel.request(question)
        },
      }
    },
  }
})

import { useTransformCommands } from '../composables/useTransformCommands.js'
import { COLLISION_INTERVAL_MS, useCollisionWatchStore } from './collisionWatch.js'
import { useDocumentStore } from './document.js'
import { useOverlapCheckStore } from './overlapCheck.js'
import { useSelectionStore } from './selection.js'
import { useTiltTestStore } from './tiltTest.js'

/**
 * `TODO/FIND-ui-178`: the Show collisions session. No worker here, so the kernel job runs in this
 * thread.
 */

const LOCAL = { origin: 'local' }
const KEY = 'warpcad.showCollisions'
const translation = (/** @type {number} */ x, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

function setUp() {
  const documentStore = useDocumentStore()
  for (const [id, name, x] of /** @type {[string, string, number][]} */ ([['a', 'Cube 1', 0], ['b', 'Cube 2', 20], ['c', 'Cube 3', -40]])) {
    documentStore.append({ id, op: 'primitive.cuboid', name, params: { size: [10, 10, 10], center: [x, 0, 0] } }, LOCAL)
  }
  const selection = useSelectionStore()
  selection.select('b')
  return { documentStore, selection, watch: useCollisionWatchStore(), commands: useTransformCommands() }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, COLLISION_INTERVAL_MS + 40))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  requests.length = 0
})
afterEach(() => vi.restoreAllMocks())

describe('the Show collisions setting', () => {
  it('is on by default and remembered on this device', () => {
    const watch = useCollisionWatchStore()
    expect(watch.on).toBe(true)
    watch.setOn(false)
    expect(localStorage.getItem(KEY)).toBe('0')
    setActivePinia(createPinia())
    expect(useCollisionWatchStore().on).toBe(false)
  })
})

describe('during a drag', () => {
  it('tints what the latest pose touches, and clears it when the body comes away', async () => {
    const { watch } = setUp()
    watch.dragPose('b', translation(-15))
    await vi.waitFor(() => expect(watch.tinted).toEqual(['Cube 1']))
    expect(watch.tintParts()).toHaveLength(1)
    expect(watch.chip).toBe('')
    watch.dragPose('b', translation(0))
    await vi.waitFor(() => expect(watch.tinted).toEqual([]))
  })

  it('asks the worker for nothing while no box meets the moving body', async () => {
    const { watch } = setUp()
    watch.dragPose('b', translation(2))
    await settle()
    expect(requests).toHaveLength(0)
  })

  it('asks at most once an interval, with the latest pose only', async () => {
    const { watch } = setUp()
    for (let step = 0; step < 20; step += 1) watch.dragPose('b', translation(-11 - step * 0.1))
    await settle()
    expect(requests.length).toBeLessThanOrEqual(2)
    expect(requests.at(-1).poses.b[12]).toBeCloseTo(-12.9, 9)
  })

  it('keeps one check out at a time, then asks for the latest pose', async () => {
    const { watch } = setUp()
    watch.dragPose('b', translation(-11))
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    // The answer is still on its way (this thread resolves it on a later turn).
    watch.dragPose('b', translation(-12))
    watch.dragPose('b', translation(-13))
    await settle()
    expect(requests.map((question) => question.poses.b[12])).toEqual([-11, -13])
  })

  it('does nothing while switched off', async () => {
    const { watch } = setUp()
    watch.setOn(false)
    watch.dragPose('b', translation(-15))
    await settle()
    expect(requests).toHaveLength(0)
    expect(watch.tinted).toEqual([])
  })

  it('drops the tints when the drag ends', async () => {
    const { watch } = setUp()
    watch.dragPose('b', translation(-15))
    await vi.waitFor(() => expect(watch.tinted).toEqual(['Cube 1']))
    watch.dragEnd()
    expect(watch.tinted).toEqual([])
  })
})

describe('after a committed move', () => {
  it('draws the exact overlap and names it, until the selection changes', async () => {
    const { watch, commands, selection, documentStore } = setUp()
    commands.translateBy('b', [-15, 0, 0])
    const version = documentStore.version
    await vi.waitFor(() => expect(watch.chip).toBe('Hits Cube 1'))
    expect(watch.solids()).toHaveLength(1)
    expect(documentStore.version).toBe(version)
    selection.select('a')
    await nextTick()
    expect(watch.chip).toBe('')
    expect(watch.solids()).toEqual([])
  })

  it('follows a typed position, and Undo clears it', async () => {
    const { watch, commands, documentStore } = setUp()
    commands.setPositionAxis('b', 0, 5)
    await vi.waitFor(() => expect(watch.chip).toBe('Hits Cube 1'))
    documentStore.undo()
    await nextTick()
    expect(watch.chip).toBe('')
    expect(watch.solids()).toEqual([])
  })

  it('switching the setting off removes all of it, and nothing returns', async () => {
    const { watch, commands } = setUp()
    commands.translateBy('b', [-15, 0, 0])
    await vi.waitFor(() => expect(watch.chip).toBe('Hits Cube 1'))
    watch.setOn(false)
    expect(watch.chip).toBe('')
    expect(watch.solids()).toEqual([])
    commands.translateBy('b', [1, 0, 0])
    await settle()
    expect(watch.chip).toBe('')
  })

  it('leaves out bodies the person has hidden', async () => {
    const { watch, commands, documentStore } = setUp()
    documentStore.setViewHidden('a', { hidden: true })
    commands.translateBy('b', [-15, 0, 0])
    await settle()
    expect(watch.chip).toBe('')
  })

  it('leaves the solids the Overlap check already draws to it', async () => {
    const { watch, commands, selection } = setUp()
    selection.toggle('a')
    const check = useOverlapCheckStore()
    check.start(['a', 'b'])
    await vi.waitFor(() => expect(check.status).toBe('done'))
    commands.translateBy('b', [-15, 0, 0])
    await vi.waitFor(() => expect(watch.chip).toBe('Hits Cube 1'))
    expect(watch.solids()).toEqual([])
    check.close()
    await nextTick()
    expect(watch.solids()).toHaveLength(1)
  })

  it('draws nothing while the Tilt test is open', async () => {
    const { watch, commands } = setUp()
    commands.translateBy('b', [-15, 0, 0])
    await vi.waitFor(() => expect(watch.chip).toBe('Hits Cube 1'))
    useTiltTestStore().arm('b')
    await nextTick()
    expect(watch.chip).toBe('')
    expect(watch.solids()).toEqual([])
  })
})

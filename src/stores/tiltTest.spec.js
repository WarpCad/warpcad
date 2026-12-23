// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useTiltTestStore } from './tiltTest.js'
import { useToastsStore } from './toasts.js'

/**
 * `TODO/ui-177`: the Tilt test's session. No worker here, so the kernel jobs run in this thread.
 * The geometry is `core-114`'s fixture in miniature: a Pi 5 and a case with a post under the jack.
 */

/**
 * @param {string} id
 * @param {string} name
 * @param {number[]} min
 * @param {number[]} max
 */
const box = (id, name, min, max) => ({
  id,
  op: 'primitive.cuboid',
  name,
  params: { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] },
})

function setUp() {
  const documentStore = useDocumentStore()
  const LOCAL = { origin: 'local' }
  documentStore.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
  documentStore.append(box('lid', 'Lid', [-14, -10, 20], [96, 66, 22]), LOCAL)
  documentStore.append(box('far', 'Far wall', [-14, -10, -8], [-12, 66, 22]), LOCAL)
  documentStore.append(box('post', 'Post', [86, 4, -8], [94, 16, -5]), LOCAL)
  documentStore.append({ id: 'case', op: 'boolean.union', name: 'Pi case', target: 'lid', operands: ['far', 'post'], consumes: ['lid', 'far', 'post'] }, LOCAL)
  const selection = useSelectionStore()
  selection.select('case')
  return { documentStore, selection, tilt: useTiltTestStore() }
}

/** Arm, pick the far bottom edge and wait for the sweep. */
async function tilting() {
  const set = setUp()
  set.tilt.arm('case')
  const index = set.tilt.edges().findIndex((edge) => [edge.startMm, edge.endMm].every((p) => p[0] === -14 && p[2] === -8))
  expect(index).toBeGreaterThanOrEqual(0)
  set.tilt.pick(index)
  await vi.waitFor(() => expect(set.tilt.sweepState).toBe('done'), { timeout: 20_000 })
  return set
}

beforeEach(() => setActivePinia(createPinia()))

describe('the Tilt test session', () => {
  it('arms on one body, offers its straight edges, and needs something else to check', () => {
    const { tilt } = setUp()
    tilt.arm('case')
    expect(tilt.step).toBe('edge')
    expect(tilt.edges().length).toBeGreaterThan(11)
    tilt.cancel()
    expect(tilt.step).toBe('off')
    expect(tilt.edges()).toEqual([])
  })

  it('picking an edge opens at 0°, clear, then marks the range the sweep finds', async () => {
    const { tilt } = await tilting()
    expect(tilt.step).toBe('tilt')
    expect(tilt.angleDeg).toBe(0)
    expect(tilt.line).toBe('Clear at 0°')
    expect(tilt.hides('case')).toBe(true)
    expect(tilt.hides('pi')).toBe(false)
    // Lifting, only the jack is in the way. Pushing down runs the case into the board.
    const lifting = tilt.ticks.filter((tick) => tick.fromDeg > 0)
    expect(lifting.map((tick) => tick.parts)).toEqual([['Pi 5 › ethernet']])
    expect(lifting[0].fromDeg).toBeCloseTo(3.55, 1)
    expect(lifting[0].toDeg).toBeCloseTo(13.18, 1)
    expect(tilt.ticks.some((tick) => tick.toDeg < 0)).toBe(true)
  })

  it('a slider move poses the copy at once and tints; release adds the sizes and the overlap', async () => {
    const { tilt } = await tilting()
    /** @type {Float64Array[]} */
    const poses = []
    tilt.setPoseListener((matrix) => poses.push(matrix))
    tilt.setAngle(10)
    expect(poses).toHaveLength(1)
    await vi.waitFor(() => expect(tilt.line).toBe('At 10°: Pi 5 › ethernet'))
    expect(tilt.tintParts().map((part) => part.key)).toHaveLength(1)
    expect(tilt.overlapSolids()).toEqual([])
    tilt.release()
    await vi.waitFor(() => expect(tilt.line).toMatch(/^At 10°: Pi 5 › ethernet \(.+ mm³\)$/))
    expect(tilt.overlapSolids()).toHaveLength(1)
    expect(tilt.overlapPointMm()).toHaveLength(3)

    tilt.setAngle(0)
    // One matrix, reused: nothing is allocated for a slider event.
    expect(poses[1]).toBe(poses[0])
    expect(tilt.overlapSolids()).toEqual([])
    await vi.waitFor(() => expect(tilt.line).toBe('Clear at 0°'))
    expect(tilt.tintParts()).toEqual([])
  })

  it('an angle outside the range is held to it', async () => {
    const { tilt } = await tilting()
    tilt.setAngle(90)
    expect(tilt.angleDeg).toBe(45)
  })

  it('plug clearance adds the clearance zone and not the board’s other hidden parts', async () => {
    const { tilt } = await tilting()
    tilt.setIncludeClearance(true)
    await vi.waitFor(() => expect(tilt.sweepState).toBe('done'), { timeout: 20_000 })
    const named = new Set(tilt.ticks.flatMap((tick) => tick.parts))
    expect(named.has('Pi 5 › clearance-ethernet')).toBe(true)
    // The board's mounting holes and taps are hidden parts too, and are not plug clearances.
    expect([...named].filter((label) => / (hole|tap)\d/.test(label))).toEqual([])
  })

  it('leaving writes nothing', async () => {
    const { documentStore, tilt } = await tilting()
    const version = documentStore.version
    tilt.setAngle(10)
    tilt.release()
    tilt.cancel()
    expect(documentStore.version).toBe(version)
    expect(tilt.hides('case')).toBe(false)
    expect(tilt.tintParts()).toEqual([])
  })

  it('Change edge goes back to the picking step', async () => {
    const { tilt } = await tilting()
    tilt.changeEdge()
    expect(tilt.step).toBe('edge')
    expect(tilt.hides('case')).toBe(false)
  })

  it('keeps the tilting body selected', async () => {
    const { selection, tilt } = await tilting()
    selection.select('pi')
    await nextTick()
    expect([...selection.ids]).toEqual(['case'])
    expect(tilt.step).toBe('tilt')
  })

  it('a change to the model ends it, and says why', async () => {
    const { documentStore, tilt } = await tilting()
    documentStore.append(box('late', 'Late', [200, 0, 0], [205, 5, 5]), { origin: 'mcp' })
    await nextTick()
    expect(tilt.step).toBe('off')
    expect(useToastsStore().items.map((toast) => toast.text)).toContain('The model changed; start the Tilt test again')
  })
})

/**
 * `TODO/ui-206`: **Tilt it** from the tipping panel opens the Tilt test on the edge the part tips over,
 * at the tip angle, turned the way that lifts the part onto that edge rather than into the table.
 */
describe('armAt, the tipping panel’s hand-off', () => {
  /** A 60 × 60 × 200 tower standing on the grid, alone. */
  function tower() {
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'tower', op: 'primitive.cuboid', name: 'Tower', params: { size: [60, 60, 200], center: [0, 0, 100] } }, { origin: 'local' })
    useSelectionStore().select('tower')
    return useTiltTestStore()
  }

  /** @param {ReturnType<typeof useTiltTestStore>} tilt @param {(p: readonly number[]) => boolean} on */
  const indexOf = (tilt, on) => {
    tilt.arm('tower')
    const index = tilt.edges().findIndex((edge) => on(edge.startMm) && on(edge.endMm))
    tilt.cancel()
    return index
  }

  it('picks the edge by index and sets the angle in one call', () => {
    const tilt = tower()
    const index = indexOf(tilt, (p) => p[1] === -30 && p[2] === 0)
    expect(index).toBeGreaterThanOrEqual(0)
    tilt.armAt('tower', index, 16.7)
    expect(tilt.step).toBe('tilt')
    expect(tilt.movingId).toBe('tower')
    expect(tilt.angleDeg).toBeCloseTo(16.7, 6)
    const edge = /** @type {NonNullable<typeof tilt.edge>} */ (tilt.edge)
    expect(edge.fromMm[1]).toBeCloseTo(-30, 6)
    expect(edge.toMm[1]).toBeCloseTo(-30, 6)
  })

  it('lifts the part whichever bottom edge it is, since the edge is run so a positive angle lifts', () => {
    const tilt = tower()
    for (const on of [(/** @type {readonly number[]} */ p) => p[1] === -30 && p[2] === 0, (/** @type {readonly number[]} */ p) => p[0] === 30 && p[2] === 0]) {
      tilt.armAt('tower', indexOf(tilt, on), 16.7)
      const edge = /** @type {NonNullable<typeof tilt.edge>} */ (tilt.edge)
      // A positive turn about from → to starts to move the centre (0, 0, 100) up: (to − from) × (centre − from) has +Z… in XY.
      const rise = (edge.toMm[0] - edge.fromMm[0]) * (0 - edge.fromMm[1]) - (edge.toMm[1] - edge.fromMm[1]) * (0 - edge.fromMm[0])
      expect(rise).toBeGreaterThan(0)
      expect(tilt.angleDeg).toBeGreaterThan(0)
    }
  })

  it('takes the size of the angle, holds it to the range, and ignores an edge it does not have', () => {
    const tilt = tower()
    const index = indexOf(tilt, (p) => p[1] === -30 && p[2] === 0)
    tilt.armAt('tower', index, -16.7)
    expect(tilt.angleDeg).toBeCloseTo(16.7, 6)
    tilt.armAt('tower', index, 60)
    expect(tilt.angleDeg).toBe(tilt.rangeDeg[1])
    tilt.cancel()
    tilt.armAt('tower', 9999, 10)
    expect(tilt.step).toBe('off')
  })
})

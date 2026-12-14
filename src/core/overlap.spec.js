// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — FakeWorker duck-types only the slice of `Worker` the client uses, and the
// mocked kernel module is read through `vi.mocked`. The code under test is typechecked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

// A pass-through spy on the one geometry-returning intersection, so a spec can prove a pruned
// pair never reaches a kernel boolean.
vi.mock('./kernel/measure.js', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, intersectionOf: vi.fn(actual.intersectionOf) }
})

import { LOCAL } from './__fixtures__/piScenes.js'
import { createDocument } from './document.js'
import { setEvaluationWorkerFactory } from './kernel/evaluationClient.js'
import { runEvaluationJob } from './kernel/evaluationJob.js'
import { boundsOf } from './kernel/group.js'
import { FLUSH_TOLERANCE_MM, OVERLAP_EPSILON_MM3, intersectionOf } from './kernel/measure.js'
import { overlapsAmong } from './kernel/overlap.js'
import { MAX_OVERLAP_BODIES, OverlapCancelledError, createOverlapChannel, overlapsOf } from './overlap.js'

/**
 * `TODO/FIND-core-113`: where two or more bodies overlap, part by part, with the overlap solids
 * themselves, and the closest gap when they do not. Plain Node: the worker is a fake that runs
 * the real job, so the boundary is mocked and nothing needs a GPU or a `Worker`.
 */

const { geometries, measurements } = modeling

/**
 * A document of 10 mm cubes, one per centre, ids `c1`, `c2`, …
 *
 * @param {...[number, number, number]} centers
 */
function cubes(...centers) {
  const document = createDocument()
  centers.forEach((center, index) => {
    document.append({ id: `c${index + 1}`, op: 'primitive.cuboid', name: `Cube ${index + 1}`, params: { size: [10, 10, 10], center } }, LOCAL)
  })
  return document
}

/** @param {any} bounds @param {number[][]} expected */
function expectBounds(bounds, expected) {
  for (let corner = 0; corner < 2; corner += 1) {
    for (let axis = 0; axis < 3; axis += 1) expect(bounds[corner][axis]).toBeCloseTo(expected[corner][axis], 6)
  }
}

/** A JSCAD (column-major) 4×4 that translates. */
const translation = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

beforeEach(() => {
  vi.mocked(intersectionOf).mockClear()
})

describe('overlapsOf: two bodies', () => {
  it('two 10 mm cubes offset 5 mm on X: one overlap of 500 mm³, bounds 5 × 10 × 10, and its solid', () => {
    const report = overlapsOf(cubes([0, 0, 0], [5, 0, 0]), ['c1', 'c2'])
    expect(report.pairs).toHaveLength(1)
    const [pair] = report.pairs
    expect(pair.a).toEqual({ id: 'c1', name: 'Cube 1' })
    expect(pair.b).toEqual({ id: 'c2', name: 'Cube 2' })
    expect(pair.overlapping).toBe(true)
    expect(pair.touching).toBe(false)
    expect(pair.gapMm).toBeNull()
    expect(pair.overlaps).toHaveLength(1)
    const [overlap] = pair.overlaps
    expect(overlap.a).toEqual({ id: 'c1', name: 'Cube 1' })
    expect(overlap.b).toEqual({ id: 'c2', name: 'Cube 2' })
    expect(overlap.volumeMm3).toBeCloseTo(500, 6)
    expectBounds(overlap.boundsMm, [
      [0, -5, -5],
      [5, 5, 5],
    ])
    expect(measurements.measureVolume(overlap.geometry)).toBeCloseTo(500, 6)
    expect(report.overlaps).toEqual(pair.overlaps)
  })

  it.each([
    ['flush on a face', 10],
    ['0.005 mm apart', 10.005],
    ['interpenetrating by 0.005 mm', 9.995],
  ])('cubes %s are touching, not overlapping (the 0.01 mm rule)', (_, x) => {
    const [pair] = overlapsOf(cubes([0, 0, 0], [x, 0, 0]), ['c1', 'c2']).pairs
    expect(pair.overlapping).toBe(false)
    expect(pair.overlaps).toEqual([])
    expect(pair.touching).toBe(true)
    expect(pair.gapMm).toBeLessThanOrEqual(FLUSH_TOLERANCE_MM)
    for (const touch of pair.touches) {
      expect(touch.touching).toBe(true)
      expect(touch.geometry).toBeUndefined()
    }
  })

  it('the rule stops at 0.01 mm: 0.02 mm apart is a gap, 0.02 mm into each other is an overlap', () => {
    expect(FLUSH_TOLERANCE_MM).toBe(0.01)
    expect(OVERLAP_EPSILON_MM3).toBe(1e-6)
    const [apart] = overlapsOf(cubes([0, 0, 0], [10.02, 0, 0]), ['c1', 'c2']).pairs
    expect(apart.touching).toBe(false)
    expect(apart.gapMm).toBeCloseTo(0.02, 6)
    const [into] = overlapsOf(cubes([0, 0, 0], [9.98, 0, 0]), ['c1', 'c2']).pairs
    expect(into.overlapping).toBe(true)
    expect(into.overlaps[0].volumeMm3).toBeCloseTo(2, 6)
  })

  it('separated cubes: no overlap, and the gap with its closest points', () => {
    const [pair] = overlapsOf(cubes([0, 0, 0], [13, 0, 0]), ['c1', 'c2']).pairs
    expect(pair.overlapping).toBe(false)
    expect(pair.touching).toBe(false)
    expect(pair.overlaps).toEqual([])
    expect(pair.gapMm).toBeCloseTo(3, 6)
    expect(pair.closestMm.onA[0]).toBeCloseTo(5, 6)
    expect(pair.closestMm.onB[0]).toBeCloseTo(8, 6)
  })
})

describe('overlapsOf: part by part', () => {
  /**
   * A Pi 5 at the origin and a box over its Ethernet jack that pokes 2 mm out past the jack's
   * mouth, into the hidden `clearance-ethernet` slab the plug needs.
   */
  function piAndBox() {
    const document = createDocument()
    document.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
    const pi = document.bodies().find((body) => body.id === 'pi')
    const [min, max] = boundsOf(pi.geometry.parts.ethernet)
    const lo = [max[0] - 8, min[1] + 3, min[2] + 3]
    const hi = [max[0] + 2, max[1] - 3, max[2] - 3]
    document.append(
      {
        id: 'box',
        op: 'primitive.cuboid',
        name: 'Box',
        params: { size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] },
      },
      LOCAL
    )
    return { document, lo, hi, jackMaxX: max[0] }
  }

  it('a box over the Pi 5 Ethernet jack: one overlap naming ethernet', () => {
    const { document, lo, hi, jackMaxX } = piAndBox()
    const [pair] = overlapsOf(document, ['pi', 'box']).pairs
    expect(pair.overlapping).toBe(true)
    expect(pair.overlaps.map((overlap) => overlap.a.part)).toEqual(['ethernet'])
    const [overlap] = pair.overlaps
    expect(overlap.a).toEqual({ id: 'pi', name: 'Pi 5', part: 'ethernet' })
    expect(overlap.b).toEqual({ id: 'box', name: 'Box' })
    expect(overlap.volumeMm3).toBeCloseTo((jackMaxX - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]), 6)
  })

  it('with includeHidden, a second overlap naming clearance-ethernet, labelled a clearance zone', () => {
    const { document, lo, hi, jackMaxX } = piAndBox()
    const [pair] = overlapsOf(document, ['pi', 'box'], { includeHidden: true }).pairs
    expect(pair.overlaps.map((overlap) => overlap.a.part)).toEqual(['ethernet', 'clearance-ethernet'])
    const zone = pair.overlaps[1]
    expect(zone.a).toEqual({ id: 'pi', name: 'Pi 5', part: 'clearance-ethernet', clearance: true })
    expect(zone.volumeMm3).toBeCloseTo((hi[0] - jackMaxX) * (hi[1] - lo[1]) * (hi[2] - lo[2]), 6)
    expectBounds(zone.boundsMm, [
      [jackMaxX, lo[1], lo[2]],
      [hi[0], hi[1], hi[2]],
    ])
  })

  it('a clearance zone alone is not material overlap: the pair still reports its material gap', () => {
    const { document } = piAndBox()
    // Move the box out of the jack so only the clearance slab is entered.
    const pi = document.bodies().find((body) => body.id === 'pi')
    const [, max] = boundsOf(pi.geometry.parts.ethernet)
    document.append({ id: 'plug', op: 'primitive.cuboid', name: 'Plug', params: { size: [2, 4, 4], center: [max[0] + 2, 10, 8] } }, LOCAL)
    const [pair] = overlapsOf(document, ['pi', 'plug'], { includeHidden: true }).pairs
    expect(pair.overlaps.map((overlap) => overlap.a.part)).toEqual(['clearance-ethernet'])
    expect(pair.overlapping).toBe(false)
    expect(pair.gapMm).toBeCloseTo(1, 6)
  })
})

describe('overlapsOf: which part is nearest (TODO/ui-176)', () => {
  it('names the group part at each end of the closest gap, so the list can say which part to move from', () => {
    const document = createDocument()
    document.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
    const [, max] = boundsOf(document.bodies()[0].geometry.parts.ethernet)
    document.append({ id: 'plug', op: 'primitive.cuboid', name: 'Plug', params: { size: [2, 4, 4], center: [max[0] + 1.4, 10, 8] } }, LOCAL)
    const [pair] = overlapsOf(document, ['pi', 'plug']).pairs
    expect(pair.gapMm).toBeCloseTo(0.4, 6)
    expect(pair.closestParts).toEqual({ a: 'ethernet' })
    const [swapped] = overlapsOf(document, ['plug', 'pi']).pairs
    expect(swapped.closestParts).toEqual({ b: 'ethernet' })
  })

  it('names no parts for two plain solids', () => {
    const [pair] = overlapsOf(cubes([0, 0, 0], [13, 0, 0]), ['c1', 'c2']).pairs
    expect(pair.closestParts).toBeUndefined()
  })
})

describe('overlapsOf: pairing and pruning', () => {
  it('three bodies make three pairs, and a pair whose boxes are apart never reaches the kernel', () => {
    const report = overlapsOf(cubes([0, 0, 0], [5, 0, 0], [100, 0, 0]), ['c1', 'c2', 'c3'])
    expect(report.pairs.map((pair) => [pair.a.id, pair.b.id])).toEqual([
      ['c1', 'c2'],
      ['c1', 'c3'],
      ['c2', 'c3'],
    ])
    expect(vi.mocked(intersectionOf)).toHaveBeenCalledTimes(1)
    expect(report.overlaps).toHaveLength(1)
    expect(report.pairs[1].gapMm).toBeCloseTo(90, 6)
    expect(report.pairs[2].gapMm).toBeCloseTo(85, 6)
  })

  it('refuses the same id twice, fewer than two bodies, more than eight, and an unknown id', () => {
    const document = cubes(...Array.from({ length: 9 }, (_, index) => /** @type {[number, number, number]} */ ([index * 20, 0, 0])))
    expect(MAX_OVERLAP_BODIES).toBe(8)
    expect(() => overlapsOf(document, ['c1', 'c1'])).toThrow(/c1.*twice/)
    expect(() => overlapsOf(document, ['c1'])).toThrow(/two or more/)
    expect(() => overlapsOf(document, ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'])).toThrow(/at most 8/)
    expect(() => overlapsOf(document, ['c1', 'nope-1'])).toThrow(/nope-1/)
    expect(overlapsOf(document, ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']).pairs).toHaveLength(28)
  })

  it('an empty body and a zero-volume body overlap nothing and do not throw', () => {
    const cube = cubes([0, 0, 0]).bodies()[0].geometry
    const empty = geometries.geom3.create([])
    const sheet = geometries.geom3.fromPoints([
      [
        [-2, -2, 0],
        [2, -2, 0],
        [2, 2, 0],
        [-2, 2, 0],
      ],
    ])
    const report = overlapsAmong([
      { id: 'cube', name: 'Cube', geometry: cube },
      { id: 'empty', name: 'Empty', geometry: empty },
      { id: 'sheet', name: 'Sheet', geometry: sheet },
    ])
    expect(report.overlaps).toEqual([])
    const withEmpty = report.pairs.find((pair) => pair.b.id === 'empty')
    expect(withEmpty.gapMm).toBeNull()
    const withSheet = report.pairs.find((pair) => pair.a.id === 'cube' && pair.b.id === 'sheet')
    expect(withSheet.overlapping).toBe(false)
  })
})

describe('overlapsOf: poses', () => {
  it('the offset cubes, the second posed 5 mm away, no longer overlap, and the document is untouched', () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    const before = structuredClone(document.bodies().map((body) => body.geometry))
    const [pair] = overlapsOf(document, ['c1', 'c2'], { poses: { c2: translation(5, 0, 0) } }).pairs
    expect(pair.overlapping).toBe(false)
    expect(pair.touching).toBe(true)
    expect(document.bodies().map((body) => body.geometry)).toEqual(before)
    // And unposed, the same document still overlaps.
    expect(overlapsOf(document, ['c1', 'c2']).pairs[0].overlapping).toBe(true)
  })

  it('a 90° pose about an edge matches the same rotation applied with transform.rotate', () => {
    // c2 spans x 0…10, y −5…5; its vertical edge at (0, −5) is the hinge.
    const posed = overlapsOf(cubes([0, 0, 0], [5, 0, 0]), ['c1', 'c2'], {
      poses: { c2: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, -5, -5, 0, 1] },
    })
    const turnedDocument = cubes([0, 0, 0], [5, 0, 0])
    turnedDocument.append(
      { id: 'turn', op: 'transform.rotate', target: 'c2', supersedes: 'c2', params: { angles: [0, 0, 90], center: [0, -5, 0], rotation: [0, 0, 90] } },
      LOCAL
    )
    const turned = overlapsOf(turnedDocument, ['c1', 'c2'])
    expect(posed.overlaps).toHaveLength(1)
    expect(turned.overlaps).toHaveLength(1)
    expect(posed.overlaps[0].volumeMm3).toBeCloseTo(turned.overlaps[0].volumeMm3, 6)
    expectBounds(posed.overlaps[0].boundsMm, turned.overlaps[0].boundsMm)
    expectBounds(posed.overlaps[0].boundsMm, [
      [-5, -5, -5],
      [0, 5, 5],
    ])
  })

  it('refuses a pose that scales, shears or mirrors, and one for a body not asked about', () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    const scale = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    const shear = [1, 0, 0, 0, 0.5, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    const mirror = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    expect(() => overlapsOf(document, ['c1', 'c2'], { poses: { c2: scale } })).toThrow(/rigid/)
    expect(() => overlapsOf(document, ['c1', 'c2'], { poses: { c2: shear } })).toThrow(/rigid/)
    expect(() => overlapsOf(document, ['c1', 'c2'], { poses: { c2: mirror } })).toThrow(/rigid/)
    expect(() => overlapsOf(document, ['c1', 'c2'], { poses: { c2: [1, 0, 0] } })).toThrow(/16/)
    expect(() => overlapsOf(document, ['c1', 'c2'], { poses: { c9: translation(1, 0, 0) } })).toThrow(/c9/)
  })
})

/**
 * Stands in for `new Worker(…)`: records what was posted (cloned, transfers detached, as a real
 * `postMessage` does) and answers only when told, running the real job.
 */
class FakeWorker {
  constructor() {
    this.listeners = { message: [], error: [] }
    this.posted = []
  }

  addEventListener(type, listener) {
    this.listeners[type]?.push(listener)
  }

  terminate() {}

  emit(data) {
    for (const listener of [...this.listeners.message]) listener({ data })
  }

  postMessage(message, transfer = []) {
    this.posted.push(structuredClone(message, { transfer }))
  }

  answer(index) {
    const message = this.posted[index]
    const result = runEvaluationJob(message.job)
    this.emit({ id: message.id, channel: message.channel, generation: message.generation, ok: true, result: structuredClone(result) })
  }

  supersede(index) {
    const message = this.posted[index]
    this.emit({ id: message.id, channel: message.channel, generation: message.generation, superseded: true })
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** @param {Promise<any>} promise */
function track(promise) {
  const state = { value: undefined, error: undefined, settled: false }
  promise.then(
    (value) => Object.assign(state, { value, settled: true }),
    (error) => Object.assign(state, { error, settled: true })
  )
  return state
}

describe('the overlaps request in the kernel worker', () => {
  /** @type {FakeWorker} */
  let fake
  beforeEach(() => {
    fake = new FakeWorker()
    setEvaluationWorkerFactory(() => /** @type {any} */ (fake))
  })
  afterEach(() => setEvaluationWorkerFactory(null))

  it('answers off the main thread with the same report overlapsOf gives here', async () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    const channel = createOverlapChannel('spec')
    const pending = channel.request(document, ['c1', 'c2'])
    expect(fake.posted).toHaveLength(1)
    expect(fake.posted[0].job.kind).toBe('overlaps')
    fake.answer(0)
    const report = await pending
    const here = overlapsOf(document, ['c1', 'c2'])
    expect(report.overlaps).toHaveLength(1)
    expect(report.overlaps[0].volumeMm3).toBeCloseTo(here.overlaps[0].volumeMm3, 6)
    expectBounds(report.overlaps[0].boundsMm, here.overlaps[0].boundsMm)
    expect(measurements.measureVolume(report.overlaps[0].geometry)).toBeCloseTo(500, 6)
    expect(report.pairs[0].a).toEqual({ id: 'c1', name: 'Cube 1' })
  })

  it('a superseded request rejects as cancelled and does not resolve late', async () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    const channel = createOverlapChannel('spec')
    const older = track(channel.request(document, ['c1', 'c2']))
    const newer = track(channel.request(document, ['c1', 'c2'], { includeHidden: true }))
    // The newer answer lands first; the older one arrives after it.
    fake.answer(1)
    await settle()
    fake.answer(0)
    await settle()
    expect(newer.value.overlaps).toHaveLength(1)
    expect(older.error).toBeInstanceOf(OverlapCancelledError)
    expect(older.error.cancelled).toBe(true)
    expect(older.value).toBeUndefined()
  })

  it('a request the worker dropped unrun rejects as cancelled', async () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    const channel = createOverlapChannel('spec')
    const older = track(channel.request(document, ['c1', 'c2']))
    const newer = track(channel.request(document, ['c1', 'c2']))
    fake.supersede(0)
    fake.answer(1)
    await settle()
    expect(older.error).toBeInstanceOf(OverlapCancelledError)
    expect(newer.value.overlaps).toHaveLength(1)
  })

  it('refuses a bad request on the main thread, before anything is posted', async () => {
    const document = cubes([0, 0, 0], [5, 0, 0])
    await expect(createOverlapChannel('spec').request(document, ['c1', 'c1'])).rejects.toThrow(/twice/)
    expect(fake.posted).toHaveLength(0)
  })
})

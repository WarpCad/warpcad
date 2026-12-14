// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — FakeWorker duck-types only the slice of `Worker` the client uses.
import { afterEach, describe, expect, it } from 'vitest'

import { LOCAL } from './__fixtures__/piScenes.js'
import { createDocument } from './document.js'
import { setEvaluationWorkerFactory } from './kernel/evaluationClient.js'
import { createGeometryCache, runEvaluationJob } from './kernel/evaluationJob.js'
import { boundsOf } from './kernel/group.js'
import { hitsBetween } from './kernel/overlap.js'
import { collisionLabel, createCollisionChannel, nearbyBodies, posedBoxInto } from './collision.js'

/**
 * `TODO/FIND-ui-178`: what a moving body runs into. Plain Node: the worker is a fake that runs the
 * real job, so nothing needs a `Worker` or a GPU.
 */

/** A column-major 4×4 that translates. */
const translation = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

/** 10 mm cubes, ids `c1`, `c2`, … */
function cubes(...centers) {
  const document = createDocument()
  centers.forEach((center, index) => {
    document.append({ id: `c${index + 1}`, op: 'primitive.cuboid', name: `Cube ${index + 1}`, params: { size: [10, 10, 10], center } }, LOCAL)
  })
  return document.bodies().map(({ id, name, geometry }) => ({ id, name, geometry }))
}

/** A Pi 5, and a small box standing clear of the far end of its Ethernet jack. */
function piAndBox() {
  const document = createDocument()
  document.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
  const pi = document.bodies()[0]
  const [min, max] = boundsOf(pi.geometry.parts.ethernet)
  document.append(
    { id: 'box', op: 'primitive.cuboid', name: 'Box', params: { size: [4, 6, 6], center: [max[0] + 20, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] } },
    LOCAL,
  )
  const [a, b] = document.bodies().map(({ id, name, geometry }) => ({ id, name, geometry }))
  return { pi: a, box: b }
}

describe('hitsBetween', () => {
  it('reports the other body where the posed body overlaps it, and nothing where it sits', () => {
    const [a, b] = cubes([0, 0, 0], [20, 0, 0])
    expect(hitsBetween([b], [a])).toEqual([])
    const hits = hitsBetween([b], [a], { poses: { c2: translation(-15, 0, 0) } })
    expect(hits).toHaveLength(1)
    expect(hits[0].a).toMatchObject({ id: 'c2', name: 'Cube 2' })
    expect(hits[0].b).toMatchObject({ id: 'c1', name: 'Cube 1' })
    expect(hits[0].volumeMm3).toBeCloseTo(500, 6)
    expect(hits[0].geometry).toBeUndefined()
  })

  it('returns the shared solid when asked for geometry', () => {
    const [a, b] = cubes([0, 0, 0], [5, 0, 0])
    const [hit] = hitsBetween([b], [a], { geometry: true })
    expect(boundsOf(hit.geometry)[0][0]).toBeCloseTo(0, 6)
    expect(boundsOf(hit.geometry)[1][0]).toBeCloseTo(5, 6)
  })

  it('a flush face is a touch, not a hit', () => {
    const [a, b] = cubes([0, 0, 0], [10, 0, 0])
    expect(hitsBetween([b], [a])).toEqual([])
    expect(hitsBetween([b], [a], { poses: { c2: translation(-0.005, 0, 0) } })).toEqual([])
  })

  it('names the part of a group, only among its drawn parts', () => {
    const { pi, box } = piAndBox()
    const hits = hitsBetween([box], [pi], { poses: { box: translation(-20, 0, 0) } })
    expect(hits.map((hit) => hit.b.part)).toEqual(['ethernet'])
    const without = pi.geometry.names.filter((name) => name !== 'ethernet').join(',')
    const hidden = hitsBetween([box], [{ ...pi, pieces: without }], { poses: { box: translation(-20, 0, 0) } })
    expect(hidden.map((hit) => hit.b.part)).not.toContain('ethernet')
  })

  it('never compares two moving bodies with each other', () => {
    const [a, b, c] = cubes([0, 0, 0], [5, 0, 0], [40, 0, 0])
    expect(hitsBetween([a, b], [c])).toEqual([])
  })
})

describe('the quick box check', () => {
  const box = [-5, -5, -5, 5, 5, 5]

  it('poses a box by its eight corners, into the array it is given', () => {
    const out = new Float64Array(6)
    expect(posedBoxInto(box, translation(10, 0, 0), out)).toBe(out)
    expect([...out]).toEqual([5, -5, -5, 15, 5, 5])
    const quarter = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    posedBoxInto([0, 0, 0, 10, 2, 1], quarter, out)
    expect([...out].map((value) => Math.round(value) + 0)).toEqual([-2, 0, 0, 0, 10, 1])
  })

  it('keeps only bodies whose box meets the moving one, a flush face not counting', () => {
    const others = [
      { id: 'near', box: [4, 0, 0, 14, 5, 5] },
      { id: 'flush', box: [5, 0, 0, 14, 5, 5] },
      { id: 'far', box: [40, 0, 0, 50, 5, 5] },
    ]
    expect(nearbyBodies([box], others, 7).map((body) => body.id)).toEqual(['near'])
  })

  it('applies the cap by nearness', () => {
    const others = Array.from({ length: 10 }, (_, index) => ({ id: `b${index}`, box: [-5 + (9 - index) * 0.5, -5, -5, 5 + (9 - index) * 0.5, 5, 5] }))
    expect(nearbyBodies([box], others, 3).map((body) => body.id)).toEqual(['b9', 'b8', 'b7'])
  })
})

describe('collisionLabel', () => {
  const hit = (name, part, volumeMm3) => ({ a: { id: 'm', name: 'Box' }, b: { id: name, name, ...(part ? { part } : {}) }, volumeMm3 })

  it('names each thing hit once, largest first, and counts the rest', () => {
    expect(collisionLabel([])).toBe('')
    expect(collisionLabel([hit('Pi', 'ethernet', 5)])).toBe('Hits Pi › ethernet')
    expect(collisionLabel([hit('Cube 2', undefined, 1), hit('Pi', 'usb', 9), hit('Pi', 'usb', 2)])).toBe('Hits Pi › usb and Cube 2')
    expect(collisionLabel([hit('A', undefined, 4), hit('B', undefined, 3), hit('C', undefined, 2), hit('D', undefined, 1)])).toBe('Hits A, B and 2 more')
  })
})

describe('the collision channel', () => {
  /** A worker that runs the real job with its own held geometry, answering on the next turn. */
  class FakeWorker {
    constructor() {
      this.listeners = { message: [], error: [] }
      this.posted = []
      this.held = createGeometryCache(24)
    }
    addEventListener(type, listener) {
      this.listeners[type]?.push(listener)
    }
    terminate() {}
    postMessage(message, transfer = []) {
      if (message.forget) return
      const copy = structuredClone(message, { transfer })
      this.posted.push(copy)
      queueMicrotask(() => {
        const result = structuredClone(runEvaluationJob(copy.job, undefined, this.held))
        for (const listener of this.listeners.message) listener({ data: { id: copy.id, channel: copy.channel, generation: copy.generation, ok: true, result } })
      })
    }
  }

  afterEach(() => setEvaluationWorkerFactory(null))

  const sent = (message) => [...message.job.moving, ...message.job.others].map((side) => side.geometry !== undefined)

  it('sends each body once, then only the pose, and again when the worker has lost it', async () => {
    const worker = new FakeWorker()
    setEvaluationWorkerFactory(() => worker)
    const channel = createCollisionChannel()
    const [a, b] = cubes([0, 0, 0], [20, 0, 0])
    const ask = (x) => channel.request({ moving: [b], others: [a], poses: { c2: translation(x, 0, 0) } })

    expect(await ask(-15)).toHaveLength(1)
    expect(await ask(0)).toEqual([])
    expect(worker.posted.map(sent)).toEqual([[true, true], [false, false]])

    worker.held.clear()
    expect(await ask(-15)).toHaveLength(1)
    expect(worker.posted.slice(2).map(sent)).toEqual([[false, false], [true, true]])
  })

  it('unpacks the exact solids', async () => {
    setEvaluationWorkerFactory(() => new FakeWorker())
    const channel = createCollisionChannel()
    const [a, b] = cubes([0, 0, 0], [5, 0, 0])
    const [hit] = await channel.request({ moving: [b], others: [a], geometry: true })
    expect(boundsOf(hit.geometry)[1][0]).toBeCloseTo(5, 6)
  })

  it('answers on this thread when there is no worker', async () => {
    const channel = createCollisionChannel()
    const [a, b] = cubes([0, 0, 0], [5, 0, 0])
    expect(await channel.request({ moving: [b], others: [a] })).toHaveLength(1)
  })
})

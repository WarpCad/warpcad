// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { combine } from './group.js'
import { evaluate, evaluateOp } from './index.js'
import { createGeometryCache, createLatestOnlyQueue, resultTransferables, runEvaluationJob } from './evaluationJob.js'
import { measureGeometry } from './measure.js'
import * as kernelBooleans from './retessellate.js'
import { packGeometry, transferablesOf, unpackGeometry } from './transport.js'

/**
 * The evaluation worker's job function (`TODO/core-029`), tested with no `Worker` at all.
 *
 * What runs inside `evaluation.worker.js` is exactly {@link runEvaluationJob}; the worker
 * file only owns the message protocol. So the property that matters — **the worker's
 * answer is identical to the main thread's** — is asserted here, against geometry that
 * really crossed the transport format, with `toEqual`/`toBe` rather than a tolerance.
 */

/** Real bodies of every kind the app places: a primitive, a boolean result, two composites. */
function realBodies() {
  const { byId } = evaluate([
    { id: 'cube', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [-95, 75, 20] } },
    { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } },
    { id: 'union', op: 'boolean.union', target: 'cyl', operands: ['cube'] },
  ])
  return [
    byId.get('cube'),
    byId.get('union'),
    evaluateOp('hardware.bolt', { spec: 'm10 hex', length: 30 }),
    evaluateOp('raspberrypi.bplus', {}),
  ].map((geometry) => /** @type {any} */ (geometry))
}

describe('runEvaluationJob — measure', () => {
  it('answers exactly what measureGeometry answers on the main thread, body for body', () => {
    const bodies = realBodies()
    const result = /** @type {any} */ (runEvaluationJob({
      kind: 'measure',
      bodies: structuredClone(bodies.map((geometry) => packGeometry(geometry))),
    }))
    expect(result.kind).toBe('measure')
    expect(result.measurements).toHaveLength(bodies.length)
    bodies.forEach((geometry, index) => {
      const expected = measureGeometry(geometry)
      const actual = result.measurements[index]
      expect(actual.error).toBeUndefined()
      expect(actual.volumeMm3).toBe(expected.volumeMm3)
      expect(actual.bounds).toEqual(expected.bounds)
    })
  })

  it('reports a body it cannot measure by index, and still measures the rest', () => {
    const cube = /** @type {any} */ (evaluateOp('primitive.cuboid', { size: [2, 2, 2] }))
    const result = /** @type {any} */ (runEvaluationJob({
      kind: 'measure',
      // A group with no visible parts: combine() refuses it, on either thread.
      bodies: [{ kind: 'group', name: 'empty', names: [], parts: {}, holes: [] }, packGeometry(cube)],
    }))
    expect(result.measurements[0].error).toMatch(/no pieces to combine/)
    expect(result.measurements[1].volumeMm3).toBeCloseTo(8, 9)
  })

  it('refuses a job kind it does not know, by name', () => {
    expect(() => runEvaluationJob(/** @type {any} */ ({ kind: 'teleport' }))).toThrow(/teleport/)
  })

  // TODO/core-079: a composite's volume needs its union, so the worker hands the union back
  // rather than throw it away — the main thread then never builds it for a cut.
  it('hands back the union it built for a composite, identical to the main thread\'s', () => {
    const pi = /** @type {any} */ (evaluateOp('raspberrypi.bplus', {}))
    const cube = /** @type {any} */ (evaluateOp('primitive.cuboid', { size: [2, 2, 2] }))
    const result = /** @type {any} */ (runEvaluationJob({
      kind: 'measure',
      // With planes, as the document store sends it: the Pi's parts are boolean results, and
      // their cached planes are what the main thread's own union would read.
      bodies: structuredClone([packGeometry(pi, { planes: true }), packGeometry(cube, { planes: true })]),
    }))
    const combined = unpackGeometry(structuredClone(result.measurements[0].combined))
    const expected = modeling.geometries.geom3.toPolygons(combine(pi))
    const actual = modeling.geometries.geom3.toPolygons(/** @type {any} */ (combined))
    expect(actual.map((polygon) => polygon.vertices)).toEqual(expected.map((polygon) => polygon.vertices))
    // Planes too: JSCAD reads a polygon's cached plane, and one recomputed from the corners
    // differs in the 13th digit — enough to move a later cut's vertices.
    expect(actual.map((polygon) => modeling.geometries.poly3.plane(polygon))).toEqual(
      expected.map((polygon) => modeling.geometries.poly3.plane(polygon)),
    )
    // A bare solid is its own union: nothing to hand back.
    expect(result.measurements[1].combined).toBeUndefined()
  })
})

describe('createLatestOnlyQueue — what the worker does with work that was superseded before it started', () => {
  it('keeps only the newest request per channel and hands back the one it dropped', () => {
    const queue = createLatestOnlyQueue()
    expect(queue.enqueue({ id: 1, channel: 'scene', generation: 1 })).toBeNull()
    const dropped = queue.enqueue({ id: 2, channel: 'scene', generation: 2 })
    expect(dropped?.id).toBe(1)
    expect(queue.take()?.id).toBe(2)
    expect(queue.take()).toBeUndefined()
  })

  it('never lets an older generation displace a newer one that is already queued', () => {
    const queue = createLatestOnlyQueue()
    queue.enqueue({ id: 5, channel: 'scene', generation: 5 })
    const dropped = queue.enqueue({ id: 4, channel: 'scene', generation: 4 })
    expect(dropped?.id).toBe(4)
    expect(queue.take()?.id).toBe(5)
  })

  it('keeps channels independent — a preview never cancels the live scene', () => {
    const queue = createLatestOnlyQueue()
    queue.enqueue({ id: 1, channel: 'scene', generation: 1 })
    expect(queue.enqueue({ id: 2, channel: 'preview', generation: 1 })).toBeNull()
    const taken = [queue.take()?.id, queue.take()?.id]
    expect(taken.sort()).toEqual([1, 2])
  })
})

describe('runEvaluationJob — build (TODO/sketch-001: the sketch editor’s preview)', () => {
  const params = {
    center: [0, 0, 0],
    slices: [{ id: 's1', zMm: 0, profiles: [{ id: 'p', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 10 }] }],
    extrusion: { method: 'linear', heightMm: 5, twistDeg: 0, twistSteps: 1 },
  }

  it('builds one op off the main thread and hands back packed geometry the main thread can read', async () => {
    const { unpackGeometry } = await import('./transport.js')
    const result = /** @type {any} */ (runEvaluationJob({ kind: 'build', op: 'primitive.sketch', params: structuredClone(params), resolution: 'normal' }))
    expect(result.kind).toBe('build')
    expect(result.error).toBeUndefined()
    const geometry = unpackGeometry(/** @type {any} */ (result.geometry))
    const expected = evaluateOp('primitive.sketch', params, { policy: (await import('./index.js')).policyFor('normal') })
    expect(measureGeometry(/** @type {any} */ (geometry)).volumeMm3).toBeCloseTo(
      measureGeometry(/** @type {any} */ (expected)).volumeMm3,
      9,
    )
  })

  it('answers a build the kernel refuses with its reason instead of throwing', () => {
    const result = /** @type {any} */ (runEvaluationJob({
      kind: 'build',
      op: 'primitive.sketch',
      params: { ...params, slices: [{ id: 's1', zMm: 0, profiles: [] }] },
      resolution: 'normal',
    }))
    expect(result.geometry).toBeUndefined()
    expect(result.error).toMatch(/closed solid outline/)
  })
})

describe('runEvaluationJob — build says which Twists a Loft could not follow (TODO/ui-230)', () => {
  const rect = (/** @type {string} */ id, /** @type {number} */ widthMm, /** @type {number} */ heightMm) => ({ id, kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm, heightMm })
  const slice = (/** @type {string} */ id, /** @type {number} */ zMm, /** @type {number} */ rotateDeg) => ({ id, zMm, profiles: [rect(`p-${id}`, zMm < 6 ? 20 : 16, zMm < 6 ? 10 : 6)], ...(rotateDeg ? { rotateDeg } : {}) })
  const build = (/** @type {object[]} */ slices) =>
    /** @type {any} */ (
      runEvaluationJob({ kind: 'build', op: 'primitive.sketch', params: { center: [0, 0, 0], slices, extrusion: { method: 'loft' } }, resolution: 'normal' })
    )

  it('names the two slices of a pair past the limit, lower by height first', () => {
    const result = build([slice('s2', 6, 150), slice('s1', 0, 0)])
    expect(result.error).toBeUndefined()
    expect(result.unfollowedTwists).toEqual([{ lowerId: 's1', upperId: 's2' }])
  })

  it('says nothing under the limit, or once a slice in between carries half the Twist', () => {
    expect(build([slice('s1', 0, 0), slice('s2', 6, 90)]).unfollowedTwists).toBeUndefined()
    expect(build([slice('s1', 0, 0), slice('s2', 6, 150), slice('s3', 3, 75)]).unfollowedTwists).toBeUndefined()
  })
})

describe('runEvaluationJob splitFace (TODO/ui-067)', () => {
  it('answers what previewSplitFace answers, for geometry that crossed the transport format', async () => {
    const modeling = (await import('@jscad/modeling')).default
    const { previewSplitFace } = await import('./split.js')
    const body = modeling.primitives.cuboid({ size: [300, 40, 20], center: [150, 0, 0] })
    const params = { axis: 'x', offsetMm: 150, seed: 'pins', placements: [{ kind: 'pins', uMm: 0, vMm: 0, sizeMm: 3 }] }
    const result = /** @type {any} */ (runEvaluationJob({ kind: 'splitFace', body: packGeometry(body), params }))
    expect(result.kind).toBe('splitFace')
    expect(result.face).toEqual(previewSplitFace(body, /** @type {any} */ (params)))
  })

  it('answers a refused cut with its reason instead of throwing', async () => {
    const modeling = (await import('@jscad/modeling')).default
    const body = modeling.primitives.cuboid({ size: [300, 40, 20], center: [150, 0, 0] })
    const result = /** @type {any} */ (
      runEvaluationJob({ kind: 'splitFace', body: packGeometry(body), params: { axis: 'x', offsetMm: 999 } })
    )
    expect(result.face).toBeUndefined()
    expect(result.error).toMatch(/outside the body/)
  })
})

describe('runEvaluationJob — boolean (TODO/core-079: a whole multi-part model as the cutter)', () => {
  const PLATE = { id: 'plate', op: 'primitive.cuboid', params: { size: [90, 60, 6], center: [30, 25, 0] } }

  /**
   * The plate cut by the Pi on this thread — the fold's own path, the answer to match.
   *
   * @param {string | { id: string, pieces: string }} cutter
   */
  function cutHere(cutter) {
    const { byId } = evaluate([PLATE, { id: 'pi', op: 'raspberrypi.bplus', params: {} }, { id: 'cut', op: 'boolean.subtract', target: 'plate', operands: [cutter] }])
    return /** @type {any} */ (byId.get('cut'))
  }

  it('cuts in the worker exactly what the fold cuts here, union of the composite included', () => {
    const plate = /** @type {any} */ (evaluateOp(PLATE.op, PLATE.params))
    const pi = /** @type {any} */ (evaluateOp('raspberrypi.bplus', {}))
    const result = /** @type {any} */ (runEvaluationJob(structuredClone({
      kind: 'boolean',
      op: 'boolean.subtract',
      operands: [packGeometry(plate, { planes: true }), packGeometry(pi, { planes: true })],
      pieces: [undefined, undefined],
    })))
    expect(result.kind).toBe('boolean')
    expect(result.error).toBeUndefined()
    const cut = /** @type {any} */ (unpackGeometry(structuredClone(result.geometry)))
    const expected = cutHere('pi')
    const { geom3 } = modeling.geometries
    expect(geom3.toPolygons(cut).map((polygon) => polygon.vertices)).toEqual(geom3.toPolygons(expected).map((polygon) => polygon.vertices))
    expect(modeling.measurements.measureVolume(cut)).toBeCloseTo(modeling.measurements.measureVolume(expected), 9)
  })

  it('honours a pieces address, and reports a bad one as the kernel words it', () => {
    const plate = /** @type {any} */ (evaluateOp(PLATE.op, PLATE.params))
    const pi = /** @type {any} */ (evaluateOp('raspberrypi.bplus', {}))
    const part = /** @type {string} */ (Object.keys(pi.parts).find((name) => pi.names.includes(name)))
    /** @param {string} pieces */
    const job = (pieces) => /** @type {any} */ (structuredClone({
      kind: 'boolean',
      op: 'boolean.subtract',
      operands: [packGeometry(plate, { planes: true }), packGeometry(pi, { planes: true })],
      pieces: [undefined, pieces],
    }))
    const one = /** @type {any} */ (runEvaluationJob(job(part)))
    const expected = cutHere({ id: 'pi', pieces: part })
    expect(modeling.measurements.measureVolume(/** @type {any} */ (unpackGeometry(one.geometry)))).toBeCloseTo(modeling.measurements.measureVolume(expected), 9)
    const bad = /** @type {any} */ (runEvaluationJob(job('nope')))
    expect(bad.geometry).toBeUndefined()
    expect(bad.error).toMatch(/no part named "nope"/)
  })

  it('refuses an op that is not a boolean', () => {
    const cube = packGeometry(/** @type {any} */ (evaluateOp('primitive.cuboid', { size: [2, 2, 2] })))
    const result = /** @type {any} */ (runEvaluationJob({ kind: 'boolean', op: 'transform.translate', operands: [cube], pieces: [undefined] }))
    expect(result.error).toMatch(/not a boolean/)
  })
})

describe('runEvaluationJob — the worker-side geometry cache (TODO/core-086)', () => {
  const PLATE = { op: 'primitive.cuboid', params: { size: [90, 60, 6], center: [30, 25, 0] } }

  /** @returns {{ plate: any, pi: any }} */
  function operands() {
    return { plate: evaluateOp(PLATE.op, PLATE.params), pi: evaluateOp('raspberrypi.bplus', {}) }
  }

  /** @param {any} job @param {any} [cache] */
  const run = (job, cache) => /** @type {any} */ (runEvaluationJob(structuredClone(job), cache))

  /** @param {any} result */
  const polygonsOf = (result) => modeling.geometries.geom3.toPolygons(/** @type {any} */ (unpackGeometry(structuredClone(result.geometry)))).map((polygon) => polygon.vertices)

  it('a hit: an operand the worker already holds is named, not sent, and the cut is the same', () => {
    const { plate, pi } = operands()
    const cache = createGeometryCache()
    const sent = run({ kind: 'boolean', op: 'boolean.subtract', operands: [packGeometry(plate, { planes: true }), packGeometry(pi, { planes: true })], pieces: [undefined, undefined], keys: ['plate', 'pi'] }, cache)
    expect(sent.error).toBeUndefined()
    const named = run({ kind: 'boolean', op: 'boolean.subtract', operands: [{ cached: 'plate' }, { cached: 'pi' }], pieces: [undefined, undefined] }, cache)
    expect(named.missing).toBeUndefined()
    expect(named.error).toBeUndefined()
    expect(polygonsOf(named)).toEqual(polygonsOf(sent))
  })

  it('a measure job leaves its bodies in the cache, so the cut reuses the composite union it already built', () => {
    const { plate, pi } = operands()
    const cache = createGeometryCache()
    run({ kind: 'measure', bodies: [packGeometry(pi, { planes: true })], keys: ['pi'] }, cache)
    const union = vi.spyOn(kernelBooleans, 'union')
    try {
      const cut = run({ kind: 'boolean', op: 'boolean.subtract', operands: [packGeometry(plate, { planes: true }), { cached: 'pi' }], pieces: [undefined, undefined] }, cache)
      expect(cut.error).toBeUndefined()
      expect(union).not.toHaveBeenCalled()
      const here = /** @type {any} */ (evaluate([{ id: 'plate', op: PLATE.op, params: PLATE.params }, { id: 'pi', op: 'raspberrypi.bplus', params: {} }, { id: 'cut', op: 'boolean.subtract', target: 'plate', operands: ['pi'] }]).byId.get('cut'))
      expect(polygonsOf(cut)).toEqual(modeling.geometries.geom3.toPolygons(here).map((polygon) => polygon.vertices))
    } finally {
      union.mockRestore()
    }
  })

  it('a miss: an operand the worker does not hold comes back as missing, by key, and nothing is built', () => {
    const { plate } = operands()
    const cache = createGeometryCache()
    const result = run({ kind: 'boolean', op: 'boolean.subtract', operands: [packGeometry(plate, { planes: true }), { cached: 'gone' }], pieces: [undefined, undefined] }, cache)
    expect(result.missing).toEqual(['gone'])
    expect(result.geometry).toBeUndefined()
    expect(result.error).toBeUndefined()
  })

  it('with no cache at all (the main-thread fallback) a named operand is missing, never an error', () => {
    const result = run({ kind: 'boolean', op: 'boolean.subtract', operands: [{ cached: 'a' }, { cached: 'b' }], pieces: [undefined, undefined] })
    expect(result.missing).toEqual(['a', 'b'])
  })

  it('forgets the least recently used entry past its limit, and a hit counts as use', () => {
    const cache = createGeometryCache(2)
    const cube = packGeometry(/** @type {any} */ (evaluateOp('primitive.cuboid', { size: [2, 2, 2] })))
    const store = (/** @type {string} */ key) => run({ kind: 'measure', bodies: [cube], keys: [key] }, cache)
    store('a')
    store('b')
    expect(cache.get('a')).toBeDefined() // a is now the most recent
    store('c')
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBeDefined()
    expect(cache.get('c')).toBeDefined()
    cache.clear()
    expect(cache.get('a')).toBeUndefined()
  })
})

describe('resultTransferables — what the worker hands back instead of cloning (TODO/core-085)', () => {
  it("lists a boolean result's buffers, and a transferred copy still unpacks to the same cut", () => {
    const plate = /** @type {any} */ (evaluateOp('primitive.cuboid', { size: [60, 40, 4], center: [0, 0, 2] }))
    const pi = /** @type {any} */ (evaluateOp('raspberrypi.bplus', {}))
    const result = /** @type {any} */ (runEvaluationJob({
      kind: 'boolean',
      op: 'boolean.subtract',
      operands: [packGeometry(plate, { planes: true }), packGeometry(pi, { planes: true })],
      pieces: [undefined, undefined],
    }))
    const transfer = resultTransferables(result)
    expect(transfer).toEqual(transferablesOf(result.geometry))
    expect(transfer.length).toBeGreaterThan(0)
    const before = modeling.measurements.measureVolume(/** @type {any} */ (unpackGeometry(result.geometry)))
    const moved = structuredClone(result, { transfer })
    expect(modeling.measurements.measureVolume(/** @type {any} */ (unpackGeometry(moved.geometry)))).toBe(before)
  })

  it("lists a measure result's composite unions and a build's geometry; a split preview has none", () => {
    const measured = /** @type {any} */ (runEvaluationJob({ kind: 'measure', bodies: realBodies().map((geometry) => packGeometry(geometry, { planes: true })) }))
    const unions = measured.measurements.filter((/** @type {any} */ entry) => entry.combined !== undefined)
    expect(unions.length).toBeGreaterThan(0)
    expect(resultTransferables(measured)).toEqual(transferablesOf(unions.map((/** @type {any} */ entry) => entry.combined)))
    const built = /** @type {any} */ (runEvaluationJob({ kind: 'build', op: 'primitive.cuboid', params: { size: [2, 2, 2] }, resolution: 'normal' }))
    expect(resultTransferables(built)).toEqual(transferablesOf(built.geometry))
    expect(resultTransferables({ kind: 'splitFace', error: 'no' })).toEqual([])
  })
})

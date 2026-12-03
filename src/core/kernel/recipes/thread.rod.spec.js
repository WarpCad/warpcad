// SPDX-License-Identifier: AGPL-3.0-or-later
// `thread.rod` (TODO/core-074): a true external helical thread — the transverse section twisted
// once per lead and walled ring to ring (`profile.thread`), no boolean. Also the native op's
// own refusals, its manifold check, and the cost (facets and eval time) the task states.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { THREAD_PROFILES, ThreadParameterError, threadDimensions } from '../../thread/profile.js'
import { exportSolidsOf, isGroup } from '../group.js'
import { evaluateOp, expand } from '../index.js'
import { registry } from '../registry.js'
import { ThreadManifoldError, assertClosedThread } from '../thread.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'
import { THREAD_PARAMS } from './thread.common.js'

// Heavy kernel work: slow-but-correct under full-suite load, so a file-level budget (TODO/testing-004).
vi.setConfig({ testTimeout: 30_000 })

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @param {Record<string, unknown>} params
 * @returns {Geom3}
 */
function rodOf(params) {
  const value = evaluateOp('thread.rod', params)
  if (!isGroup(value)) throw new Error('expected a Group')
  expect(Object.keys(value.parts)).toEqual(['rod'])
  return /** @type {Geom3} */ (value.parts.rod)
}

/**
 * Open edges in what an export writes: the export's own solids, after its T-junction repair.
 *
 * @param {unknown} value
 */
function exportedOpenEdges(value) {
  let open = 0
  for (const { solid } of exportSolidsOf(/** @type {any} */ (value))) open += openEdgesOf(makeWatertight(solid)).openEdges
  return open
}

/**
 * @param {() => unknown} fn
 * @returns {Error & { param?: string, code?: string }}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {Error} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

/** @param {Geom3} solid */
function maxRadiusOf(solid) {
  let best = 0
  for (const polygon of geometries.geom3.toPolygons(solid)) for (const v of polygon.vertices) best = Math.max(best, Math.hypot(v[0], v[1]))
  return best
}

/** @param {Geom3} solid */
function minRadiusOf(solid) {
  let best = Number.POSITIVE_INFINITY
  for (const polygon of geometries.geom3.toPolygons(solid)) for (const v of polygon.vertices) best = Math.min(best, Math.hypot(v[0], v[1]))
  return best
}

describe('registration', () => {
  it('registers every thread recipe as a composite that creates from nothing, with a Library row (TODO/ui-080)', () => {
    for (const op of ['thread.rod', 'thread.hole', 'thread.nut', 'thread.pair']) {
      expect(registry[/** @type {keyof typeof registry} */ (op)], op).toMatchObject({ kind: 'composite', operandCount: 0 })
      expect(registry[/** @type {keyof typeof registry} */ (op)].ui, op).toBeDefined()
    }
  })

  it('builds them with one native op, profile.thread, that is no catalogue row either', () => {
    expect(registry['profile.thread']).toMatchObject({ kind: 'native', operandCount: 0 })
    expect(registry['profile.thread'].ui).toBeUndefined()
  })

  it('expands to one named profile.thread record with every value resolved', () => {
    const records = expand('thread.rod', { size: 'm6', lengthMm: 10 })
    expect(records).toEqual([
      {
        id: 'rod',
        op: 'profile.thread',
        name: 'rod',
        params: {
          side: 'external',
          majorDiameterMm: 6,
          pitchMm: 1,
          lengthMm: 10,
          starts: 1,
          hand: 'right',
          profile: 'iso',
          clearanceMm: threadDimensions({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 10 }).clearanceMm,
          chamferMm: 0,
          segmentsPerTurn: threadDimensions({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 10 }).segmentsPerTurn,
        },
      },
    ])
  })

  it('names its params', () => {
    expect(THREAD_PARAMS).toEqual([
      'size',
      'series',
      'majorDiameterMm',
      'pitchMm',
      'lengthMm',
      'starts',
      'hand',
      'profile',
      'clearanceMm',
      'chamferMm',
      'segmentsPerTurn',
    ])
  })
})

describe('standard sizes come from the pitch table; a custom pitch wins', () => {
  it('M5 is 5 mm × 0.8 coarse, 0.5 fine', () => {
    expect(expand('thread.rod', { size: 'M5', lengthMm: 8 })[0].params).toMatchObject({ majorDiameterMm: 5, pitchMm: 0.8 })
    expect(expand('thread.rod', { size: 'm5', series: 'fine', lengthMm: 8 })[0].params).toMatchObject({ pitchMm: 0.5 })
  })

  it('1/4-20 UNC and 28 UNF', () => {
    expect(expand('thread.rod', { size: '1/4', lengthMm: 8 })[0].params).toMatchObject({ majorDiameterMm: 6.35, pitchMm: 25.4 / 20 })
    expect(/** @type {number} */ (expand('thread.rod', { size: '1/4', series: 'fine', lengthMm: 8 })[0].params?.pitchMm)).toBeCloseTo(25.4 / 28, 12)
  })

  it('an explicit pitchMm or majorDiameterMm overrides the table', () => {
    expect(expand('thread.rod', { size: 'm8', pitchMm: 2, lengthMm: 8 })[0].params).toMatchObject({ majorDiameterMm: 8, pitchMm: 2 })
    expect(expand('thread.rod', { size: 'm8', majorDiameterMm: 7.8, lengthMm: 8 })[0].params).toMatchObject({ majorDiameterMm: 7.8, pitchMm: 1.25 })
  })

  it('needs either a size or both diameter and pitch', () => {
    expect(errorOf(() => expand('thread.rod', { lengthMm: 8, majorDiameterMm: 6 })).message).toMatch(/pitchMm/)
    expect(errorOf(() => expand('thread.rod', { size: 'm9', lengthMm: 8 })).message).toMatch(/m9/)
    expect(errorOf(() => expand('thread.rod', { size: '#0', series: 'coarse', lengthMm: 8 })).message).toMatch(/coarse/)
    expect(errorOf(() => expand('thread.rod', { size: 'm6', series: 'extra-fine', lengthMm: 8 })).message).toMatch(/series/)
  })

  it('refuses an unknown param by name', () => {
    const error = errorOf(() => expand('thread.rod', { size: 'm6', lengthMm: 8, length: 9 }))
    expect(error).toBeInstanceOf(ThreadParameterError)
    expect(error.param).toBe('length')
  })
})

describe('thread.rod — the solid', () => {
  it('M6 × 10: lengthMm tall, centred, major diameter out, minor diameter in', () => {
    const rod = rodOf({ size: 'm6', lengthMm: 10 })
    const [min, max] = measurements.measureBoundingBox(rod)
    expect(max[2] - min[2]).toBeCloseTo(10, 9)
    expect(min[2]).toBeCloseTo(-5, 9)
    expect(max[0]).toBeCloseTo(3, 9)
    expect(maxRadiusOf(rod)).toBeCloseTo(3, 9)
    expect(minRadiusOf(rod)).toBeCloseTo((6 - 1.082532) / 2, 5)
  })

  it('its volume lies between the minor and major cylinders, about where the profile puts it', () => {
    // At 48 a turn: the default M6's 32 (core-100) is 2.3 % under this reference, its facets'
    // share, which this check of the profile's shape does not mean to measure.
    const rod = rodOf({ size: 'm6', lengthMm: 10, segmentsPerTurn: 48 })
    const dims = threadDimensions({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 10 })
    const volume = measurements.measureVolume(rod)
    const minor = Math.PI * (dims.minorDiameterMm / 2) ** 2 * 10
    const major = Math.PI * 9 * 10
    expect(volume).toBeGreaterThan(minor)
    expect(volume).toBeLessThan(major)
    // The tooth's cross-section is a trapezoid: (crest + root-width) / 2 × depth per pitch.
    const toothArea = ((dims.crestFlatMm + (1 - dims.rootFlatMm)) / 2) * dims.depthMm
    const rMid = (dims.majorDiameterMm + dims.minorDiameterMm) / 4
    // Pappus with the tooth's mid-depth radius, within 2 % (faceting and the centroid offset).
    expect(Math.abs(volume / (minor + 2 * Math.PI * rMid * toothArea * 10) - 1)).toBeLessThan(0.02)
  })

  it('a chamfer narrows both ends to major − chamfer', () => {
    const rod = rodOf({ size: 'm6', lengthMm: 10, chamferMm: 0.5 })
    let topMax = 0
    let bottomMax = 0
    for (const polygon of geometries.geom3.toPolygons(rod)) {
      for (const v of polygon.vertices) {
        if (Math.abs(v[2] - 5) < 1e-9) topMax = Math.max(topMax, Math.hypot(v[0], v[1]))
        if (Math.abs(v[2] + 5) < 1e-9) bottomMax = Math.max(bottomMax, Math.hypot(v[0], v[1]))
      }
    }
    expect(topMax).toBeCloseTo(2.5, 9)
    expect(bottomMax).toBeCloseTo(2.5, 9)
    expect(maxRadiusOf(rod)).toBeCloseTo(3, 9)
  })
})

describe('manifold: every profile × hand × side closes, as the export writes it', () => {
  const sides = /** @type {const} */ (['thread.rod', 'thread.hole'])
  for (const op of sides) {
    for (const profile of THREAD_PROFILES) {
      for (const hand of ['right', 'left']) {
        for (const starts of [1, 3]) {
          it(`${op} ${profile} ${hand}-hand, ${starts} start${starts > 1 ? 's' : ''}, plain and chamfered: 0 open edges`, () => {
            for (const chamferMm of [0, 0.4]) {
              const value = evaluateOp(op, { majorDiameterMm: 10, pitchMm: 1.5, lengthMm: 6, profile, hand, starts, chamferMm, segmentsPerTurn: 32 })
              expect(exportedOpenEdges(value), `chamfer ${chamferMm}`).toBe(0)
            }
          })
        }
      }
    }
  }
})

describe('every profile × hand × side closes at the standard sizes, full length (Library-like settings)', () => {
  // Regression: an M20 × 40 internal buttress was refused by the manifold check (384 open edges:
  // two section points inside the weld radius). Every size here at the default resolution.
  for (const size of ['m4', 'm6', 'm10', 'm16', 'm20']) {
    it(`${size}: rod, hole and nut, every profile and hand, 0 open edges as exported`, () => {
      const d = Number(size.slice(1))
      for (const profile of THREAD_PROFILES) {
        for (const hand of ['right', 'left']) {
          for (const op of ['thread.rod', 'thread.hole', 'thread.nut']) {
            const params = { size, lengthMm: 2 * d, profile, hand, ...(op === 'thread.nut' ? { widthMm: 2 * d } : {}) }
            expect(exportedOpenEdges(evaluateOp(op, params)), `${op} ${profile} ${hand}`).toBe(0)
          }
        }
      }
    }, 120_000)
  }
})

describe('degenerate cases', () => {
  it('a pitch longer than the part builds closed, lengthMm long', () => {
    const value = evaluateOp('thread.rod', { majorDiameterMm: 20, pitchMm: 3, lengthMm: 2 })
    const rod = /** @type {Geom3} */ (/** @type {any} */ (value).parts.rod)
    const [min, max] = measurements.measureBoundingBox(rod)
    expect(max[2] - min[2]).toBeCloseTo(2, 9)
    expect(exportedOpenEdges(value)).toBe(0)
  })

  it('a part shorter than one turn of a 3-start lead builds closed', () => {
    const value = evaluateOp('thread.rod', { majorDiameterMm: 12, pitchMm: 1.75, starts: 3, lengthMm: 4 })
    expect(exportedOpenEdges(value)).toBe(0)
  })

  it('a minor diameter that would not be positive is refused with a message', () => {
    const error = errorOf(() => evaluateOp('thread.rod', { majorDiameterMm: 3, pitchMm: 3, lengthMm: 10 }))
    expect(error).toBeInstanceOf(ThreadParameterError)
    expect(error.message).toMatch(/^thread\.rod: .*minor diameter/)
  })

  it('a segmentsPerTurn too low is refused before anything is built', () => {
    const error = errorOf(() => evaluateOp('thread.rod', { size: 'm6', lengthMm: 10, segmentsPerTurn: 4 }))
    expect(error.param).toBe('segmentsPerTurn')
  })

  it('profile.thread refuses hand-written params the recipes would never emit', () => {
    expect(errorOf(() => evaluateOp('profile.thread', { side: 'sideways', majorDiameterMm: 6, pitchMm: 1, lengthMm: 4 })).message).toMatch(/side/)
    expect(errorOf(() => evaluateOp('profile.thread', { side: 'external', majorDiameterMm: 6, pitchMm: 1, lengthMm: 4, outer: { shape: 'hex', widthMm: 10 } })).message).toMatch(/outer/)
  })
})

describe('the manifold check returns a structured error, not a bad mesh', () => {
  it('passes a closed thread', () => {
    const rod = rodOf({ size: 'm6', lengthMm: 4 })
    expect(() => assertClosedThread(rod, 'thread.rod')).not.toThrow()
  })

  it('refuses a thread with a face missing: code, count and where', () => {
    const rod = rodOf({ size: 'm6', lengthMm: 4 })
    const holed = geometries.geom3.create(geometries.geom3.toPolygons(rod).slice(1))
    const error = /** @type {ThreadManifoldError} */ (errorOf(() => assertClosedThread(holed, 'thread.rod')))
    expect(error).toBeInstanceOf(ThreadManifoldError)
    expect(error.code).toBe('thread/not-manifold')
    expect(error.openEdges).toBeGreaterThan(0)
    expect(error.where.length).toBeGreaterThan(0)
    expect(error.message).toMatch(/^thread\.rod: /)
  })
})

describe('cost: facets at the default segmentsPerTurn, and the eval budget', () => {
  /**
   * The fastest of three folds, ms — the first warms the JIT; the minimum is the least noisy
   * figure on a loaded machine.
   *
   * @param {Record<string, unknown>} params
   */
  function timeOf(params) {
    let best = Number.POSITIVE_INFINITY
    /** @type {Geom3 | undefined} */
    let rod
    for (let i = 0; i < 3; i++) {
      const started = performance.now()
      rod = rodOf(params)
      best = Math.min(best, performance.now() - started)
    }
    return { ms: best, facets: geometries.geom3.toPolygons(/** @type {Geom3} */ (rod)).length }
  }

  // The budget the task names: M6×10 under 150 ms and M20×40 under 1 s, fold included. The
  // measured figures are in `../thread.js`'s module doc.
  it('M6 × 10 folds in under 150 ms', () => {
    const { ms, facets } = timeOf({ size: 'm6', lengthMm: 10 })
    expect(facets).toBeGreaterThan(10_000)
    expect(facets).toBeLessThan(60_000)
    expect(ms).toBeLessThan(150)
  })

  it('M20 × 40 folds in under 1 s', () => {
    const { ms, facets } = timeOf({ size: 'm20', lengthMm: 40 })
    expect(facets).toBeLessThan(150_000)
    expect(ms).toBeLessThan(1_000)
  })
})

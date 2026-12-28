// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — FakeWorker duck-types only the slice of `Worker` the client uses. The code under
// test is typechecked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { LOCAL } from './__fixtures__/piScenes.js'
import { createDocument } from './document.js'
import { bodyPolygonsOf, featureEdgesOf } from './hinge/edges.js'
import { setEvaluationWorkerFactory } from './kernel/evaluationClient.js'
import { runEvaluationJob } from './kernel/evaluationJob.js'
import * as kernelBooleans from './kernel/retessellate.js'
import { overlapsOf } from './overlap.js'
import { TiltCancelledError, checkTiltAngle, checkTiltAngleSync, prepareTilt, prepareTiltSync, releaseTiltSync, sweepTilt, tiltPose } from './tilt.js'

/**
 * `TODO/FIND-core-114`: tilt a body about one of its edges, check it fast at any angle, and find
 * the angles where it hits. Plain Node; where the kernel worker matters, a fake that runs the real
 * job stands in for it, so the boundary is mocked and nothing needs a `Worker`.
 */

/** Angles, degrees: the sweep bisects interval ends to 0.01°. */
const ANGLE_TOLERANCE_DEG = 0.01

/** A cuboid record from its min and max corners. */
function cuboid(id, name, min, max) {
  return {
    id,
    op: 'primitive.cuboid',
    name,
    params: { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] },
  }
}

/** @param {number[]} m A column-major 4×4. @param {number[]} p @returns {number[]} */
const apply = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
]

/** @param {number[]} actual @param {number[]} expected */
function expectPoint(actual, expected) {
  for (let axis = 0; axis < 3; axis += 1) expect(actual[axis]).toBeCloseTo(expected[axis], 9)
}

/** The part names a check reports hit, sorted. */
const hitNames = (check) => check.hits.map((hit) => hit.part ?? hit.name).sort()

describe('tiltPose', () => {
  const plusX = { fromMm: [0, 0, 0], toMm: [1, 0, 0] }

  it('at 0° is the identity, written into the matrix it is given', () => {
    const out = new Array(16).fill(7)
    const returned = tiltPose({ fromMm: [3, -2, 5], toMm: [4, 6, -1] }, 0, out)
    expect(returned).toBe(out)
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    for (let i = 0; i < 16; i += 1) expect(out[i]).toBeCloseTo(identity[i], 9)
  })

  it('at 90° about a +X edge through the origin maps +Y to +Z (anticlockwise looking from toMm back to fromMm)', () => {
    const out = new Float64Array(16)
    tiltPose(plusX, 90, out)
    expectPoint(apply(out, [0, 1, 0]), [0, 0, 1])
    expectPoint(apply(out, [0, 0, 1]), [0, -1, 0])
    expectPoint(apply(out, [5, 0, 0]), [5, 0, 0])
  })

  it('an edge given end-to-start turns the other way', () => {
    const out = new Float64Array(16)
    tiltPose({ fromMm: [1, 0, 0], toMm: [0, 0, 0] }, 90, out)
    expectPoint(apply(out, [0, 1, 0]), [0, 0, -1])
  })

  it('turns about the edge line, not the origin', () => {
    const out = new Float64Array(16)
    // A +X edge through (0, 10, 10): the point (2, 11, 10) is 1 mm out along +Y from it.
    tiltPose({ fromMm: [0, 10, 10], toMm: [7, 10, 10] }, 90, out)
    expectPoint(apply(out, [2, 11, 10]), [2, 10, 11])
    expectPoint(apply(out, [3, 10, 10]), [3, 10, 10])
  })

  it('refuses a zero-length edge', () => {
    expect(() => tiltPose({ fromMm: [1, 2, 3], toMm: [1, 2, 3] }, 10, new Float64Array(16))).toThrow(/edge/)
  })
})

/**
 * The owner's case, simplified to blocks: a Raspberry Pi 5 at the origin, and a Pi case over it
 * that is put on by tilting it in about its far bottom edge. Section through the case (X right,
 * Z up), every block spanning y −10…66 unless given:
 *
 * ```
 *    z 22 ┌──────────────────── lid ─────────────────────┐
 *    z 20 │ ┌──────────────────────────────────────────┐ │
 *         │ │                         ┌──ethernet──┐clr │ │  ethernet x 66.5…88, z 1.32…14.82
 *         │ │ ═══════════ board ══════╧════════════╛   │ │  clearance-ethernet x 88…93
 *    z −5 │ │                                    ┌─post─┤ │  post x 86…94, y 4…16, z −8…−5
 *    z −8 ◉─┘                                    └──────┴─┘
 *      x −14 −12                                86     94 96
 * ```
 *
 * The far wall is x −14…−12 and the near wall x 94…96, both from z −8 (below the board) to the lid.
 * The post is the screw mount under the jack's overhang (the jack stands 3 mm past the board's
 * x = 85 edge; the post stays 0.6 mm clear of that edge as it rises). The hinge ◉ is the far wall's outer bottom edge, x −14, z −8, run along −Y so a
 * positive angle lifts the near end. Seated (0°) nothing touches the Pi: the post is 6.32 mm under
 * the jack and the near wall 1 mm past the jack's clearance zone.
 *
 * ## The angles, by hand
 *
 * Work in the hinge's section, relative to the hinge (so the jack is X 80.5…102, Z 9.32…22.82 and
 * the clearance zone X 102…107, Z 9.32…22.82; the post is x 100…108, z 0…3 and the near wall
 * x 108…110, z 0…30). Lifting by θ takes the case's (x, z) to (x cos θ − z sin θ, x sin θ + z cos θ).
 *
 * - **ethernet, in.** The jack's lowest outer corner (102, 9.32) meets the post's top face (z = 3)
 *   first, seen from the case: −102 sin θ + 9.32 cos θ = 3, so θ = atan2(9.32, 102) −
 *   asin(3 / 102.425) = 5.2209° − 1.6784° = **3.5423°**.
 * - **ethernet, out.** The post's lowest inner corner (100, 0) clears the jack's top: 100 sin θ =
 *   22.82, θ = **13.1911°**. The near wall never reaches the jack: its top corner (102, 22.82) is
 *   104.5 mm from the hinge, inside the wall's 108.
 * - **clearance-ethernet, in.** The zone's top outer corner (107, 22.82) meets the near wall's
 *   inner face (x = 108): 107 cos θ + 22.82 sin θ = 108, θ = 12.0388° − acos(108 / 109.406) =
 *   **2.8425°**.
 * - **clearance-ethernet, out.** The zone's top inner corner (102, 22.82) leaves the post's bottom
 *   face: tan θ = 22.82 / 102, θ = **12.6109°** (the wall's corner left earlier, at 12.198°).
 *
 * Each is where the solids first or last **touch**. A hit is an overlap at least 0.01 mm thick
 * (`core-111`'s flush rule, read as 2V/A). Each contact is a right-angled corner crossing a face
 * that is turned θ to it, so the shared section is a right triangle of depth δ and its thickness is
 * δ / (1 + sin θ + cos θ): δ must reach 0.01 × (1 + sin θ + cos θ) ≈ 0.021 mm. Dividing by how fast
 * the corner moves across the face (102.4, 97.4, 17.5 and 104.5 mm per radian) moves the ends by
 * +0.0115°, −0.0130°, +0.0671° and −0.0120°:
 *
 * | part               | from (°) | to (°)  |
 * |--------------------|----------|---------|
 * | ethernet           | 3.5539   | 13.1782 |
 * | clearance-ethernet | 2.9096   | 12.5988 |
 */
function piAndCase() {
  const document = createDocument()
  document.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
  document.append(cuboid('lid', 'Lid', [-14, -10, 20], [96, 66, 22]), LOCAL)
  document.append(cuboid('far', 'Far wall', [-14, -10, -8], [-12, 66, 22]), LOCAL)
  document.append(cuboid('near', 'Near wall', [94, -10, -8], [96, 66, 22]), LOCAL)
  document.append(cuboid('post', 'Post', [86, 4, -8], [94, 16, -5]), LOCAL)
  document.append({ id: 'shell', op: 'boolean.union', name: 'Shell', target: 'lid', operands: ['far', 'near'], consumes: ['lid', 'far', 'near'] }, LOCAL)
  document.append({ id: 'case', op: 'boolean.union', name: 'Pi case', target: 'shell', operands: ['post'], consumes: ['shell', 'post'] }, LOCAL)
  return document
}

/** The case's far bottom edge, run so a positive angle lifts the jack end. */
const HINGE = { fromMm: [-14, 66, -8], toMm: [-14, -10, -8] }

/** Interval ends worked out above. */
const ETHERNET = [3.5539, 13.1782]
const CLEARANCE_ETHERNET = [2.9096, 12.5988]

describe('the owner\'s case: a Pi case tilted in about its far bottom edge', () => {
  it('the fixture: seated, core-113 reports no overlap, and the hinge is one of the case\'s edges', () => {
    const document = piAndCase()
    expect(document.bodies().map((body) => body.id)).toEqual(['pi', 'case'])
    const [pair] = overlapsOf(document, ['case', 'pi'], { includeHidden: true }).pairs
    expect(pair.overlaps).toEqual([])
    expect(pair.overlapping).toBe(false)
    const caseBody = document.bodies().find((body) => body.id === 'case')
    const edges = featureEdgesOf(bodyPolygonsOf(caseBody.geometry))
    const onHinge = edges.filter((edge) => [edge.startMm, edge.endMm].every((point) => Math.abs(point[0] + 14) < 1e-9 && Math.abs(point[2] + 8) < 1e-9))
    expect(onHinge).toHaveLength(1)
  })

  it('prepares against the Pi, with nothing overlapping where it sits', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    expect(preparation.checked.map((body) => body.id)).toEqual(['pi'])
    expect(preparation.notChecked).toEqual([])
    expect(preparation.seated).toEqual([])
    // No point of the clipped case moves more than 0.2 mm between samples.
    expect(preparation.stepDeg).toBeGreaterThan(0)
    expect((preparation.stepDeg * Math.PI * preparation.reachMm) / 180).toBeLessThanOrEqual(0.2 + 1e-9)
  })

  it('quick and exact agree on what is hit at 0°, 12° (ethernet) and 30°', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    const expected = { 0: [], 12: ['ethernet'], 30: [] }
    for (const [angle, parts] of Object.entries(expected)) {
      const quick = await checkTiltAngle(preparation, Number(angle))
      const exact = await checkTiltAngle(preparation, Number(angle), { mode: 'exact' })
      expect(quick.mode).toBe('quick')
      expect(quick.overlaps).toBeUndefined()
      expect(hitNames(quick)).toEqual(parts)
      expect(hitNames(exact)).toEqual(parts)
    }
    const exact = await checkTiltAngle(preparation, 12, { mode: 'exact' })
    const [overlap] = exact.overlaps
    expect(overlap.a.id).toBe('case')
    expect(overlap.b).toEqual({ id: 'pi', name: 'Pi 5', part: 'ethernet' })
    expect(overlap.volumeMm3).toBeGreaterThan(1)
    expect(modeling.measurements.measureVolume(overlap.geometry)).toBeCloseTo(overlap.volumeMm3, 6)
  })

  it('the exact check matches core-113 asked directly with the same pose', async () => {
    const document = piAndCase()
    const preparation = await prepareTilt(document, 'case', HINGE, { rangeDeg: [0, 45] })
    const exact = await checkTiltAngle(preparation, 12, { mode: 'exact' })
    const pose = tiltPose(HINGE, 12, new Array(16))
    const direct = overlapsOf(document, ['case', 'pi'], { poses: { case: pose } })
    expect(direct.overlaps.map((overlap) => overlap.b.part)).toEqual(['ethernet'])
    expect(exact.overlaps[0].volumeMm3).toBeCloseTo(direct.overlaps[0].volumeMm3, 6)
  })

  it('the sweep finds one ethernet interval, its ends as worked out by hand', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    const sweep = await sweepTilt(preparation)
    expect(sweep.parts.map((part) => part.part)).toEqual(['ethernet'])
    const [ethernet] = sweep.parts
    expect(ethernet).toMatchObject({ id: 'pi', name: 'Pi 5', part: 'ethernet' })
    expect(ethernet.intervals).toHaveLength(1)
    expect(Math.abs(ethernet.intervals[0].fromDeg - ETHERNET[0])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
    expect(Math.abs(ethernet.intervals[0].toDeg - ETHERNET[1])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
    expect(ethernet.intervals[0].seated).toBeUndefined()
  })

  it('with includeHidden, a clearance-ethernet interval too', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45], includeHidden: true })
    const sweep = await sweepTilt(preparation)
    const byPart = Object.fromEntries(sweep.parts.map((part) => [part.part, part]))
    expect(byPart.ethernet.intervals).toHaveLength(1)
    expect(Math.abs(byPart.ethernet.intervals[0].fromDeg - ETHERNET[0])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
    expect(Math.abs(byPart.ethernet.intervals[0].toDeg - ETHERNET[1])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
    const zone = byPart['clearance-ethernet']
    expect(zone).toMatchObject({ id: 'pi', part: 'clearance-ethernet', clearance: true })
    expect(zone.intervals).toHaveLength(1)
    expect(Math.abs(zone.intervals[0].fromDeg - CLEARANCE_ETHERNET[0])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
    expect(Math.abs(zone.intervals[0].toDeg - CLEARANCE_ETHERNET[1])).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG)
  })

  it('reports its progress, ending at 1', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 20] })
    const fractions = []
    await sweepTilt(preparation, { onProgress: (fraction) => fractions.push(fraction) })
    expect(fractions.length).toBeGreaterThan(1)
    expect(fractions.at(-1)).toBe(1)
    for (let i = 1; i < fractions.length; i += 1) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1])
  })
})

describe('sampling: no tunnelling', () => {
  /**
   * A 0.5 mm fin 95–100 mm out from a +Y hinge, and a 0.5 mm wall that is the same fin turned
   * 10.5°. The fin passes through the wall only within ±0.30° of 10.5° (atan(0.5 / 95)), so a
   * fixed 1° step (10°, 11°) steps right over it.
   */
  function finAndWall() {
    const document = createDocument()
    document.append(cuboid('fin', 'Fin', [95, 0, 0], [100, 10, 0.5]), LOCAL)
    document.append(cuboid('wall-base', 'Wall', [95, 0, 0], [100, 10, 0.5]), LOCAL)
    document.append({ id: 'wall-turn', op: 'transform.rotate', target: 'wall-base', supersedes: 'wall-base', params: { angles: [0, -10.5, 0], center: [0, 0, 0] } }, LOCAL)
    return document
  }
  const FIN_HINGE = { fromMm: [0, 10, 0], toMm: [0, 0, 0] }

  it('a fixed 1° step misses the wall, and the sweep catches it', async () => {
    const preparation = await prepareTilt(finAndWall(), 'fin', FIN_HINGE)
    expect(preparation.rangeDeg).toEqual([-45, 45])
    for (let angle = -45; angle <= 45; angle += 1) {
      expect((await checkTiltAngle(preparation, angle)).hits).toEqual([])
    }
    expect((await checkTiltAngle(preparation, 10.5)).hits.map((hit) => hit.id)).toEqual(['wall-base'])
    const sweep = await sweepTilt(preparation)
    expect(sweep.parts).toHaveLength(1)
    const [interval] = sweep.parts[0].intervals
    expect(sweep.parts[0].intervals).toHaveLength(1)
    expect(interval.fromDeg).toBeGreaterThan(10.5 - 0.31)
    expect(interval.fromDeg).toBeLessThan(10.5 - 0.2)
    expect(interval.toDeg).toBeLessThan(10.5 + 0.31)
    expect(interval.toDeg).toBeGreaterThan(10.5 + 0.2)
  })
})

describe('perf-009: the exact check intersects each part with its own piece', () => {
  /**
   * A bar hinged at x = 0 with a 64-segment ball on its far end, a block just over the bar near the
   * hinge and another out past the ball. The far block's reach keeps the ball in the clipped body;
   * the near block can only ever meet the first ~18 mm of the bar, so its piece holds no ball.
   */
  function barWithBall() {
    const document = createDocument()
    document.append(cuboid('bar', 'Bar', [0, 0, 0], [100, 10, 5]), LOCAL)
    document.append({ id: 'ball', op: 'primitive.sphere', name: 'Ball', params: { diameter: 10, center: [92, 5, 5], segments: 64 } }, LOCAL)
    document.append({ id: 'arm', op: 'boolean.union', name: 'Arm', target: 'bar', operands: ['ball'], consumes: ['bar', 'ball'] }, LOCAL)
    document.append(cuboid('near', 'Near block', [8, 0, 7], [14, 10, 11]), LOCAL)
    document.append(cuboid('far', 'Far block', [85, 0, 20], [100, 10, 24]), LOCAL)
    return document
  }
  const BAR_HINGE = { fromMm: [0, 10, 0], toMm: [0, 0, 0] }
  const NEAR_BOX = [
    [8, 0, 7],
    [14, 10, 11],
  ]
  const polygonsOf = (solid) => modeling.geometries.geom3.toPolygons(solid).length
  const isNear = (solid) => {
    const box = modeling.measurements.measureBoundingBox(solid)
    return box.every((corner, i) => corner.every((value, axis) => Math.abs(value - NEAR_BOX[i][axis]) < 1e-9))
  }

  it('never hands a boolean the whole clipped body for a part whose piece is smaller, and answers as core-113 does', () => {
    const document = barWithBall()
    const arm = document.bodies().find((body) => body.id === 'arm')
    expect(polygonsOf(arm.geometry)).toBeGreaterThan(500)
    const preparation = prepareTiltSync(document, 'arm', BAR_HINGE)
    expect(preparation.checked.map((body) => body.id).sort()).toEqual(['far', 'near'])

    const intersect = vi.spyOn(kernelBooleans, 'intersect')
    let exact
    let calls
    try {
      exact = checkTiltAngleSync(preparation, 20)
    } finally {
      calls = [...intersect.mock.calls]
      intersect.mockRestore()
    }
    const nearCalls = calls.filter((args) => isNear(args[1]))
    expect(nearCalls.length).toBeGreaterThan(0)
    for (const args of nearCalls) expect(polygonsOf(args[0])).toBeLessThan(50)

    // The same overlaps, volumes and gaps as core-113 asked directly with the same pose.
    const direct = overlapsOf(document, ['arm', 'near', 'far'], { poses: { arm: tiltPose(BAR_HINGE, 20, new Array(16)) } })
    const barPairs = direct.pairs.filter((pair) => pair.a.id === 'arm')
    expect(hitNames(exact)).toEqual(['Near block'])
    expect(exact.overlaps.map((overlap) => overlap.b.id)).toEqual(barPairs.flatMap((pair) => pair.overlaps.map((overlap) => overlap.b.id)))
    exact.overlaps.forEach((overlap, i) => expect(overlap.volumeMm3).toBeCloseTo(barPairs.flatMap((pair) => pair.overlaps)[i].volumeMm3, 6))
    expect(exact.pairs.map((pair) => [pair.b.id, pair.overlapping, pair.gapMm === null ? null : Number(pair.gapMm.toFixed(6))])).toEqual(
      barPairs.map((pair) => [pair.b.id, pair.overlapping, pair.gapMm === null ? null : Number(pair.gapMm.toFixed(6))]),
    )
    releaseTiltSync(preparation)
  })
})

describe('seated overlaps', () => {
  it('a body that already overlaps where it sits is reported as seated, not as a tilt hit', async () => {
    const document = createDocument()
    document.append(cuboid('mover', 'Mover', [0, 0, 0], [10, 10, 10]), LOCAL)
    document.append(cuboid('block', 'Block', [8, 2, 2], [14, 8, 8]), LOCAL)
    const preparation = await prepareTilt(document, 'mover', { fromMm: [0, 10, 0], toMm: [0, 0, 0] }, { rangeDeg: [-10, 10] })
    expect(preparation.seated).toEqual([{ id: 'block', name: 'Block' }])
    const at0 = await checkTiltAngle(preparation, 0)
    expect(at0.hits).toEqual([{ id: 'block', name: 'Block', seated: true }])
    const sweep = await sweepTilt(preparation)
    expect(sweep.seated).toEqual([{ id: 'block', name: 'Block' }])
    const intervals = sweep.parts[0].intervals
    const containing = intervals.filter((interval) => interval.fromDeg <= 0 && interval.toDeg >= 0)
    expect(containing).toHaveLength(1)
    expect(containing[0].seated).toBe(true)
  })
})

/**
 * Stands in for `new Worker(…)`: records each job posted (cloned, transfers detached, as a real
 * `postMessage` does) and answers it by running the real job: on a later task while `auto` is set,
 * else only when told to.
 */
class FakeWorker {
  constructor() {
    this.listeners = { message: [], error: [] }
    this.posted = []
    this.auto = true
  }

  addEventListener(type, listener) {
    this.listeners[type]?.push(listener)
  }

  terminate() {}

  postMessage(message, transfer = []) {
    this.posted.push(structuredClone(message, { transfer }))
    const index = this.posted.length - 1
    if (this.auto) setTimeout(() => this.answer(index), 0)
  }

  answer(index) {
    const message = this.posted[index]
    let data
    try {
      const result = runEvaluationJob(message.job)
      data = { id: message.id, channel: message.channel, generation: message.generation, ok: true, result: structuredClone(result) }
    } catch (error) {
      data = { id: message.id, channel: message.channel, generation: message.generation, ok: false, error: error.message }
    }
    for (const listener of [...this.listeners.message]) listener({ data })
  }
}

describe('in the kernel worker', () => {
  /** @type {FakeWorker} */
  let fake
  beforeEach(() => {
    fake = new FakeWorker()
    setEvaluationWorkerFactory(() => fake)
  })
  afterEach(() => setEvaluationWorkerFactory(null))

  /** A 10 mm cube at the origin, hinged on its bottom +Y… edge along X. */
  const MOVER_HINGE = { fromMm: [-5, -5, -5], toMm: [5, -5, -5] }

  it('prepares and checks through the worker', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    expect(fake.posted[0].job.kind).toBe('tiltPrepare')
    const check = await checkTiltAngle(preparation, 12, { mode: 'exact' })
    expect(hitNames(check)).toEqual(['ethernet'])
    expect(check.overlaps[0].volumeMm3).toBeGreaterThan(1)
    const kinds = new Set(fake.posted.map((message) => message.job.kind))
    expect([...kinds].sort()).toEqual(['tiltCheck', 'tiltPrepare'])
  })

  it('a body far away is never passed to the kernel', async () => {
    const document = createDocument()
    document.append(cuboid('mover', 'Mover', [-5, -5, -5], [5, 5, 5]), LOCAL)
    document.append(cuboid('near', 'Near', [-1, -1, 5.5], [1, 1, 6.5]), LOCAL)
    document.append(cuboid('far', 'Far', [500, 0, 0], [510, 10, 10]), LOCAL)
    const preparation = await prepareTilt(document, 'mover', MOVER_HINGE)
    expect(fake.posted).toHaveLength(1)
    const { job } = fake.posted[0]
    expect(job.moving.id).toBe('mover')
    expect(job.fixed.map((side) => side.id)).toEqual(['near'])
    expect(preparation.checked.map((body) => body.id)).toEqual(['near'])
    expect(preparation.notChecked).toEqual([])
  })

  it('nine bodies within reach: the nearest eight are checked and the ninth reported as not checked', async () => {
    const document = createDocument()
    document.append(cuboid('mover', 'Mover', [-5, -5, -5], [5, 5, 5]), LOCAL)
    // Small cubes stacked above the mover's top, 0.15 mm, 0.55 mm, … 3.35 mm clear of it: all
    // within the ±45° sweep of the mover about its bottom edge (which reaches z 9.14).
    const order = [4, 0, 8, 2, 6, 1, 7, 3, 5]
    for (const k of order) {
      const z = 5.15 + 0.4 * k
      document.append(cuboid(`b${k}`, `Block ${k}`, [-0.1, -0.1, z], [0.1, 0.1, z + 0.2]), LOCAL)
    }
    const preparation = await prepareTilt(document, 'mover', MOVER_HINGE)
    expect(preparation.checked.map((body) => body.id).sort()).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'])
    expect(preparation.notChecked).toEqual([{ id: 'b8', name: 'Block 8' }])
    expect(fake.posted[0].job.fixed.map((side) => side.id).sort()).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'])
  })

  it('a cancelled sweep rejects and stops calling the kernel', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    const controller = new AbortController()
    let postedAtAbort = -1
    const sweep = sweepTilt(preparation, {
      signal: controller.signal,
      onProgress: () => {
        if (postedAtAbort < 0) {
          controller.abort()
          postedAtAbort = fake.posted.length
        }
      },
    })
    await expect(sweep).rejects.toBeInstanceOf(TiltCancelledError)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(postedAtAbort).toBeGreaterThan(1)
    expect(fake.posted).toHaveLength(postedAtAbort)
  })

  it('a slow sweep goes to the worker in small batches, so a check can get in between, with the same answer', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 20] })
    const expected = await sweepTilt(preparation)
    const before = fake.posted.length
    let clock = 0
    // Every request seems to take 240 ms, four times the 60 ms a chunk aims at.
    const sweep = await sweepTilt(preparation, { now: () => (clock += 240) })
    const sizes = fake.posted.slice(before).map((message) => message.job.anglesDeg.length)
    expect(sizes[0]).toBeLessThanOrEqual(4)
    expect(Math.max(...sizes.slice(1))).toBe(1)
    expect(sweep).toEqual(expected)
  })

  it('an aborted check rejects as cancelled', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    const controller = new AbortController()
    controller.abort()
    await expect(checkTiltAngle(preparation, 12, { signal: controller.signal })).rejects.toBeInstanceOf(TiltCancelledError)
  })

  it('a quick check a newer one overtook rejects as cancelled, as a slider drag needs', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    fake.auto = false
    const first = fake.posted.length
    const older = checkTiltAngle(preparation, 11)
    const newer = checkTiltAngle(preparation, 12)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fake.posted).toHaveLength(first + 2)
    // The newer answer lands first; the older one arrives after it and must not land.
    fake.answer(first + 1)
    fake.answer(first)
    const [olderOutcome, newerOutcome] = await Promise.allSettled([older, newer])
    expect(newerOutcome.status).toBe('fulfilled')
    expect(hitNames(newerOutcome.value)).toEqual(['ethernet'])
    expect(olderOutcome.status).toBe('rejected')
    expect(olderOutcome.reason).toBeInstanceOf(TiltCancelledError)
  })

  it('an unknown preparation id is refused', async () => {
    const preparation = await prepareTilt(piAndCase(), 'case', HINGE, { rangeDeg: [0, 45] })
    await expect(checkTiltAngle({ ...preparation, id: 'tilt-unknown' }, 12)).rejects.toMatchObject({ code: 'tilt/unknown-preparation' })
    await expect(sweepTilt({ ...preparation, id: 'tilt-unknown' })).rejects.toMatchObject({ code: 'tilt/unknown-preparation' })
  })
})

describe('refusals', () => {
  it('refuses an unknown body, a zero-length edge, an empty range and an angle outside the range', async () => {
    const document = piAndCase()
    await expect(prepareTilt(document, 'nope', HINGE)).rejects.toMatchObject({ code: 'tilt/unknown-body' })
    await expect(prepareTilt(document, 'case', { fromMm: [1, 1, 1], toMm: [1, 1, 1] })).rejects.toMatchObject({ code: 'tilt/zero-length-edge' })
    await expect(prepareTilt(document, 'case', HINGE, { rangeDeg: [10, 10] })).rejects.toMatchObject({ code: 'tilt/bad-range' })
    const preparation = await prepareTilt(document, 'case', HINGE, { rangeDeg: [0, 45] })
    await expect(checkTiltAngle(preparation, 50)).rejects.toMatchObject({ code: 'tilt/out-of-range' })
  })

  it('nothing it does touches the document', async () => {
    const document = piAndCase()
    const before = document.bodies().find((body) => body.id === 'case').geometry
    const preparation = await prepareTilt(document, 'case', HINGE, { rangeDeg: [0, 45] })
    await checkTiltAngle(preparation, 12, { mode: 'exact' })
    expect(document.bodies().find((body) => body.id === 'case').geometry).toBe(before)
  })
})

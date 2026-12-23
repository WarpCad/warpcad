// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { naca4 } from '../../../sketch/curves.js'
import { loftRings } from '../../../sketch/resample.js'
import { sliceTransformMm } from '../../../sketch/profile.js'
import { evaluateOp } from '../../kernel/index.js'
import {
  nacaCamberLine,
  planformFromSections,
  planformFromShape,
  planformFromSketchParams,
  planformProblem,
  planformReference,
  stationAt,
} from './planform.js'

/**
 * `TODO/FIND-core-146`: a wing's planform, in metres, read from numbers, from the wing's own sketch
 * and loft parameters (scenario 17's wing), or from sections cut through the body (`core-135`).
 */

/** Scenario 17's wing panel, as the AI fixture builds it (`e2e/fixtures/ai/airfoil-wing.json`). */
function scenario17Params({ closedTrailingEdge = true } = {}) {
  /** @param {string} id @param {number} chordMm @param {number} points */
  const airfoil = (id, chordMm, points) => {
    const params = { code: '2412', chordMm, points, closedTrailingEdge }
    return {
      id,
      kind: 'polyline',
      role: 'solid',
      closed: true,
      pointsMm: naca4('2412', chordMm, { points, closedTrailingEdge }),
      source: { curve: 'naca4', params, atMm: [0, 0] },
    }
  }
  return {
    center: [0, 0, 0],
    slices: [
      { id: 's1', zMm: 0, profiles: [airfoil('root', 120, 80)] },
      { id: 's2', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [airfoil('tip', 70, 60)] },
    ],
    extrusion: { method: 'loft', resolution: 0 },
  }
}

describe('nacaCamberLine', () => {
  it('a NACA 2412 mean line peaks at 2 % of chord at 40 %, and is zero at both edges', () => {
    const line = nacaCamberLine('2412')
    expect(line.xOverC[0]).toBe(0)
    expect(line.xOverC.at(-1)).toBe(1)
    expect(line.zOverC[0]).toBeCloseTo(0, 12)
    expect(line.zOverC.at(-1)).toBeCloseTo(0, 12)
    const peak = Math.max(...line.zOverC)
    expect(peak).toBeCloseTo(0.02, 4)
    expect(line.xOverC[line.zOverC.indexOf(peak)]).toBeCloseTo(0.4, 1)
  })

  it('a symmetric section has a flat mean line', () => {
    expect(nacaCamberLine('0012').zOverC.every((z) => z === 0)).toBe(true)
  })
})

describe('planformFromShape', () => {
  it('a rectangle: area, span and aspect ratio', () => {
    const planform = planformFromShape({ shape: 'trapezoid', spanM: 1.2, rootChordM: 0.2, tipChordM: 0.2 })
    expect(planformProblem(planform)).toBeNull()
    const ref = planformReference(planform)
    expect(ref.spanM).toBeCloseTo(1.2, 12)
    expect(ref.areaM2).toBeCloseTo(0.24, 12)
    expect(ref.aspectRatio).toBeCloseTo(6, 12)
  })

  it('a trapezoid sweeps its quarter-chord line, lifts its tip for dihedral and twists it', () => {
    const planform = planformFromShape({
      shape: 'trapezoid',
      spanM: 1,
      rootChordM: 0.2,
      tipChordM: 0.1,
      sweepDeg: 10,
      dihedralDeg: 5,
      tipTwistDeg: -2,
    })
    const root = planform.stations[0]
    const tip = planform.stations[planform.stations.length - 1]
    expect(root.yM).toBe(0)
    expect(tip.yM).toBeCloseTo(0.5, 12)
    // The quarter-chord line runs back at 10°.
    const quarter = (/** @type {any} */ s) => s.leadingEdgeXM + 0.25 * s.chordM
    expect(quarter(tip) - quarter(root)).toBeCloseTo(0.5 * Math.tan((10 * Math.PI) / 180), 12)
    expect(/** @type {number} */ (tip.zM) - /** @type {number} */ (root.zM)).toBeCloseTo(0.5 * Math.tan((5 * Math.PI) / 180), 12)
    expect(tip.twistDeg).toBe(-2)
    expect(planformReference(planform).areaM2).toBeCloseTo(0.15, 12)
  })

  it('an ellipse has a pointed tip and the ellipse’s area, with a straight quarter-chord line', () => {
    const planform = planformFromShape({ shape: 'ellipse', spanM: 1, rootChordM: 0.2 })
    expect(planform.stations[planform.stations.length - 1].chordM).toBe(0)
    const ref = planformReference(planform)
    // π·b·c₀/4, read through straight lines between stations: within 0.1 %.
    expect(Math.abs(ref.areaM2 - (Math.PI * 0.2) / 4) / ((Math.PI * 0.2) / 4)).toBeLessThan(0.001)
    for (const s of planform.stations) expect(/** @type {number} */ (s.leadingEdgeXM) + 0.25 * s.chordM).toBeCloseTo(0, 12)
  })

  it('names a bad number', () => {
    expect(() => planformFromShape({ shape: 'trapezoid', spanM: 1, rootChordM: -0.2, tipChordM: 0.1 })).toThrow(/rootChordM/)
    expect(() => planformFromShape(/** @type {any} */ ({ shape: 'delta', spanM: 1, rootChordM: 0.2 }))).toThrow(/shape/)
  })
})

describe('planformProblem — what a solver refuses', () => {
  it('zero span', () => {
    const flat = { stations: [{ yM: 0, chordM: 0.2 }, { yM: 0, chordM: 0.2 }] }
    expect(planformProblem(flat)).toMatch(/span/)
    expect(planformProblem({ stations: [{ yM: 0, chordM: 0.2 }] })).toMatch(/two stations/)
  })

  it('no chord anywhere, a negative chord, stations out of order, a non-finite number', () => {
    expect(planformProblem({ stations: [{ yM: 0, chordM: 0 }, { yM: 0.5, chordM: 0 }] })).toMatch(/chord/)
    expect(planformProblem({ stations: [{ yM: 0, chordM: -0.1 }, { yM: 0.5, chordM: 0.1 }] })).toMatch(/chord/)
    expect(planformProblem({ stations: [{ yM: 0.5, chordM: 0.1 }, { yM: 0, chordM: 0.1 }] })).toMatch(/order/)
    expect(planformProblem({ stations: [{ yM: 0, chordM: 0.1, twistDeg: Number.NaN }, { yM: 0.5, chordM: 0.1 }] })).toMatch(/twistDeg/)
  })

  it('a pointed tip (zero chord at the tip) is a wing, not a problem', () => {
    expect(planformProblem({ stations: [{ yM: 0, chordM: 0.2 }, { yM: 0.5, chordM: 0 }] })).toBeNull()
  })
})

describe('stationAt', () => {
  it('interpolates chord, leading edge, height, twist and camber in a straight line between stations', () => {
    const planform = {
      stations: [
        { yM: 0, chordM: 0.2, leadingEdgeXM: 0, zM: 0, twistDeg: 0, camber: nacaCamberLine('0012') },
        { yM: 0.4, chordM: 0.1, leadingEdgeXM: 0.04, zM: 0.02, twistDeg: -4, camber: nacaCamberLine('4412') },
      ],
    }
    const mid = stationAt(planform, 0.2)
    expect(mid.chordM).toBeCloseTo(0.15, 12)
    expect(mid.leadingEdgeXM).toBeCloseTo(0.02, 12)
    expect(mid.zM).toBeCloseTo(0.01, 12)
    expect(mid.twistDeg).toBeCloseTo(-2, 12)
    expect(mid.camberAt(0.4)).toBeCloseTo(0.02, 4)
    expect(stationAt(planform, 0.4).camberAt(0.4)).toBeCloseTo(0.04, 4)
  })
})

describe('planformFromSketchParams — scenario 17’s wing, read from its own numbers', () => {
  it('reads span, chords, sweep and twist off the slices and the NACA source', () => {
    const read = planformFromSketchParams(scenario17Params())
    if (!read.ok) throw new Error(read.reason)
    const stations = read.planform.stations
    const root = stations[0]
    const tip = stations[stations.length - 1]
    expect(read.source).toBe('sketch')
    expect(root.yM).toBe(0)
    expect(tip.yM).toBeCloseTo(0.2, 12)
    expect(root.chordM).toBeCloseTo(0.12, 12)
    expect(tip.chordM).toBeCloseTo(0.07, 12)
    expect(tip.leadingEdgeXM).toBeCloseTo(0.03, 12)
    expect(tip.zM).toBeCloseTo(0, 12)
    // rotateDeg is counter-clockwise seen from +Z: −2° lowers the trailing edge, a nose-up turn.
    expect(tip.twistDeg).toBeCloseTo(2, 12)
    expect(Math.max(...(/** @type {any} */ (root.camber)?.zOverC ?? []))).toBeCloseTo(0.02, 4)
    // A Loft joins the two outlines' points in straight lines, so half-way out the section is
    // turned less than half the tip's 2°: its trailing edge sits half-way between theirs.
    const mid = stationAt(read.planform, 0.1)
    const midTrailingEdgeZMm = -(70 * Math.sin(2 * (Math.PI / 180))) / 2
    const midChordMm = Math.hypot((120 + 30 + 70 * Math.cos(2 * (Math.PI / 180))) / 2 - 15, midTrailingEdgeZMm)
    expect(mid.chordM).toBeCloseTo(midChordMm / 1000, 9)
    expect(mid.twistDeg).toBeCloseTo(Math.asin(-midTrailingEdgeZMm / midChordMm) * (180 / Math.PI), 9)
    expect(mid.twistDeg).toBeLessThan(1)
  })

  it('refuses a sketch with no airfoil outline, and says to cut sections instead', () => {
    const params = {
      slices: [
        { id: 's1', zMm: 0, profiles: [{ id: 'r', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 100, heightMm: 10 }] },
        { id: 's2', zMm: 200, profiles: [{ id: 'r', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 60, heightMm: 6 }] },
      ],
      extrusion: { method: 'loft', resolution: 0 },
    }
    const read = planformFromSketchParams(params)
    expect(read.ok).toBe(false)
    if (!read.ok) expect(read.reason).toMatch(/section/)
  })

  it('refuses a revolve, which is no wing', () => {
    const params = { ...scenario17Params(), extrusion: { method: 'revolve', angleDeg: 360, startAngleDeg: 0, segments: 32 } }
    expect(planformFromSketchParams(params).ok).toBe(false)
  })
})

describe('planformFromSections — the same wing read from cuts through its body (core-135)', () => {
  /** @type {{ rootMm: [number, number, number], tipMm: [number, number, number], flowAxis: [number, number, number], upAxis: [number, number, number] }} */
  const axes = { rootMm: [0, 0, 0], tipMm: [0, 0, 200], flowAxis: [1, 0, 0], upAxis: [0, 1, 0] }

  it('agrees with the parameters on a knife-edge trailing edge (closed finding core-093)', () => {
    const params = scenario17Params()
    const body = evaluateOp('primitive.sketch', params)
    const fromSections = planformFromSections(body, { ...axes, stations: 5 })
    if (!fromSections.ok) throw new Error(fromSections.reason)
    expect(fromSections.source).toBe('sections')
    const fromParams = planformFromSketchParams(params)
    if (!fromParams.ok) throw new Error(fromParams.reason)
    const stations = fromSections.planform.stations
    expect(stations).toHaveLength(5)
    expect(stations[0].yM).toBe(0)
    expect(stations[stations.length - 1].yM).toBeCloseTo(0.2, 12)
    for (const s of stations) {
      const expected = stationAt(fromParams.planform, s.yM)
      // A knife edge must not shorten the chord or read as a separate sliver.
      expect(Math.abs(s.chordM - expected.chordM) / expected.chordM, `chord at y = ${s.yM}`).toBeLessThan(0.01)
      expect(Math.abs(/** @type {number} */ (s.leadingEdgeXM) - expected.leadingEdgeXM), `leading edge at y = ${s.yM}`).toBeLessThan(0.0005)
      expect(Math.abs(/** @type {number} */ (s.twistDeg) - expected.twistDeg), `twist at y = ${s.yM}`).toBeLessThan(0.2)
      expect(Math.abs(/** @type {number} */ (s.zM) - expected.zM)).toBeLessThan(0.0005)
      const camber = /** @type {number[]} */ (/** @type {any} */ (s.camber)?.zOverC ?? [Number.NaN])
      expect(Math.abs(Math.max(...camber) - 0.02), `camber at y = ${s.yM}`).toBeLessThan(0.003)
      expect([...camber].every(Number.isFinite)).toBe(true)
    }
  })

  it('reads a blunt trailing edge to its middle', () => {
    const body = evaluateOp('primitive.sketch', scenario17Params({ closedTrailingEdge: false }))
    const read = planformFromSections(body, { ...axes, stations: 3 })
    if (!read.ok) throw new Error(read.reason)
    expect(Math.abs(read.planform.stations[0].chordM - 0.12) / 0.12).toBeLessThan(0.01)
    expect(Math.abs(/** @type {number} */ (read.planform.stations[0].twistDeg))).toBeLessThan(0.2)
  })

  it('a cut past the body’s end reads a zero chord, not an error', () => {
    const body = evaluateOp('primitive.sketch', scenario17Params())
    const read = planformFromSections(body, { ...axes, tipMm: [0, 0, 260], stations: 4 })
    if (!read.ok) throw new Error(read.reason)
    const stations = read.planform.stations
    expect(stations[stations.length - 1].chordM).toBe(0)
    expect(stations[0].chordM).toBeGreaterThan(0.1)
  })

  it('refuses a root and tip at the same point (zero span)', () => {
    const body = evaluateOp('primitive.sketch', scenario17Params())
    const read = planformFromSections(body, { ...axes, tipMm: [0, 0, 0] })
    expect(read.ok).toBe(false)
    if (!read.ok) expect(read.reason).toMatch(/span/)
  })
})

describe('Slice Twist sign (sketch-010): a positive Twist is washout', () => {
  const chordMm = 70
  /** @param {number} zMm @param {number} rotateDeg @returns {any} */
  const airfoilSlice = (zMm, rotateDeg) => ({
    id: `s${zMm}`,
    zMm,
    rotateDeg,
    profiles: [
      {
        id: 'p',
        kind: 'polyline',
        role: 'solid',
        closed: true,
        pointsMm: naca4('2412', chordMm, { points: 64, closedTrailingEdge: true }),
        source: { curve: 'naca4', params: { code: '2412', chordMm, points: 64, closedTrailingEdge: true }, atMm: [0, 0] },
      },
    ],
  })

  it('Twist 2 lofts a tip whose trailing edge sits higher than the root by chord × sin(2°)', () => {
    const root = airfoilSlice(0, 0)
    const tip = airfoilSlice(200, 2)
    const rings = [root, tip].map((slice) => ({ zMm: slice.zMm, pointsMm: sliceTransformMm(slice, slice.profiles[0].pointsMm) }))
    const [a, b] = loftRings(rings, 0)
    // The trailing edge is the airfoil's farthest +X point at the root; at the tip it is the same
    // point turned, so find it by where it should be rather than by the largest X.
    /** @param {number[][]} ring @param {number[]} target @returns {number} */
    const nearest = (ring, target) =>
      ring.reduce((/** @type {number} */ best, /** @type {number[]} */ p, /** @type {number} */ i) => (Math.hypot(p[0] - target[0], p[1] - target[1]) < Math.hypot(ring[best][0] - target[0], ring[best][1] - target[1]) ? i : best), 0)
    const rootTe = a.pointsMm[nearest(a.pointsMm, [chordMm, 0])]
    const turn = (2 * Math.PI) / 180
    const tipTe = b.pointsMm[nearest(b.pointsMm, [chordMm * Math.cos(turn), chordMm * Math.sin(turn)])]
    expect(tipTe[1] - rootTe[1]).toBeCloseTo(chordMm * Math.sin(turn), 6)
    expect(tipTe[1]).toBeGreaterThan(rootTe[1])
    // The leading edge, on the origin, does not move.
    expect(b.pointsMm[nearest(b.pointsMm, [0, 0])][1]).toBeCloseTo(0, 1)
  })

  it('planformFromSketchParams reads Twist 2 as incidence -2 (washout) and Twist -2 as +2 (wash-in)', () => {
    for (const [twist, incidence] of [[2, -2], [-2, 2]]) {
      const read = planformFromSketchParams({
        center: [0, 0, 0],
        slices: [airfoilSlice(0, 0), airfoilSlice(200, twist)],
        extrusion: { method: 'loft', resolution: 0 },
      })
      if (!read.ok) throw new Error(read.reason)
      const tip = read.planform.stations[read.planform.stations.length - 1]
      expect(tip.twistDeg).toBeCloseTo(incidence, 6)
    }
  })
})

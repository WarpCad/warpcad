// SPDX-License-Identifier: AGPL-3.0-or-later
// The thread's axial profile, its clearance offset and its transverse section (TODO/core-074).
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_CLEARANCE_MM,
  DEFAULT_SEGMENTS_PER_TURN,
  MAX_DEFAULT_SAG_MM,
  MIN_ROW_GAP_MM,
  THREAD_HANDS,
  THREAD_PROFILES,
  ThreadParameterError,
  axialProfile,
  axialRadiusAt,
  minPointGapMm,
  minSegmentsPerTurn,
  threadDimensions,
  threadSection,
} from './profile.js'

const TWO_PI = 2 * Math.PI
const DEG = Math.PI / 180

/** An M6 × 1, 10 mm long. */
const M6 = Object.freeze({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 10 })

/**
 * @param {() => unknown} fn
 * @returns {ThreadParameterError}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {ThreadParameterError} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

/**
 * The distance from point `p` to the segment `a`–`b`, in the axial (a, r) plane.
 *
 * @param {[number, number]} p
 * @param {[number, number]} a
 * @param {[number, number]} b
 */
function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/**
 * The distance from `p` to the periodic profile polyline (three periods round it).
 *
 * @param {[number, number]} p
 * @param {[number, number][]} period
 * @param {number} pitchMm
 */
function distanceToProfile(p, period, pitchMm) {
  let best = Number.POSITIVE_INFINITY
  for (let k = -2; k <= 2; k++) {
    for (let i = 0; i < period.length; i++) {
      const a = period[i]
      const b = i + 1 < period.length ? period[i + 1] : [period[0][0] + pitchMm, period[0][1]]
      best = Math.min(best, distanceToSegment(p, [a[0] + k * pitchMm, a[1]], [b[0] + k * pitchMm, b[1]]))
    }
  }
  return best
}

describe('threadDimensions — the profiles', () => {
  it('an ISO M6 × 1: depth 5H/8, minor d − 1.0825·P, crest flat P/8, root flat P/4, 30° flanks', () => {
    const dims = threadDimensions(M6)
    const H = (Math.sqrt(3) / 2) * 1
    expect(dims.profile).toBe('iso')
    expect(dims.depthMm).toBeCloseTo((5 / 8) * H, 9)
    expect(dims.minorDiameterMm).toBeCloseTo(6 - 1.082532, 5)
    expect(dims.crestFlatMm).toBeCloseTo(1 / 8, 9)
    expect(dims.rootFlatMm).toBeCloseTo(1 / 4, 9)
    expect(dims.lowerFlankDeg).toBe(30)
    expect(dims.upperFlankDeg).toBe(30)
  })

  it('ACME is 29° (14.5° flanks), depth P/2, crest and root flats 0.3707·P', () => {
    const dims = threadDimensions({ ...M6, pitchMm: 2, profile: 'acme' })
    expect(dims.depthMm).toBeCloseTo(1, 9)
    expect(dims.lowerFlankDeg).toBe(14.5)
    expect(dims.crestFlatMm / 2).toBeCloseTo(0.370691, 5)
    expect(dims.rootFlatMm / 2).toBeCloseTo(0.370691, 5)
  })

  it('square is depth P/2 with upright flanks and a half-pitch tooth', () => {
    const dims = threadDimensions({ ...M6, profile: 'square' })
    expect(dims.depthMm).toBeCloseTo(0.5, 9)
    expect(dims.lowerFlankDeg).toBe(0)
    expect(dims.upperFlankDeg).toBe(0)
    expect(dims.crestFlatMm).toBeCloseTo(0.5, 9)
  })

  it('buttress is 7° on the +Z (load) flank and 45° on the −Z flank, depth 0.6·P', () => {
    const dims = threadDimensions({ ...M6, pitchMm: 2, profile: 'buttress' })
    expect(dims.upperFlankDeg).toBe(7)
    expect(dims.lowerFlankDeg).toBe(45)
    expect(dims.depthMm).toBeCloseTo(1.2, 9)
  })

  it.each(THREAD_PROFILES)('%s: one period is the crest, two flanks and the root — exactly a pitch long', (profile) => {
    const dims = threadDimensions({ ...M6, pitchMm: 1.5, profile })
    const flanks = dims.depthMm * (Math.tan(dims.lowerFlankDeg * DEG) + Math.tan(dims.upperFlankDeg * DEG))
    expect(dims.crestFlatMm + dims.rootFlatMm + flanks).toBeCloseTo(1.5, 9)
    expect(dims.minorDiameterMm).toBeCloseTo(6 - 2 * dims.depthMm, 9)
  })

  it('lead is pitch × starts', () => {
    expect(threadDimensions({ ...M6, starts: 3 }).leadMm).toBeCloseTo(3, 12)
    expect(threadDimensions({ ...M6, pitchMm: 1.25, starts: 2 }).leadMm).toBeCloseTo(2.5, 12)
    expect(threadDimensions(M6).turns).toBeCloseTo(10, 12)
  })

  it('defaults: one start, right hand, ISO, the default clearance, no chamfer', () => {
    const dims = threadDimensions(M6)
    expect(dims).toMatchObject({ starts: 1, hand: 'right', profile: 'iso', clearanceMm: DEFAULT_CLEARANCE_MM, chamferMm: 0 })
    expect(THREAD_HANDS).toEqual(['right', 'left'])
    expect(THREAD_PROFILES).toEqual(['iso', 'acme', 'square', 'buttress'])
  })
})

describe('threadDimensions — segmentsPerTurn', () => {
  it('defaults to DEFAULT_SEGMENTS_PER_TURN where rows that far apart are already clear of a slicer’s weld', () => {
    // An M10 × 1.5 at 48 has rows 31.3 µm apart; it and every coarser lead keep 48.
    expect(threadDimensions({ majorDiameterMm: 10, pitchMm: 1.5, lengthMm: 10 }).segmentsPerTurn).toBe(DEFAULT_SEGMENTS_PER_TURN)
    expect(threadDimensions({ majorDiameterMm: 20, pitchMm: 2.5, lengthMm: 10 }).segmentsPerTurn).toBe(DEFAULT_SEGMENTS_PER_TURN)
    expect(threadDimensions({ majorDiameterMm: 64, pitchMm: 6, lengthMm: 10 }).segmentsPerTurn).toBe(DEFAULT_SEGMENTS_PER_TURN)
  })

  // FIND-core-100: CuraEngine joins corners within 30 µm as it loads a file, which folds a
  // thread whose rows (one ring a step, lead / segmentsPerTurn apart along Z) stand closer.
  it('the gap and sag bounds are 31 µm and 25 µm', () => {
    expect(MIN_ROW_GAP_MM).toBe(0.031)
    expect(MAX_DEFAULT_SAG_MM).toBe(0.025)
  })

  it.each([
    ['M4', 4, 0.7],
    ['M5', 5, 0.8],
    ['M6', 6, 1],
    ['M8', 8, 1.25],
  ])('%s coarse: rows at least MIN_ROW_GAP_MM apart, sag within MAX_DEFAULT_SAG_MM', (_, d, pitchMm) => {
    const dims = threadDimensions({ majorDiameterMm: d, pitchMm, lengthMm: 2 * d })
    expect(dims.segmentsPerTurn).toBeLessThan(DEFAULT_SEGMENTS_PER_TURN)
    // The rings are spread evenly over the length, `ceil(turns × n)` steps: the true gap.
    const rowMm = dims.lengthMm / Math.ceil(dims.turns * dims.segmentsPerTurn - 1e-9)
    expect(rowMm).toBeGreaterThanOrEqual(MIN_ROW_GAP_MM)
    expect((d / 2) * (1 - Math.cos(Math.PI / dims.segmentsPerTurn))).toBeLessThanOrEqual(MAX_DEFAULT_SAG_MM)
    // The most rings the gap allows, unless the sag bound needs more.
    expect(dims.leadMm / (dims.segmentsPerTurn + 1)).toBeLessThan(MIN_ROW_GAP_MM)
  })

  it('the exact defaults: M2 15, M3 18, M4 22, M5 25, M6 32, M8 40, M10 48', () => {
    const n = (/** @type {number} */ d, /** @type {number} */ pitchMm) => threadDimensions({ majorDiameterMm: d, pitchMm, lengthMm: 10 }).segmentsPerTurn
    expect([n(2, 0.4), n(3, 0.5), n(4, 0.7), n(5, 0.8), n(6, 1), n(8, 1.25), n(10, 1.5)]).toEqual([15, 18, 22, 25, 32, 40, 48])
  })

  it('a fine pitch on a wide thread stays round: chord sag within MAX_DEFAULT_SAG_MM, not rows 31 µm apart', () => {
    // M20 × 0.5: rows 31 µm apart would be 16 a turn, a 16-gon 190 µm off the circle.
    const dims = threadDimensions({ majorDiameterMm: 20, pitchMm: 0.5, lengthMm: 10 })
    expect(10 * (1 - Math.cos(Math.PI / dims.segmentsPerTurn))).toBeLessThanOrEqual(MAX_DEFAULT_SAG_MM)
    expect(10 * (1 - Math.cos(Math.PI / (dims.segmentsPerTurn - 1)))).toBeGreaterThan(MAX_DEFAULT_SAG_MM)
    expect(dims.segmentsPerTurn).toBeLessThanOrEqual(DEFAULT_SEGMENTS_PER_TURN)
  })

  it('M2 and M3 coarse take the sag bound’s count, rows under MIN_ROW_GAP_MM (FIND-core-100 leaves them)', () => {
    for (const [d, pitchMm] of [[2, 0.4], [3, 0.5]]) {
      const dims = threadDimensions({ majorDiameterMm: d, pitchMm, lengthMm: 2 * d })
      expect((d / 2) * (1 - Math.cos(Math.PI / dims.segmentsPerTurn))).toBeLessThanOrEqual(MAX_DEFAULT_SAG_MM)
      expect((d / 2) * (1 - Math.cos(Math.PI / (dims.segmentsPerTurn - 1)))).toBeGreaterThan(MAX_DEFAULT_SAG_MM)
      expect(dims.leadMm / dims.segmentsPerTurn).toBeLessThan(MIN_ROW_GAP_MM)
    }
  })

  it('a tiny thread stays round too: an M1 is not a 9-gon', () => {
    const dims = threadDimensions({ majorDiameterMm: 1, pitchMm: 0.25, lengthMm: 2 })
    expect(0.5 * (1 - Math.cos(Math.PI / dims.segmentsPerTurn))).toBeLessThanOrEqual(MAX_DEFAULT_SAG_MM)
    expect(dims.segmentsPerTurn).toBeGreaterThanOrEqual(dims.minSegmentsPerTurn)
  })

  it('a multi-start thread spaces its rows by the lead, not the pitch', () => {
    // Two starts on an M6 × 1: a lead of 2 mm, so 48 rings a turn are 41.7 µm apart.
    expect(threadDimensions({ ...M6, starts: 2 }).segmentsPerTurn).toBe(DEFAULT_SEGMENTS_PER_TURN)
    // Two starts on an M4 × 0.7: a lead of 1.4 mm, 45 rings a turn 31.1 µm apart.
    expect(threadDimensions({ majorDiameterMm: 4, pitchMm: 0.7, lengthMm: 8, starts: 2 }).segmentsPerTurn).toBe(45)
  })

  it('an explicit count is the record’s own, even with rows under MIN_ROW_GAP_MM', () => {
    expect(threadDimensions({ ...M6, segmentsPerTurn: 48 }).segmentsPerTurn).toBe(48)
    expect(threadDimensions({ majorDiameterMm: 4, pitchMm: 0.7, lengthMm: 8, segmentsPerTurn: 96 }).segmentsPerTurn).toBe(96)
  })

  it('the floor keeps a step’s chord within a quarter of the thread depth at the crest', () => {
    const dims = threadDimensions(M6)
    const floor = minSegmentsPerTurn(3, dims.depthMm)
    expect(dims.minSegmentsPerTurn).toBe(floor)
    expect(3 * (1 - Math.cos(Math.PI / floor))).toBeLessThanOrEqual(dims.depthMm / 4)
    expect(3 * (1 - Math.cos(Math.PI / (floor - 1)))).toBeGreaterThan(dims.depthMm / 4)
  })

  it('a wide, fine thread raises the default to its floor rather than refusing it', () => {
    const dims = threadDimensions({ majorDiameterMm: 200, pitchMm: 0.5, lengthMm: 2 })
    expect(dims.minSegmentsPerTurn).toBeGreaterThan(DEFAULT_SEGMENTS_PER_TURN)
    expect(dims.segmentsPerTurn).toBe(dims.minSegmentsPerTurn)
  })

  it('refuses an explicit count below the floor, naming the floor', () => {
    const floor = threadDimensions(M6).minSegmentsPerTurn
    const error = errorOf(() => threadDimensions({ ...M6, segmentsPerTurn: floor - 1 }))
    expect(error).toBeInstanceOf(ThreadParameterError)
    expect(error.param).toBe('segmentsPerTurn')
    expect(error.message).toMatch(new RegExp(`at least ${floor}`))
  })

  it('refuses 2 per turn — a half-turn step folds the walls through the axis, which is no solid', () => {
    expect(errorOf(() => threadDimensions({ ...M6, segmentsPerTurn: 2 })).param).toBe('segmentsPerTurn')
    expect(errorOf(() => threadDimensions({ ...M6, segmentsPerTurn: 12.5 })).param).toBe('segmentsPerTurn')
  })
})

describe('threadDimensions — refusals and degenerate cases', () => {
  it('refuses a pitch so coarse the minor diameter would not be positive, saying so', () => {
    const error = errorOf(() => threadDimensions({ majorDiameterMm: 3, pitchMm: 3, lengthMm: 10 }))
    expect(error).toBeInstanceOf(ThreadParameterError)
    expect(error.param).toBe('pitchMm')
    expect(error.message).toMatch(/minor diameter/)
    expect(error.code).toBe('thread/no-core')
  })

  it('accepts a pitch longer than the part, and a part shorter than one turn, with a warning', () => {
    const dims = threadDimensions({ majorDiameterMm: 20, pitchMm: 3, lengthMm: 2 })
    expect(dims.turns).toBeCloseTo(2 / 3, 12)
    expect(dims.warnings).toContain('shorter-than-one-turn')
    expect(threadDimensions(M6).warnings).toEqual([])
    expect(threadDimensions({ ...M6, lengthMm: 2.5, starts: 3 }).warnings).toContain('shorter-than-one-turn')
  })

  it('accepts zero clearance, refuses a negative one', () => {
    expect(threadDimensions({ ...M6, clearanceMm: 0 }).clearanceMm).toBe(0)
    expect(errorOf(() => threadDimensions({ ...M6, clearanceMm: -0.1 })).param).toBe('clearanceMm')
  })

  it('refuses a chamfer deeper than the thread', () => {
    expect(threadDimensions({ ...M6, chamferMm: 0.5 }).chamferMm).toBe(0.5)
    expect(errorOf(() => threadDimensions({ ...M6, chamferMm: 0.6 })).param).toBe('chamferMm')
  })

  it.each([
    [{ majorDiameterMm: 0 }, 'majorDiameterMm'],
    [{ majorDiameterMm: Number.NaN }, 'majorDiameterMm'],
    [{ pitchMm: -1 }, 'pitchMm'],
    [{ lengthMm: 0 }, 'lengthMm'],
    [{ lengthMm: 1e9 }, 'lengthMm'],
    [{ starts: 0 }, 'starts'],
    [{ starts: 1.5 }, 'starts'],
    [{ starts: 99 }, 'starts'],
    [{ hand: 'both' }, 'hand'],
    [{ profile: 'whitworth' }, 'profile'],
  ])('refuses %o, naming %s', (patch, param) => {
    const error = errorOf(() => threadDimensions(/** @type {any} */ ({ ...M6, ...patch })))
    expect(error).toBeInstanceOf(ThreadParameterError)
    expect(error.param).toBe(param)
  })

  it('a missing required value is refused by name', () => {
    expect(errorOf(() => threadDimensions(/** @type {any} */ ({ majorDiameterMm: 6, pitchMm: 1 }))).param).toBe('lengthMm')
  })

  it('prefixes the op to every message', () => {
    expect(errorOf(() => threadDimensions({ ...M6, starts: 0 }, { op: 'thread.rod' })).message).toMatch(/^thread\.rod: /)
  })
})

describe('axialProfile and axialRadiusAt', () => {
  it.each(THREAD_PROFILES)('%s: crest centred on a = 0 at the major radius, root at the minor, one pitch periodic', (profile) => {
    const dims = threadDimensions({ ...M6, pitchMm: 1.5, profile })
    const rMajor = dims.majorDiameterMm / 2
    const rMinor = dims.minorDiameterMm / 2
    expect(axialRadiusAt(dims, 0)).toBeCloseTo(rMajor, 12)
    const period = axialProfile(dims)
    expect(period).toHaveLength(4)
    expect(period[0][1]).toBeCloseTo(rMinor, 12)
    for (const a of [-0.61, -0.2, 0.05, 0.3, 0.7]) {
      expect(axialRadiusAt(dims, a + 1.5)).toBeCloseTo(axialRadiusAt(dims, a), 12)
      expect(axialRadiusAt(dims, a)).toBeGreaterThanOrEqual(rMinor - 1e-12)
      expect(axialRadiusAt(dims, a)).toBeLessThanOrEqual(rMajor + 1e-12)
    }
  })

  it('buttress: the steep 7° flank is on the +a (+Z) side of the crest, the 45° one below it', () => {
    const dims = threadDimensions({ ...M6, pitchMm: 2, profile: 'buttress' })
    const half = dims.crestFlatMm / 2
    const rMajor = dims.majorDiameterMm / 2
    // Half the depth down each flank.
    expect(axialRadiusAt(dims, half + (dims.depthMm / 2) * Math.tan(7 * DEG))).toBeCloseTo(rMajor - dims.depthMm / 2, 9)
    expect(axialRadiusAt(dims, -half - (dims.depthMm / 2) * Math.tan(45 * DEG))).toBeCloseTo(rMajor - dims.depthMm / 2, 9)
  })

  it.each(THREAD_PROFILES)('%s: the clearance offset lies exactly clearanceMm from the profile, everywhere', (profile) => {
    const dims = threadDimensions({ ...M6, pitchMm: 1.5, profile, clearanceMm: 0.2 })
    const period = axialProfile(dims)
    for (let i = 0; i < 60; i++) {
      const a = -0.75 + (1.5 * i) / 60 + 0.0013
      const point = /** @type {[number, number]} */ ([a, axialRadiusAt(dims, a, 0.2)])
      expect(distanceToProfile(point, period, 1.5)).toBeCloseTo(0.2, 9)
    }
  })

  it('a zero offset is the profile itself', () => {
    const dims = threadDimensions(M6)
    for (const a of [-0.4, -0.1, 0.02, 0.33]) expect(axialRadiusAt(dims, a, 0)).toBe(axialRadiusAt(dims, a))
  })
})

describe('threadSection — the transverse section', () => {
  /** @param {[number, number][]} points */
  const radii = (points) => points.map(([, r]) => r)

  it('runs CCW: bearings non-decreasing from 0, inside one turn, at least segmentsPerTurn points', () => {
    const dims = threadDimensions(M6)
    const { points } = threadSection(dims, 'external')
    expect(points[0][0]).toBe(0)
    for (let i = 1; i < points.length; i++) expect(points[i][0]).toBeGreaterThanOrEqual(points[i - 1][0])
    expect(points.at(-1)?.[0]).toBeLessThan(TWO_PI)
    expect(points.length).toBeGreaterThanOrEqual(dims.segmentsPerTurn)
  })

  it('external: tooth 0 on +X, reaching the major radius and down to the minor', () => {
    const dims = threadDimensions(M6)
    const { points } = threadSection(dims, 'external')
    expect(points[0][1]).toBeCloseTo(3, 12)
    expect(Math.max(...radii(points))).toBeCloseTo(3, 12)
    expect(Math.min(...radii(points))).toBeCloseTo(dims.minorDiameterMm / 2, 12)
  })

  it('internal: the same thread grown by the clearance — the clearance lives on this side only', () => {
    const dims = threadDimensions({ ...M6, clearanceMm: 0.2 })
    const { points } = threadSection(dims, 'internal')
    expect(Math.max(...radii(points))).toBeCloseTo(3.2, 9)
    expect(Math.min(...radii(points))).toBeCloseTo(dims.minorDiameterMm / 2 + 0.2, 9)
    const external = threadSection(threadDimensions({ ...M6, clearanceMm: 0 }), 'external')
    expect(threadSection(dims, 'external')).toEqual(external)
  })

  it('maps bearing to axial position by the lead: r(θ) = R(∓θ·lead/2π), minus for a right hand', () => {
    for (const hand of /** @type {const} */ (['right', 'left'])) {
      const dims = threadDimensions({ ...M6, pitchMm: 1.5, starts: 2, hand, profile: 'buttress' })
      const sign = hand === 'right' ? -1 : 1
      for (const [theta, r] of threadSection(dims, 'external').points) {
        // Skip the exact corner bearings, where the section carries both one-sided limits.
        const a = (sign * theta * dims.leadMm) / TWO_PI
        if (Math.abs(axialRadiusAt(dims, a + 1e-7) - axialRadiusAt(dims, a - 1e-7)) > 1e-5) continue
        expect(r).toBeCloseTo(axialRadiusAt(dims, a), 9)
      }
    }
  })

  it('a left hand is the right hand’s section mirrored across X', () => {
    const right = threadSection(threadDimensions({ ...M6, profile: 'buttress', pitchMm: 1.5 }), 'external').points
    const left = threadSection(threadDimensions({ ...M6, profile: 'buttress', pitchMm: 1.5, hand: 'left' }), 'external').points
    const sample = (/** @type {[number, number][]} */ points, /** @type {number} */ theta) => {
      // Linear in bearing between neighbours — enough to compare two samplings of one curve.
      const t = ((theta % TWO_PI) + TWO_PI) % TWO_PI
      for (let i = 0; i < points.length; i++) {
        const [t0, r0] = points[i]
        const [t1, r1] = i + 1 < points.length ? points[i + 1] : [TWO_PI, points[0][1]]
        if (t >= t0 && t <= t1) return t1 === t0 ? r0 : r0 + ((r1 - r0) * (t - t0)) / (t1 - t0)
      }
      throw new Error('unreachable')
    }
    for (let i = 1; i < 50; i++) {
      const theta = 0.0371 + (TWO_PI * i) / 50
      expect(sample(left, theta)).toBeCloseTo(sample(right, -theta), 2)
    }
  })

  it('three starts: three teeth, the section repeating every third of a turn', () => {
    const dims = threadDimensions({ ...M6, starts: 3 })
    const { points } = threadSection(dims, 'external')
    const crests = points.filter(([, r]) => Math.abs(r - 3) < 1e-9).map(([theta]) => Math.round((theta / TWO_PI) * 3 * 100) / 100)
    // The crest flats sit round 0, 1/3 and 2/3 of a turn (as fractions × 3: about 0, 1, 2, and the wrap near 3).
    const sectors = new Set(crests.map((x) => Math.round(x) % 3))
    expect([...sectors].sort()).toEqual([0, 1, 2])
  })

  it.each(THREAD_PROFILES)('%s: no two neighbouring points nearer than minPointGapMm, except a radial edge’s pair', (profile) => {
    // Regression: an M20 × 40 internal buttress once had a corner and a crossing 0.2 µm apart,
    // inside the export's weld radius, which fused them and opened 384 edges.
    for (const side of /** @type {const} */ (['external', 'internal'])) {
      for (const params of [{ majorDiameterMm: 20, pitchMm: 2.5, lengthMm: 40 }, { ...M6, starts: 3 }]) {
        const dims = threadDimensions({ ...params, profile })
        const gapMm = minPointGapMm(dims)
        expect(gapMm).toBeGreaterThan(1e-4 * Math.max(dims.lengthMm, dims.majorDiameterMm) - 1e-15)
        const { points } = threadSection(dims, side)
        const xy = points.map(([theta, r]) => [r * Math.cos(theta), r * Math.sin(theta)])
        for (let i = 0; i < points.length; i++) {
          const j = (i + 1) % points.length
          if (points[i][0] === points[j][0]) continue
          expect(Math.hypot(xy[j][0] - xy[i][0], xy[j][1] - xy[i][1]), `${side} ${i}`).toBeGreaterThanOrEqual(gapMm)
        }
      }
    }
  })

  it('square: an upright flank becomes a radial edge — two points on one bearing', () => {
    const { points } = threadSection(threadDimensions({ ...M6, profile: 'square' }), 'external')
    let radial = 0
    for (let i = 1; i < points.length; i++) {
      if (points[i][0] === points[i - 1][0] && Math.abs(points[i][1] - points[i - 1][1]) > 0.4) radial++
    }
    expect(radial).toBe(2)
  })
})

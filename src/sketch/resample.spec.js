// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — fixture outlines are plain literals; the module under test types them.
import { describe, expect, it } from 'vitest'

import { loftRings, normalizeCcw, onStraightSide, resampleClosed, rotateToPlusX } from './resample.js'
import { wallsCross } from './loftWalls.js'
import { signedAreaMm2 } from './profile.js'

/** @param {number[][]} points */
function perimeter(points) {
  let total = 0
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index]
    const b = points[(index + 1) % points.length]
    total += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return total
}

/** @param {number[][]} points @param {number[]} target */
function hasPoint(points, target, tolerance) {
  return points.some((point) => Math.hypot(point[0] - target[0], point[1] - target[1]) <= tolerance)
}

const SQUARE = [
  [-10, -10],
  [10, -10],
  [10, 10],
  [-10, 10],
]

describe('normalizeCcw', () => {
  it('turns clockwise input counter-clockwise and leaves CCW alone', () => {
    const cw = [...SQUARE].reverse()
    expect(signedAreaMm2(cw)).toBeLessThan(0)
    expect(signedAreaMm2(normalizeCcw(cw))).toBeGreaterThan(0)
    expect(normalizeCcw(SQUARE)).toEqual(SQUARE)
  })
})

describe('rotateToPlusX', () => {
  it('starts at the vertex nearest the +X ray from the centroid, however the list was rotated', () => {
    const diamond = [
      [0, -10],
      [10, 0],
      [0, 10],
      [-10, 0],
    ]
    for (let shift = 0; shift < 4; shift += 1) {
      const rotated = [...diamond.slice(shift), ...diamond.slice(0, shift)]
      expect(rotateToPlusX(rotated)[0], `shift ${shift}`).toEqual([10, 0])
    }
  })
})

describe('resampleClosed', () => {
  it('keeps a square’s perimeter at 64 points', () => {
    const resampled = resampleClosed(SQUARE, 64)
    expect(resampled).toHaveLength(64)
    expect(perimeter(resampled)).toBeCloseTo(perimeter(SQUARE), 6)
  })

  it('keeps every corner, to within 0.01 mm, at any point count it uses', () => {
    for (const count of [4, 5, 9, 64]) {
      const resampled = resampleClosed(SQUARE, count)
      for (const corner of SQUARE) expect(hasPoint(resampled, corner, 0.01), `${count}: ${corner}`).toBe(true)
    }
  })

  it('never drops a corner to meet a smaller count: N below the vertex count is raised to it', () => {
    const resampled = resampleClosed(SQUARE, 3)
    expect(resampled).toHaveLength(4)
    for (const corner of SQUARE) expect(hasPoint(resampled, corner, 0.01)).toBe(true)
  })

  it('rejects an outline whose points are all collinear', () => {
    expect(() => resampleClosed([[0, 0], [5, 0], [10, 0]], 8)).toThrow(/encloses no area/)
  })
})

describe('loftRings', () => {
  const ring = (size) => [
    [-size, -size],
    [size, -size],
    [size, size],
    [-size, size],
  ]

  it('gives every slice the same count, CCW, starting toward +X, sorted by Z', () => {
    const rings = loftRings(
      [
        { zMm: 200, pointsMm: ring(5) },
        { zMm: 0, pointsMm: [...ring(10)].reverse() },
        { zMm: 100, pointsMm: ring(8) },
      ],
      0,
    )
    expect(rings.map((entry) => entry.zMm)).toEqual([0, 100, 200])
    const counts = new Set(rings.map((entry) => entry.pointsMm.length))
    expect(counts.size).toBe(1)
    for (const entry of rings) expect(signedAreaMm2(entry.pointsMm)).toBeGreaterThan(0)
  })

  it('rejects two slices at the same Z', () => {
    expect(() =>
      loftRings(
        [
          { zMm: 10, pointsMm: ring(5) },
          { zMm: 10, pointsMm: ring(6) },
        ],
        0,
      ),
    ).toThrow(/same Z/)
  })

  it('caps the resolution at 256 points', () => {
    const rings = loftRings(
      [
        { zMm: 0, pointsMm: ring(5) },
        { zMm: 10, pointsMm: ring(6) },
      ],
      10000,
    )
    expect(rings[0].pointsMm).toHaveLength(256)
  })
})

describe('loftRings with airfoils (TODO/sketch-008) — trailing edge to trailing edge, never inside out', () => {
  /** @param {number[][]} ring @param {number} by */
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  /** The index of the ring's trailing edge: its point farthest along +X. */
  const trailingEdgeOf = (ring) => ring.reduce((best, point, index) => (point[0] > ring[best][0] ? index : best), 0)
  /** The index of the ring's leading edge: its point farthest along −X. */
  const leadingEdgeOf = (ring) => ring.reduce((best, point, index) => (point[0] < ring[best][0] ? index : best), 0)
  /** Every point in chord fractions about the leading edge, so different chords compare. */
  const normalized = (ring) => {
    const le = ring[leadingEdgeOf(ring)]
    const te = ring[trailingEdgeOf(ring)]
    const chord = Math.hypot(te[0] - le[0], te[1] - le[1])
    return ring.map((point) => [(point[0] - le[0]) / chord, (point[1] - le[1]) / chord])
  }

  /** @param {number[][][]} rings */
  const worstMismatch = (a, b) => {
    const na = normalized(a)
    const nb = normalized(b)
    return Math.max(...na.map((point, index) => Math.hypot(point[0] - nb[index][0], point[1] - nb[index][1])))
  }

  it.each([
    ['same count, same start', 80, 80, 0],
    ['different counts', 80, 61, 0],
    ['different counts and a 180° start mismatch', 80, 61, 30],
    ['a start one vertex off', 80, 80, 1],
    ['a start one vertex back', 80, 80, 79],
  ])('%s: index i on the root is the same chord station on the tip', async (_label, rootPoints, tipPoints, rollBy) => {
    const { naca4 } = await import('./curves.js')
    const root = naca4('2412', 120, { points: rootPoints })
    const tip = roll(
      naca4('2412', 70, { points: tipPoints }).map(([x, y]) => [x + 30, y]),
      rollBy,
    )
    const [a, b] = loftRings(
      [
        { zMm: 0, pointsMm: root },
        { zMm: 200, pointsMm: tip },
      ],
      0,
    )
    expect(a.pointsMm).toHaveLength(b.pointsMm.length)
    expect(trailingEdgeOf(b.pointsMm)).toBe(trailingEdgeOf(a.pointsMm))
    expect(leadingEdgeOf(b.pointsMm)).toBe(leadingEdgeOf(a.pointsMm))
    // No station is further than 3 % of chord from its partner: the skin runs straight back.
    expect(worstMismatch(a.pointsMm, b.pointsMm)).toBeLessThan(0.03)
  })

  it('a 2° wash-in (Twist −2) on the tip keeps the trailing edges paired', async () => {
    const { naca4 } = await import('./curves.js')
    const turn = (ring, deg) => {
      const r = (deg * Math.PI) / 180
      return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
    }
    const [a, b] = loftRings(
      [
        { zMm: 0, pointsMm: naca4('4415', 120, { points: 80 }) },
        { zMm: 200, pointsMm: turn(naca4('4415', 70, { points: 64 }), -2) },
      ],
      0,
    )
    // Turned 2°, the tip's farthest +X point is an upper-surface station, not its trailing
    // edge — so find each trailing edge by where it is.
    const nearest = (ring, target) =>
      ring.reduce((best, point, index) => (Math.hypot(point[0] - target[0], point[1] - target[1]) < Math.hypot(ring[best][0] - target[0], ring[best][1] - target[1]) ? index : best), 0)
    const r = (-2 * Math.PI) / 180
    expect(nearest(b.pointsMm, [70 * Math.cos(r), 70 * Math.sin(r)])).toBe(nearest(a.pointsMm, [120, 0]))
  })

  it('still pairs squares corner to corner (the sketch-001 case is unchanged)', () => {
    const square = (size) => [
      [-size, -size],
      [size, -size],
      [size, size],
      [-size, size],
    ]
    const [a, b] = loftRings(
      [
        { zMm: 0, pointsMm: square(10) },
        { zMm: 50, pointsMm: roll(square(5), 2) },
      ],
      0,
    )
    a.pointsMm.forEach((point, index) => {
      expect(b.pointsMm[index][0] * 2).toBeCloseTo(point[0], 9)
      expect(b.pointsMm[index][1] * 2).toBeCloseTo(point[1], 9)
    })
  })
})

describe('loftRings joins matching corners, whatever the proportions (TODO/core-168)', () => {
  /** @param {number[][]} ring @param {number} by */
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  /** An L: corner at the origin, `w` × `h` overall, arms `t` thick. One corner is concave. */
  const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
  /** A plus sign: twelve corners, four of them concave. */
  const cross = (w, h, t) => [
    [w, -t], [w, t], [t, t], [t, h], [-t, h], [-t, t], [-w, t], [-w, -t], [-t, -t], [-t, -h], [t, -h], [t, -t],
  ]
  /** A rounded rectangle, each corner an arc of `steps` chords. */
  const rounded = (w, h, r, steps) =>
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) =>
      Array.from({ length: steps + 1 }, (_, step) => {
        const angle = ((quarter + step / steps) * Math.PI) / 2
        return [sx * (w / 2 - r) + r * Math.cos(angle), sy * (h / 2 - r) + r * Math.sin(angle)]
      }),
    )
  const oval = (n, rx, ry) =>
    Array.from({ length: n }, (_, index) => [rx * Math.cos((2 * Math.PI * index) / n), ry * Math.sin((2 * Math.PI * index) / n)])

  /** @param {number[][][]} outlines @param {number} [resolution] */
  const loft = (outlines, resolution = 0) =>
    loftRings(outlines.map((pointsMm, index) => ({ zMm: 6 * index, pointsMm })), resolution).map((ring) => ring.pointsMm)
  /** Volume of the straight-walled solid between rings 6 mm apart, by the prismatoid formula. */
  const volume = (rings) => {
    let total = 0
    for (let index = 1; index < rings.length; index += 1) {
      const [a, b] = [rings[index - 1], rings[index]]
      const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
      total += signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
    }
    return total
  }
  /** Every step along ring `a` runs the same way as the same step along ring `b`: flat walls. */
  const expectParallelSteps = (a, b) => {
    a.forEach((point, index) => {
      const next = (index + 1) % a.length
      const u = [a[next][0] - point[0], a[next][1] - point[1]]
      const v = [b[next][0] - b[index][0], b[next][1] - b[index][1]]
      expect(Math.abs(u[0] * v[1] - u[1] * v[0]), `step ${index}`).toBeLessThan(1e-9)
      expect(u[0] * v[0] + u[1] * v[1], `step ${index}`).toBeGreaterThan(0)
    })
  }

  it.each([
    ['20 × 10 to 16 × 6', rect(20, 10), rect(16, 6), 4, 872],
    ['20 × 10 to 16 × 8 (same proportions)', rect(20, 10), rect(16, 8), 4, 976],
    ['20 × 10 to 10 × 20', rect(20, 10), rect(10, 20), 4, 1300],
    ['20 × 10 to a 15 mm square', rect(20, 10), rect(15, 15), 4, 1300],
    ['an L to an L', ell(20, 30, 5), ell(30, 20, 8), 6, 225 + 4 * 282.75 + 336],
    ['a plus sign to a plus sign', cross(10, 10, 2), cross(12, 6, 3), 12, 144 + 4 * 165 + 180],
    ['a chamfered rectangle', rounded(20, 10, 2, 1), rounded(16, 6, 2, 1), 8, 192 + 4 * 136 + 88],
  ])('%s: corner to corner, with the exact volume', (_label, lower, upper, corners, exactMm3) => {
    const [a, b] = loft([lower, upper])
    expect(a).toHaveLength(corners)
    expect(b).toHaveLength(corners)
    for (const point of lower) expect(hasPoint(a, point, 1e-12)).toBe(true)
    for (const point of upper) expect(hasPoint(b, point, 1e-12)).toBe(true)
    expectParallelSteps(a, b)
    expect(volume([a, b])).toBeCloseTo(exactMm3, 6)
  })

  it('rounded rectangles with the same arcs join side to side, whatever the proportions', () => {
    for (const steps of [2, 4, 8, 16]) {
      for (const [lowerR, upperR] of [[2, 2], [3, 1], [1, 2]]) {
        for (const [w, h] of [[16, 6], [10, 20], [19, 9]]) {
          const label = `${steps} ${lowerR} ${upperR} ${w}×${h}`
          const [a, b] = loft([rounded(20, 10, lowerR, steps), rounded(w, h, upperR, steps)])
          expect(a, label).toHaveLength(4 * (steps + 1))
          expectParallelSteps(a, b)
        }
      }
    }
  })

  it('finds the same corners from any first vertex, in either winding, whichever slice is which', () => {
    for (const [upper, exactMm3] of [[rect(16, 6), 872], [rect(10, 20), 1300]]) {
      for (let first = 0; first < 4; first += 1) {
        for (let second = 0; second < 4; second += 1) {
          for (const flip of [false, true]) {
            const other = flip ? roll(upper, second).reverse() : roll(upper, second)
            const label = `${first} ${second} ${flip}`
            const up = loft([roll(rect(20, 10), first), other])
            expect(up[0], label).toHaveLength(4)
            expect(volume(up), label).toBeCloseTo(exactMm3, 6)
            const down = loft([other, roll(rect(20, 10), first)])
            expect(down[0], label).toHaveLength(4)
            expect(volume(down), label).toBeCloseTo(exactMm3, 6)
          }
        }
      }
    }
  })

  it('three slices, each a different proportion: four corners all the way up', () => {
    const rings = loft([rect(20, 10), rect(16, 6), rect(10, 20)])
    expect(rings.map((ring) => ring.length)).toEqual([4, 4, 4])
    // 6/6 × (96 + 4 × 13 × 13 + 200) for the upper half.
    expect(volume(rings)).toBeCloseTo(872 + 972, 6)
  })

  it('a rectangle pair stays corner to corner beside a slice of another shape, and that joint is as before', () => {
    const alone = loft([rect(16, 6), oval(16, 5, 5)])
    const rings = loft([rect(20, 10), rect(16, 6), oval(16, 5, 5)])
    expect(new Set(rings.map((ring) => ring.length)).size).toBe(1)
    expectParallelSteps(rings[0], rings[1])
    expect(volume(rings.slice(0, 2))).toBeCloseTo(872, 6)
    expect(volume(rings.slice(1))).toBeCloseTo(volume(alone), 6)
    // The same three the other way up. (The lowest slice sets the start, so this joint is its own.)
    const aloneOver = loft([oval(16, 5, 5), rect(16, 6)])
    const over = loft([oval(16, 5, 5), rect(16, 6), rect(20, 10)])
    expect(volume(over.slice(1))).toBeCloseTo(872, 6)
    expect(volume(over.slice(0, 2))).toBeCloseTo(volume(aloneOver), 6)
  })

  it('more points than corners split the same edge at the same place on every ring', () => {
    for (const resolution of [5, 7, 16, 256]) {
      const [a, b] = loft([rect(20, 10), rect(16, 6)], resolution)
      expect(a).toHaveLength(resolution)
      expect(b).toHaveLength(resolution)
      expectParallelSteps(a, b)
      expect(volume([a, b]), `${resolution}`).toBeCloseTo(872, 6)
    }
  })

  it('a repeated point changes nothing', () => {
    const doubled = [...rect(16, 6).slice(0, 2), [8, -3], ...rect(16, 6).slice(2)]
    expect(loft([rect(20, 10), doubled])).toEqual(loft([rect(20, 10), rect(16, 6)]))
  })

  it('the same count with corners in different places is not forced into order', () => {
    // A mid-side point below on one, above on the other: in order, corners would join mid-sides.
    const [a, b] = loft([
      [[-10, -5], [0, -5], [10, -5], [10, 5], [-10, 5]],
      [[-8, -3], [8, -3], [8, 3], [0, 3], [-8, 3]],
    ])
    expect(a.length).toBeGreaterThan(5)
    expect(volume([a, b])).toBeGreaterThan(860)
    // One corner cut off, at opposite ends.
    const chamfered = loft([
      [[-10, -5], [10, -5], [10, 2], [7, 5], [-10, 5]],
      [[-8, -1], [-6, -3], [8, -3], [8, 3], [-8, 3]],
    ])
    expect(chamfered[0].length).toBeGreaterThan(5)
  })

  it('a twist turns the walls and keeps the corners paired', () => {
    for (const deg of [-30, -10, 10, 30, 45]) {
      const [a, b] = loft([rect(20, 10), turn(rect(16, 6), deg)])
      expect(a, `${deg}`).toHaveLength(4)
      expect(b[a.findIndex((point) => point[0] > 0 && point[1] < 0)][0]).toBeCloseTo(turn([[8, -3]], deg)[0][0], 9)
    }
  })

  it('two airfoils of equal count, points bunched differently along the chord, still pair by distance', async () => {
    const { naca4 } = await import('./curves.js')
    const dense = naca4('2412', 1, { points: 256 })
    // Same outline, same count, points crowded towards one end of the list by `bunch`.
    const pick = (chordMm, bunch) =>
      Array.from({ length: 64 }, (_, index) => {
        const at = index / 64 + (bunch * Math.sin((2 * Math.PI * index) / 64)) / (2 * Math.PI)
        return dense[Math.round(at * 256) % 256].map((value) => value * chordMm)
      })
    const chordAt = (ring, chordMm) => ring.map((point) => point[0] / chordMm)
    const worst = (a, b) => Math.max(...a.map((value, index) => Math.abs(value - b[index])))
    for (const bunch of [-0.6, -0.3, 0.3, 0.6]) {
      const [root, tip] = [pick(120, 0), pick(70, bunch)]
      // By index these are a long way out: the skew sketch-008 removed.
      expect(worst(chordAt(root, 120), chordAt(tip, 70)), `${bunch}`).toBeGreaterThan(0.04)
      const [a, b] = loft([root, tip])
      expect(a.length, `${bunch}`).toBeGreaterThan(64)
      expect(worst(chordAt(a, 120), chordAt(b, 70)), `${bunch}`).toBeLessThan(0.015)
    }
  })

  it('smooth outlines keep the by-distance pairing: different sections, a circle to an ellipse', async () => {
    const { naca4 } = await import('./curves.js')
    for (const [lower, upper] of [
      [naca4('2412', 120), naca4('0012', 70)],
      [naca4('0024', 120), naca4('0006', 70)],
      [oval(64, 10, 10), oval(64, 15, 6)],
      [oval(24, 10, 10), oval(24, 15, 6)],
    ]) {
      expect(loft([lower, upper])[0].length).toBeGreaterThan(lower.length)
    }
  })

  it('starts at the matching corner where comparing by distance misses it', () => {
    // An L whose arm thins from 4.9 to 4.7 mm, and a hexagon squashed from 4.3 to 4.0 mm: below a
    // point, the by-distance start is one corner round and every wall would lean over.
    for (const thick of [4.9, 4.7, 3, 1]) {
      const [a, b] = loft([ell(20, 30, 5), ell(30, 20, thick)])
      expect(a, `${thick}`).toHaveLength(6)
      expectParallelSteps(a, b)
    }
    for (const half of [4.3, 4, 2]) {
      const [a, b] = loft([oval(6, 10, 10), oval(6, 14, half)])
      a.forEach((point, index) => expect(b[index][0] * 10, `${half}`).toBeCloseTo(point[0] * 14, 9))
    }
  })

  it('a real twist past 45° still turns the solid instead of slipping to the next corner', () => {
    for (const deg of [50, 60]) {
      const [a, b] = loft([rect(20, 10), turn(rect(16, 6), deg)])
      const lowRight = a.findIndex((point) => point[0] > 0 && point[1] < 0)
      expect(b[lowRight][0], `${deg}`).toBeCloseTo(turn([[8, -3]], deg)[0][0], 9)
    }
  })

  it('does not jump when a corner is dragged or nudged by rounding noise', () => {
    // Drag the top outline's far corner across, 0.01 mm at a time, from -4 to 24 mm: past square,
    // and past where the corner before it turns less than 25°.
    let last = NaN
    for (let step = -1200; step <= 1600; step += 1) {
      const upper = rect(16, 6)
      upper[2] = [8 + step * 0.01, 3]
      const rings = loft([rect(20, 10), upper])
      expect(rings[0], `${step}`).toHaveLength(4)
      const now = volume(rings)
      if (step > -1200) expect(Math.abs(now - last), `${step}`).toBeLessThan(0.2)
      last = now
    }
    for (const noise of [1e-12, 1e-9, 1e-6]) {
      const upper = rect(16, 6).map(([x, y], index) => [x + noise * (index % 2), y - noise * (index % 3)])
      expect(volume(loft([rect(20, 10), upper])), `${noise}`).toBeCloseTo(872, 3)
    }
  })
})

describe('loftRings looks past points on a straight side when it matches corners (TODO/core-172)', () => {
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const oval = (n, rx, ry) =>
    Array.from({ length: n }, (_, index) => [rx * Math.cos((2 * Math.PI * index) / n), ry * Math.sin((2 * Math.PI * index) / n)])
  /** `ring` with points added `share` of the way along sides. @param {[number, number][]} extras side, share: ascending */
  const withPoints = (ring, extras) =>
    ring.flatMap((point, side) => {
      const next = ring[(side + 1) % ring.length]
      return [point, ...extras.filter(([at]) => at === side).map(([, t]) => [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t])]
    })
  const loft = (outlines, resolution = 0) =>
    loftRings(outlines.map((pointsMm, index) => ({ zMm: 6 * index, pointsMm })), resolution).map((ring) => ring.pointsMm)
  const volume = (rings) => {
    let total = 0
    for (let index = 1; index < rings.length; index += 1) {
      const [a, b] = [rings[index - 1], rings[index]]
      const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
      total += signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
    }
    return total
  }
  /** Every wall between neighbouring rings is flat and none leans to another side. */
  const expectFlatWalls = (rings, label) => {
    for (let level = 1; level < rings.length; level += 1) {
      const [a, b] = [rings[level - 1], rings[level]]
      a.forEach((point, index) => {
        const next = (index + 1) % a.length
        const u = [a[next][0] - point[0], a[next][1] - point[1]]
        const v = [b[next][0] - b[index][0], b[next][1] - b[index][1]]
        expect(Math.abs(u[0] * v[1] - u[1] * v[0]), `${label} step ${index}`).toBeLessThan(1e-9)
        expect(u[0] * v[0] + u[1] * v[1], `${label} step ${index}`).toBeGreaterThan(0)
      })
    }
  }
  const expectKept = (rings, outlines) =>
    outlines.forEach((outline, level) => {
      for (const point of outline) expect(hasPoint(rings[level], point, 1e-12), `${level}: ${point}`).toBe(true)
    })

  describe('onStraightSide', () => {
    const flags = (ring) => onStraightSide(ring).map(Number).join('')

    it('finds the points in line with their side, wherever the list starts and whichever way it runs', () => {
      const ring = withPoints(rect(16, 6), [[0, 0.5], [2, 0.1], [2, 0.7], [3, 0.5]])
      expect(flags(ring)).toBe('01001101')
      for (let by = 0; by < ring.length; by += 1) {
        expect(flags(roll(ring, by)), `${by}`).toBe(roll([...'01001101'], by).join(''))
        expect(flags(roll(ring, by).reverse()), `${by}`).toBe(roll([...'01001101'], by).reverse().join(''))
      }
    })

    it('allows a thousandth of the side, at any size and any angle, and no more', () => {
      for (const sizeMm of [1e-3, 1, 1e4]) {
        for (const turnRad of [0, 0.7, 2]) {
          for (const [share, side] of [[0.5, 1], [0.5, -1], [0.1, 1], [0.93, -1]]) {
            // One side is 20 × sizeMm long; the point stands `off` of that away from it.
            const at = (off) =>
              flags(
                [[-10, -5], [-10 + 20 * share, -5 + side * 20 * off], [10, -5], [10, 5], [-10, 5]].map(([x, y]) => [
                  sizeMm * (x * Math.cos(turnRad) - y * Math.sin(turnRad)),
                  sizeMm * (x * Math.sin(turnRad) + y * Math.cos(turnRad)),
                ])
              )
            expect(at(0.99e-3), `${sizeMm} ${turnRad} ${share}`).toBe('01000')
            expect(at(1.01e-3), `${sizeMm} ${turnRad} ${share}`).toBe('00000')
          }
        }
      }
    })

    it('a bend made of many small steps is not a straight side, however small each step is', () => {
      // Each point is well inside the tolerance of its own neighbours; the bow as a whole is not.
      const bow = Array.from({ length: 41 }, (_, i) => [-10 + i / 2, -5 - 0.5 * Math.sin((Math.PI * i) / 40)])
      const found = onStraightSide([...bow, [10, 5], [-10, 5]])
      expect(found.some(Boolean)).toBe(false)
    })

    it('every point of a circle, an ellipse, a rounded rectangle and an airfoil is a corner', async () => {
      const { naca4 } = await import('./curves.js')
      const rounded = (steps) =>
        [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) =>
          Array.from({ length: steps + 1 }, (_, step) => {
            const angle = ((quarter + step / steps) * Math.PI) / 2
            return [sx * 8 + 2 * Math.cos(angle), sy * 3 + 2 * Math.sin(angle)]
          })
        )
      for (const count of [3, 7, 8, 15, 64, 256]) expect(flags(oval(count, 10, 10)), `${count}`).not.toContain('1')
      for (const count of [64, 256]) expect(flags(oval(count, 100, 1)), `${count}`).not.toContain('1')
      for (const steps of [1, 2, 8, 32]) expect(flags(rounded(steps)), `${steps}`).not.toContain('1')
      for (const code of ['0012', '2412', '4415', '6409', '0006', '2406']) {
        for (const points of [8, 9, 12, 20, 40, 80, 161, 256]) {
          expect(flags(naca4(code, 120, { points })), `${code} ${points}`).not.toContain('1')
        }
      }
      // A section with a dead flat underside, its points exactly in line.
      const flatBottomed = [...Array.from({ length: 21 }, (_, i) => [5 * i, 0]), ...Array.from({ length: 39 }, (_, i) => [97.5 - 2.5 * i, 12 * Math.sin((Math.PI * (i + 1)) / 40)])]
      expect(flags(flatBottomed)).not.toContain('1')
    })

    it('a gentle corner stays a corner, and does not stop the points on the other sides being found', () => {
      // The top turns by 11° at (0, 6). Eight points and more, but only five corners.
      const house = [[-10, -5], [10, -5], [10, 5], [0, 6], [-10, 5]]
      for (const count of [1, 2, 3, 6]) {
        const ring = withPoints(house, Array.from({ length: count }, (_, i) => [0, (i + 1) / (count + 1)]))
        expect(flags(ring), `${count}`).toBe(`0${'1'.repeat(count)}0000`)
      }
    })

    it('a side that goes back along itself turns round: its ends are corners', () => {
      // Out to 10 and back to 4 along the bottom, then on to the corner.
      expect(flags([[-10, -5], [6, -5], [0, -5], [10, -5], [10, 5], [-10, 5]])).toBe('000000')
      // A spike standing out of a side, there and back.
      expect(flags([[-10, -5], [0, -5], [0, -9], [0, -5], [10, -5], [10, 5], [-10, 5]])).toBe('0000000')
    })

    it('never leaves fewer than three corners: a sliver keeps all of its points', () => {
      expect(flags([[-10, 0], [10, 0], [0, 0.005]])).toBe('000')
      expect(flags([[-10, 0], [0, 0], [10, 0], [0, 0.005]])).toBe('0000')
      // A 0.05 mm foil, 100 mm long, still has four corners, and the point in its long side is found.
      expect(flags(withPoints(rect(100, 0.05), [[0, 0.5]]))).toBe('01000')
      // Three corners are enough.
      expect(flags(withPoints([[0, 0], [20, 0], [5, 12]], [[0, 0.5], [1, 0.25], [2, 0.5]]))).toBe('010101')
    })
  })

  it('16 × 6 with a point on one side over 20 × 10: the exact block, 872 mm³, nothing lost', () => {
    const upper = withPoints(rect(16, 6), [[0, 0.5]])
    const rings = loft([rect(20, 10), upper])
    expect(rings.map((ring) => ring.length)).toEqual([5, 5])
    expectKept(rings, [rect(20, 10), upper])
    expect(hasPoint(rings[0], [0, -5], 1e-12)).toBe(true)
    expectFlatWalls(rings, '')
    expect(volume(rings)).toBeCloseTo(872, 9)
  })

  it('on any side, at any share, from any first point, either way round, on either slice', () => {
    for (let side = 0; side < 4; side += 1) {
      for (const share of [1e-6, 1e-3, 0.02, 0.5, 0.81, 0.9999]) {
        const five = withPoints(rect(16, 6), [[side, share]])
        for (let first = 0; first < 5; first += 1) {
          for (const outline of [roll(five, first), roll(five, first).reverse()]) {
            const label = `${side} ${share} ${first}`
            for (const outlines of [[rect(20, 10), outline], [outline, rect(20, 10)]]) {
              const rings = loft(outlines)
              expect(rings[0], label).toHaveLength(5)
              expectKept(rings, outlines)
              expectFlatWalls(rings, label)
              expect(volume(rings), label).toBeCloseTo(872, 6)
            }
          }
        }
      }
    }
  })

  it('several on one side, on several sides, and on both outlines', () => {
    for (const [below, above, count] of [
      [[], [[0, 0.2], [0, 0.5], [0, 0.9]], 7],
      [[[1, 0.5]], [[0, 0.3], [3, 0.5]], 7],
      [[[0, 0.5]], [[0, 0.5], [2, 0.5]], 6],
      [[[0, 0.25], [2, 0.5]], [[0, 0.75]], 7],
      [[], [[0, 0.5], [1, 0.5], [2, 0.5], [3, 0.5]], 8],
      [[], Array.from({ length: 40 }, (_, i) => [i >> 3 & 3, ((i % 8) + 1) / 10]).filter(([s], i) => i < 32 && s < 4), 36],
    ]) {
      const outlines = [withPoints(rect(20, 10), below), withPoints(rect(16, 6), above)]
      const rings = loft(outlines)
      const label = JSON.stringify([below, above])
      expect(rings[0], label).toHaveLength(count)
      expectKept(rings, outlines)
      expectFlatWalls(rings, label)
      expect(volume(rings), label).toBeCloseTo(872, 6)
    }
  })

  it('three slices, whichever carries the points', () => {
    const plain = [rect(20, 10), rect(16, 6), rect(10, 20)]
    for (let carrier = 0; carrier < 3; carrier += 1) {
      const outlines = plain.map((ring, level) => (level === carrier ? withPoints(ring, [[1, 0.4], [3, 0.5]]) : ring))
      const rings = loft(outlines)
      expect(rings.map((ring) => ring.length), `${carrier}`).toEqual([6, 6, 6])
      expectKept(rings, outlines)
      expectFlatWalls(rings, `${carrier}`)
      expect(volume(rings), `${carrier}`).toBeCloseTo(872 + 972, 6)
    }
  })

  it('a slice of another shape in the same Loft does not undo it', () => {
    const five = withPoints(rect(16, 6), [[0, 0.5]])
    for (const outlines of [
      [rect(20, 10), five, oval(16, 5, 5)],
      [oval(16, 5, 5), rect(20, 10), five],
    ]) {
      const rings = loft(outlines)
      const lower = outlines.indexOf(five) - 1
      expect(new Set(rings.map((ring) => ring.length)).size).toBe(1)
      expect(volume(rings.slice(lower, lower + 2))).toBeCloseTo(872, 6)
      expectKept(rings, outlines)
    }
  })

  it('a triangle and an L, whose concave corner is a corner too', () => {
    const triangle = (w, h) => [[0, 0], [w, 0], [w / 4, h]]
    const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
    for (const [lower, upper] of [
      [triangle(20, 12), triangle(9, 14)],
      [ell(20, 30, 5), ell(30, 20, 8)],
    ]) {
      const exact = volume(loft([lower, upper]))
      const rings = loft([lower, withPoints(upper, [[1, 0.5], [lower.length - 1, 0.5]])])
      expect(rings[0]).toHaveLength(lower.length + 2)
      expect(volume(rings)).toBeCloseTo(exact, 6)
    }
  })

  it('a repeated point beside the extra one changes nothing', () => {
    const upper = [[-8, -3], [0, -3], [0, -3], [8, -3], [8, -3], [8, 3], [-8, 3]]
    expect(loft([rect(20, 10), upper])).toEqual(loft([rect(20, 10), withPoints(rect(16, 6), [[0, 0.5]])]))
  })

  it('a point typed a little off the line counts, keeps its place, and scales with the drawing', () => {
    const off = (mm) => [[-8, -3], [0, -3 - mm], [8, -3], [8, 3], [-8, 3]]
    const near = loft([rect(20, 10), off(0.01)])
    expect(near[0]).toHaveLength(5)
    expect(hasPoint(near[1], [0, -3.01], 1e-12)).toBe(true)
    // The bulge is a triangle 0.01 mm high on the 16 mm top side, and half as high on the 18 mm middle.
    expect(volume(near)).toBeCloseTo(872 + (0.01 * 16) / 2 + (4 * 0.005 * 18) / 2, 6)
    expect(loft([rect(20, 10), off(0.1)])[0].length).toBeGreaterThan(5)
    const scaled = (ring, by) => ring.map(([x, y]) => [x * by, y * by])
    for (const by of [1 / 1024, 1024]) {
      for (const mm of [0.0159, 0.0161]) {
        expect(loft([scaled(rect(20, 10), by), scaled(off(mm), by)])[0].length, `${by} ${mm}`).toBe(loft([rect(20, 10), off(mm)])[0].length)
      }
    }
  })

  it('more points than asked for by the outlines keep every wall flat', () => {
    for (const resolution of [3, 6, 17, 64, 256]) {
      const rings = loft([rect(20, 10), withPoints(rect(16, 6), [[0, 0.3]])], resolution)
      expect(rings[0]).toHaveLength(Math.max(5, resolution))
      expectFlatWalls(rings, `${resolution}`)
      expect(volume(rings), `${resolution}`).toBeCloseTo(872, 6)
    }
  })

  it('outlines whose corners still differ in number are joined by distance, as before', () => {
    // A rectangle with a mid-side point to a hexagon and to a circle: the extra point changes nothing
    // about how the corners are joined.
    const five = withPoints(rect(20, 10), [[0, 0.5]])
    for (const upper of [oval(6, 8, 8), oval(24, 8, 8)]) {
      const rings = loft([five, upper])
      expectKept(rings, [five, upper])
      expect(volume(rings)).toBeGreaterThan(0)
    }
  })

  it('a joint that already ran corner to corner is never lost to another slice', () => {
    // Five points below and in the middle, joined in order today; the rectangle on top must not
    // make the lower joint fall back to distance.
    const house = [[-10, -5], [10, -5], [10, 5], [0, 9], [-10, 5]]
    const five = withPoints(rect(16, 6), [[2, 0.5]])
    const alone = volume(loft([house, five]))
    expect(volume(loft([house, five, rect(12, 9)]).slice(0, 2))).toBeCloseTo(alone, 6)
  })
})

describe('loftRings looks past side points on slices of equal point counts too (TODO/core-180)', () => {
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
  const mirror = (ring) => ring.map(([x, y]) => [-x, y])
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  /** `ring` with points added `share` of the way along sides. @param {[number, number][]} extras side, share: ascending */
  const withPoints = (ring, extras) =>
    ring.flatMap((point, side) => {
      const next = ring[(side + 1) % ring.length]
      return [point, ...extras.filter(([at]) => at === side).map(([, t]) => [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t])]
    })
  const loft = (outlines, resolution = 0) =>
    loftRings(outlines.map((pointsMm, index) => ({ zMm: 6 * index, pointsMm })), resolution).map((ring) => ring.pointsMm)
  const volume = (rings) => {
    let total = 0
    for (let index = 1; index < rings.length; index += 1) {
      const [a, b] = [rings[index - 1], rings[index]]
      const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
      total += signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
    }
    return total
  }
  const expectKept = (rings, outlines, label = '') =>
    outlines.forEach((outline, level) => {
      for (const point of outline) expect(hasPoint(rings[level], point, 1e-12), `${label} ${level}: ${point}`).toBe(true)
    })

  it('5 points over 5, the extra ones on different sides: 872 mm³, nothing lost', () => {
    const outlines = [withPoints(rect(20, 10), [[0, 0.5]]), withPoints(rect(16, 6), [[2, 0.5]])]
    const rings = loft(outlines)
    expect(volume(rings)).toBeCloseTo(872, 9)
    expect(rings.map((ring) => ring.length)).toEqual([6, 6])
    expectKept(rings, outlines)
  })

  it('whichever sides carry the points, from any first point, either way round, mirrored, and upside down', () => {
    for (let below = 0; below < 4; below += 1) {
      for (let above = 0; above < 4; above += 1) {
        if (above === below) continue
        for (const share of [0.02, 0.5, 0.81]) {
          const lower = withPoints(rect(20, 10), [[below, 0.5]])
          const upper = withPoints(rect(16, 6), [[above, share]])
          for (let first = 0; first < 5; first += 1) {
            for (const drawn of [roll(upper, first), roll(upper, first).reverse()]) {
              for (const outlines of [[lower, drawn], [drawn, lower], [mirror(lower), mirror(drawn)]]) {
                const label = `${below} ${above} ${share} ${first}`
                const rings = loft(outlines)
                expect(volume(rings), label).toBeCloseTo(872, 6)
                expectKept(rings, outlines, label)
              }
            }
          }
        }
      }
    }
  })

  it('several points, spread unevenly over the sides: as without them', () => {
    const trapezoid = [[-9, -5], [9, -5], [5, 5], [-4, 5]]
    const triangle = [[0, 0], [20, 0], [5, 12]]
    for (const [lower, upper, below, above] of [
      [rect(20, 10), rect(16, 6), [[0, 0.3], [0, 0.6]], [[1, 0.5], [3, 0.5]]],
      [rect(20, 10), rect(10, 20), [[0, 0.5], [1, 0.5], [2, 0.5]], [[3, 0.2], [3, 0.5], [3, 0.8]]],
      [rect(20, 10), trapezoid, [[1, 0.5]], [[0, 0.5]]],
      [ell(20, 30, 5), ell(30, 20, 8), [[0, 0.4], [5, 0.5]], [[1, 0.5], [2, 0.5]]],
      [triangle, triangle.map(([x, y]) => [x / 2, y * 1.2]), [[0, 0.5]], [[2, 0.4]]],
    ]) {
      const outlines = [withPoints(lower, below), withPoints(upper, above)]
      expect(outlines[0]).toHaveLength(outlines[1].length)
      const rings = loft(outlines)
      const label = JSON.stringify([lower, below, above])
      expect(volume(rings), label).toBeCloseTo(volume(loft([lower, upper])), 6)
      expectKept(rings, outlines, label)
    }
  })

  it('three slices with the point on a different side of each', () => {
    const outlines = [withPoints(rect(20, 10), [[0, 0.5]]), withPoints(rect(16, 6), [[1, 0.5]]), withPoints(rect(10, 20), [[2, 0.4]])]
    const rings = loft(outlines)
    expect(volume(rings)).toBeCloseTo(872 + 972, 6)
    expectKept(rings, outlines)
  })

  it('also below a slice with another number of points', () => {
    // In order, the upper point beside a corner takes the lower corner's place: 871.4, and flat
    // enough to have passed for corner to corner.
    const outlines = [withPoints(rect(20, 10), [[0, 0.5]]), withPoints(rect(16, 6), [[1, 0.02]]), [[8, 0], [0, 8], [-8, 0]]]
    const rings = loft(outlines)
    expect(volume(rings.slice(0, 2))).toBeCloseTo(872, 6)
    expectKept(rings, outlines)
  })

  it('a slice’s Twist turns the same corners: 592 + 280 cos(twist)', () => {
    const lower = withPoints(rect(20, 10), [[0, 0.5]])
    const upper = withPoints(rect(16, 6), [[2, 0.5]])
    for (const deg of [-90, -64.7, -20, 5, 45, 64.7, 90]) {
      const [a, b] = loftRings([{ zMm: 0, pointsMm: lower }, { zMm: 6, pointsMm: turn(upper, deg), untwistedMm: upper }], 0)
      expect(volume([a.pointsMm, b.pointsMm]), `${deg}`).toBeCloseTo(592 + 280 * Math.cos((deg * Math.PI) / 180), 6)
    }
  })

  it('a repeated point beside the extra one changes nothing', () => {
    const lower = withPoints(rect(20, 10), [[0, 0.5]])
    const upper = withPoints(rect(16, 6), [[2, 0.5]])
    expect(loft([lower, [...upper, upper[4]]])).toEqual(loft([lower, upper]))
  })

  it('points drawn on the same sides are still joined one to one', () => {
    const lower = withPoints(rect(20, 10), [[0, 0.5], [1, 0.3]])
    const upper = withPoints(rect(16, 6), [[0, 0.25], [1, 0.5]])
    const rings = loft([lower, upper])
    expect(rings.map((ring) => ring.length)).toEqual([6, 6])
    expect(rings[1][rings[0].indexOf(rings[0].find((point) => point[0] === 0))]).toEqual([-4, -3])
    expect(volume(rings)).toBeCloseTo(872, 9)
  })

  it('a point drawn under a corner the other outline has and this one lacks still goes to it', () => {
    // A house over a rectangle with a point under the ridge: 5 corners and 4, so the point is meant.
    const house = [[-10, -5], [10, -5], [10, 5], [0, 9], [-10, 5]]
    const rings = loft([withPoints(rect(16, 6), [[2, 0.5]]), house])
    expect(rings.map((ring) => ring.length)).toEqual([5, 5])
    expect(rings[1][rings[0].findIndex((point) => point[0] === 0)]).toEqual([0, 9])
  })
})

describe('loftRings keeps a pair on its corners whatever the other slices are (TODO/core-195)', () => {
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const house = (w, h, ridge) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [0, h / 2 + ridge], [-w / 2, h / 2]]
  /** `ring` with a point added `share` of the way along one side. */
  const withPoint = (ring, side, share) => {
    const next = ring[(side + 1) % ring.length]
    const point = [ring[side][0] + (next[0] - ring[side][0]) * share, ring[side][1] + (next[1] - ring[side][1]) * share]
    return [...ring.slice(0, side + 1), point, ...ring.slice(side + 1)]
  }
  const loft = (outlines) => loftRings(outlines.map((pointsMm, index) => ({ zMm: 6 * index, pointsMm })), 0).map((ring) => ring.pointsMm)
  /** Of each pair, 6 mm tall. */
  const volumes = (rings) =>
    rings.slice(1).map((b, index) => {
      const a = rings[index]
      const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
      return signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
    })
  /** No drawn point lost, and no two stations at one place on both rings of a pair. */
  const expectWhole = (rings, outlines, label = '') => {
    outlines.forEach((outline, level) => {
      for (const point of outline) expect(hasPoint(rings[level], point, 1e-12), `${label} ${level}: ${point}`).toBe(true)
    })
    const stays = (ring, index) => Math.hypot(ring[index][0] - ring[(index + 1) % ring.length][0], ring[index][1] - ring[(index + 1) % ring.length][1]) < 1e-9
    rings.slice(1).forEach((ring, pair) => ring.forEach((_, index) => expect(stays(ring, index) && stays(rings[pair], index), `${label} ${pair} ${index}`).toBe(false)))
  }
  const [low, high] = [withPoint(rect(20, 10), 0, 0.5), withPoint(rect(16, 6), 2, 0.5)]

  it('two rectangles under a house: 872 mm³ as without their points, and the house on the point under its ridge', () => {
    const outlines = [low, high, house(12, 5, 3)]
    const rings = loft(outlines)
    expect(volumes(rings)[0]).toBeCloseTo(872, 6)
    expect(rings[2][rings[1].findIndex(([x, y]) => x === 0 && y === 3)]).toEqual([0, 5.5])
    expectWhole(rings, outlines)
  })

  it('from any first points, either way round, and with the house below', () => {
    for (let first = 0; first < 5; first += 1) {
      for (const lower of [roll(low, first), roll(low, first).reverse()]) {
        for (let from = 0; from < 5; from += 1) {
          const outlines = [lower, roll(high, from), house(12, 5, 3)]
          expect(volumes(loft(outlines))[0], `${first} ${from}`).toBeCloseTo(872, 6)
          expect(volumes(loft([...outlines].reverse()))[1], `${first} ${from} below`).toBeCloseTo(872, 6)
        }
      }
    }
  })

  it('pairs on both sides of the house', () => {
    const outlines = [withPoint(rect(24, 12), 0, 0.5), withPoint(rect(16, 12), 2, 0.5), house(16, 10, 4), withPoint(rect(14, 12), 2, 0.5), withPoint(rect(20, 6), 1, 0.5)]
    const rings = loft(outlines)
    expect(volumes(rings)[0]).toBeCloseTo(1440, 6)
    expect(volumes(rings)[3]).toBeCloseTo(900, 6)
    expectWhole(rings, outlines)
  })

  it('every pair above the house, not only the next one', () => {
    const outlines = [house(20, 10, 5), withPoint(rect(20, 12), 2, 0.5), withPoint(rect(10, 14), 3, 0.3), withPoint(rect(16, 6), 0, 0.6)]
    const rings = loft(outlines)
    expect(volumes(rings)[1]).toBeCloseTo(1160, 6)
    expect(volumes(rings)[2]).toBeCloseTo(756, 6)
    expectWhole(rings, outlines)
  })

  it('joins the points of a side at the same share of it, also when the pair below puts one elsewhere', () => {
    // The ridge is a quarter of the way along, its point halfway: sides that lean show any difference.
    const ridge = [[-10, -5], [10, -5], [10, 5], [5, 9], [-10, 5]]
    const trapezoid = [[-6, -5], [9, -4], [4, 5], [-4, 6]]
    for (const extra of [[], [rect(9, 12)]]) {
      const outlines = [ridge, withPoint(rect(18, 10), 2, 0.5), withPoint(trapezoid, 0, 0.4), ...extra]
      const [, plain, ...above] = volumes(loft([rect(20, 10), rect(18, 10), trapezoid, ...extra]))
      const [, now, ...nowAbove] = volumes(loft(outlines))
      expect(now).toBeCloseTo(plain, 6)
      nowAbove.forEach((volume, index) => expect(volume).toBeCloseTo(above[index], 6))
    }
  })
})

describe('loftRings looks past a point on a straight side of a rounded outline (TODO/core-181)', () => {
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const mirror = (ring) => ring.map(([x, y]) => [-x, y])
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  /** A rectangle whose corners have these radii, from the top right one on; 0 is a sharp corner. */
  const rounded = (w, h, radii, steps) =>
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) => {
      const r = radii[quarter]
      if (r === 0) return [[(sx * w) / 2, (sy * h) / 2]]
      return Array.from({ length: steps + 1 }, (_, step) => {
        const angle = ((quarter + step / steps) * Math.PI) / 2
        return [sx * (w / 2 - r) + r * Math.cos(angle), sy * (h / 2 - r) + r * Math.sin(angle)]
      })
    })
  /** Two straight sides and two half circles, `w` × `h` overall. */
  const slot = (w, h, steps) =>
    [1, -1].flatMap((end) =>
      Array.from({ length: steps + 1 }, (_, step) => {
        const angle = -Math.PI / 2 + (Math.PI * step) / steps
        return [end * ((w - h) / 2 + (h / 2) * Math.cos(angle)), (end * h * Math.sin(angle)) / 2]
      })
    )
  /** `ring` with a point `share` of the way along each of these sides, the longest side being 0. */
  const withPoints = (ring, extras) => {
    const length = (side) => {
      const next = ring[(side + 1) % ring.length]
      return Math.hypot(next[0] - ring[side][0], next[1] - ring[side][1])
    }
    const longest = ring.map((_, side) => side).sort((a, b) => length(b) - length(a) || a - b)
    return ring.flatMap((point, side) => {
      const next = ring[(side + 1) % ring.length]
      const shares = extras.filter(([at]) => longest[at] === side).map(([, share]) => share)
      return [point, ...shares.map((t) => [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t])]
    })
  }
  const loft = (outlines, resolution = 0) =>
    loftRings(outlines.map((pointsMm, index) => ({ zMm: 6 * index, pointsMm })), resolution).map((ring) => ring.pointsMm)
  const volume = (rings) => {
    let total = 0
    for (let index = 1; index < rings.length; index += 1) {
      const [a, b] = [rings[index - 1], rings[index]]
      const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
      total += signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
    }
    return total
  }
  const expectKept = (rings, outlines, label = '') =>
    outlines.forEach((outline, level) => {
      for (const point of outline) expect(hasPoint(rings[level], point, 1e-12), `${label} ${level}: ${point}`).toBe(true)
    })
  const all = (r) => [r, r, r, r]

  it('one point on one of two rounded rectangles: 850.915 mm³, as without it, nothing lost', () => {
    const lower = rounded(20, 10, all(2), 8)
    const upper = rounded(16, 6, all(2), 8)
    expect(volume(loft([lower, upper]))).toBeCloseTo(850.915, 3)
    const outlines = [lower, withPoints(upper, [[0, 0.5]])]
    const rings = loft(outlines)
    expect(volume(rings)).toBeCloseTo(850.915, 3)
    expect(rings.map((ring) => ring.length)).toEqual([37, 37])
    expectKept(rings, outlines)
  })

  it.each([
    ['rounded rectangles', rounded(20, 10, all(2), 4), rounded(10, 20, all(1.5), 4)],
    ['a chord either side of each corner', rounded(20, 10, all(3), 2), rounded(16, 6, all(1), 2)],
    ['fine arcs', rounded(60, 20, all(3), 32), rounded(20, 20, all(3), 32)],
    ['slots', slot(40, 10, 12), slot(18, 8, 12)],
    ['one rounded corner', rounded(20, 10, [3, 0, 0, 0], 8), rounded(12, 14, [2, 0, 0, 0], 8)],
    ['two rounded corners', rounded(20, 10, [3, 0, 3, 0], 8), rounded(12, 14, [2, 0, 4, 0], 8)],
  ])('%s: on either or both, at any share, from any first point, either way round, mirrored', (_label, lower, upper) => {
    const right = volume(loft([lower, upper]))
    for (const [below, above] of [[[], [[0, 0.5]]], [[[1, 0.1]], []], [[[0, 0.5]], [[1, 0.5]]], [[[0, 0.2], [0, 0.6]], [[1, 0.9]]]]) {
      const a = withPoints(lower, below)
      const b = withPoints(upper, above)
      for (const first of [0, 1, 5, 9]) {
        for (const drawn of [roll(b, first), roll(b, first).reverse()]) {
          for (const outlines of [[a, drawn], [drawn, a], [mirror(a), mirror(drawn)]]) {
            const label = JSON.stringify([below, above, first])
            const rings = loft(outlines)
            expect(volume(rings), label).toBeCloseTo(right, 6)
            expectKept(rings, outlines, label)
          }
        }
      }
    }
  })

  it('at any size, and typed to a hundredth of a millimetre', () => {
    const lower = rounded(20, 10, all(2), 8)
    const upper = rounded(10, 20, all(2), 8)
    const right = volume(loft([lower, upper]))
    for (const size of [1e-2, 1e3]) {
      const scale = (ring) => ring.map(([x, y]) => [x * size, y * size])
      const rings = loft([scale(lower), scale(withPoints(upper, [[0, 0.3]]))])
      expect(volume(rings) / size ** 2, `${size}`).toBeCloseTo(right, 6)
    }
    const typed = (ring) => ring.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
    expect(volume(loft([typed(lower), typed(withPoints(upper, [[0, 0.3]]))]))).toBeCloseTo(volume(loft([typed(lower), typed(upper)])), 6)
  })

  it('three slices, and a slice’s Twist', () => {
    const outlines = [rounded(20, 10, all(2), 4), rounded(16, 6, all(2), 4), rounded(10, 20, all(2), 4)]
    const drawn = outlines.map((outline, level) => withPoints(outline, [[level, 0.4]]))
    expect(volume(loft(drawn))).toBeCloseTo(volume(loft(outlines)), 6)
    const twisted = (lower, upper) =>
      volume(loftRings([{ zMm: 0, pointsMm: lower }, { zMm: 6, pointsMm: turn(upper, 40), untwistedMm: upper }], 0).map((ring) => ring.pointsMm))
    expect(twisted(outlines[0], drawn[1])).toBeCloseTo(twisted(outlines[0], outlines[1]), 6)
  })

  it('the first chord of a fine arc is not a point on the side beside it', () => {
    // It stands 0.0024 mm off a 25 mm side: well within a thousandth of the side, but at 2.8° to it.
    const lower = rounded(26, 10, all(0.5), 16)
    const upper = rounded(8, 12, all(0.5), 16)
    const right = volume(loft([lower, upper]))
    expect(loft([lower, upper])[0]).toHaveLength(68)
    expect(volume(loft([withPoints(lower, [[0, 0.5]]), upper]))).toBeCloseTo(right, 6)
  })

  it('the sampled flat underside of a section keeps its points, joined to its neighbour’s as they were', async () => {
    // A half ellipse over a flat side: corner to corner the sides match, but they do not run the same
    // way, so the points on the flat stay samples of the outline. The numbers are those before core-181.
    // Except the first, 480.196472 until core-192: both halves are even about x = 0, and were joined
    // leaning to one side of it. Corner to corner it would be 510.909.
    const section = (a, b, flat) => [
      ...Array.from({ length: 13 }, (_, i) => [a * Math.cos((Math.PI * i) / 12), b * Math.sin((Math.PI * i) / 12)]),
      ...Array.from({ length: flat }, (_, i) => [-a + (2 * a * (i + 1)) / (flat + 1), 0]),
    ]
    expect(volume(loft([section(12, 3, 5), section(5, 11, 3)]))).toBeCloseTo(482.194969, 6)
    const { naca4 } = await import('./curves.js')
    const flat = (code, chordMm) => naca4(code, chordMm, { points: 40 }).map(([x, y]) => [x, Math.max(y, 0)])
    expect(volume(loft([flat('4412', 120), flat('2415', 70)]))).toBeCloseTo(3693.341104, 6)
  })
})

describe('loftRings matches corners before a slice’s Twist (TODO/core-173)', () => {
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  const regular = (n, radius) =>
    Array.from({ length: n }, (_, index) => [radius * Math.cos((2 * Math.PI * index) / n), radius * Math.sin((2 * Math.PI * index) / n)])
  const twisted = (zMm, ring, deg) => ({ zMm, pointsMm: turn(ring, deg), untwistedMm: ring })
  const plain = (zMm, pointsMm) => ({ zMm, pointsMm })
  const expectSame = (ring, want, label) => {
    expect(ring, label).toHaveLength(want.length)
    ring.forEach((point, index) => {
      expect(point[0], `${label} x${index}`).toBeCloseTo(want[index][0], 9)
      expect(point[1], `${label} y${index}`).toBeCloseTo(want[index][1], 9)
    })
  }

  it('gives the untwisted rings, turned: polygons, an L, side points and wings with washout', async () => {
    const { naca4 } = await import('./curves.js')
    const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
    const pairs = [
      [rect(20, 10), rect(16, 6)],
      [rect(20, 20), rect(20, 20)],
      [rect(20, 10), [[-8, -3], [0, -3], [8, -3], [8, 3], [-8, 3]]],
      [ell(20, 20, 5), ell(16, 16, 4)],
      [regular(3, 10), regular(3, 8)],
      [naca4('2412', 120, { points: 60 }), naca4('2412', 70, { points: 47 })],
      [naca4('4415', 120, { points: 60 }), naca4('0012', 60, { points: 60 })],
    ]
    for (const [index, [lower, upper]] of pairs.entries()) {
      const [a, b] = loftRings([plain(0, lower), plain(6, upper)], 0)
      // The last pair is a cambered wing to a thin symmetric tip: its walls cross before −40°.
      for (const deg of index === 6 ? [0.5, -2, 5, -8, 20, -20] : [0.5, -2, 5, -8, 44, 46, -64.7, 90, -90, 120]) {
        const label = `pair ${index} at ${deg}°`
        const [low, high] = loftRings([plain(0, lower), twisted(6, upper, deg)], 0)
        expectSame(low.pointsMm, a.pointsMm, label)
        expectSame(high.pointsMm, turn(b.pointsMm, deg), label)
      }
    }
  })

  it('equal twists on every slice turn the whole Loft', () => {
    const rings = [rect(20, 10), regular(5, 9), rect(8, 14)]
    const still = loftRings(rings.map((ring, index) => plain(6 * index, ring)), 0)
    const turned = loftRings(rings.map((ring, index) => twisted(6 * index, ring, 77)), 0)
    still.forEach((ring, index) => expectSame(turned[index].pointsMm, turn(ring.pointsMm, 77), `slice ${index}`))
  })

  it('a twisted circle is matched as it stands, down to the fewest points one is drawn with', () => {
    for (const count of [12, 16, 32, 64]) {
      for (const deg of [7, 90, 200]) {
        const ring = turn(regular(count, 8), deg)
        for (const lower of [regular(count, 10), rect(20, 10)]) {
          expect(loftRings([plain(0, lower), twisted(6, regular(count, 8), deg)], 0)).toEqual(loftRings([plain(0, lower), plain(6, ring)], 0))
        }
      }
    }
    // An outline whose points all lie on a circle but leave a flat is not round: its turn shows.
    const flat = regular(16, 8).filter((_, index) => index < 5 || (index > 7 && index < 13))
    const [, still] = loftRings([plain(0, flat), plain(6, flat)], 0)
    const [, turned] = loftRings([plain(0, flat), twisted(6, flat, 90)], 0)
    expectSame(turned.pointsMm, turn(still.pointsMm, 90), 'flats')
  })

  it('goes back to matching as it stands where the walls would cross, for that pair only', () => {
    for (const deg of [150, 180, -170]) {
      expect(loftRings([plain(0, rect(20, 10)), twisted(6, rect(16, 6), deg)], 0), `${deg}°`).toEqual(
        loftRings([plain(0, rect(20, 10)), plain(6, turn(rect(16, 6), deg))], 0)
      )
    }
    const [, middle, top] = loftRings([plain(0, rect(20, 10)), twisted(6, rect(16, 6), 180), twisted(12, rect(20, 10), 260)], 0)
    const [low, high] = loftRings([plain(0, rect(16, 6)), twisted(6, rect(20, 10), 80)], 0)
    const at = middle.pointsMm.findIndex((point) => Math.hypot(point[0] + low.pointsMm[0][0], point[1] + low.pointsMm[0][1]) < 1e-9)
    expect(at).toBeGreaterThanOrEqual(0)
    const start = turn(high.pointsMm, 180)[0]
    expect(top.pointsMm[at][0]).toBeCloseTo(start[0], 9)
    expect(top.pointsMm[at][1]).toBeCloseTo(start[1], 9)
  })
})

describe('loftRings reports the pairs whose Twist it could not follow (TODO/ui-230)', () => {
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  const circle = Array.from({ length: 32 }, (_, index) => [8 * Math.cos((2 * Math.PI * index) / 32), 8 * Math.sin((2 * Math.PI * index) / 32)])
  const slice = (zMm, ring, deg = 0) => (deg ? { zMm, pointsMm: turn(ring, deg), untwistedMm: ring } : { zMm, pointsMm: ring })
  const reported = (rings) => {
    let pairs = null
    loftRings(rings, 0, (lower) => {
      pairs = lower
    })
    return pairs
  }

  it('reports the rectangle pair at 150 degrees either way, and nothing at 90', () => {
    for (const sign of [1, -1]) {
      expect(reported([slice(0, rect(20, 10)), slice(6, rect(16, 6), sign * 150)])).toEqual([0])
      expect(reported([slice(0, rect(20, 10)), slice(6, rect(16, 6), sign * 90)])).toBeNull()
    }
    expect(reported([slice(0, rect(20, 10)), slice(6, rect(16, 6))])).toBeNull()
  })

  it('counts the pairs from the bottom, whatever order the slices come in', () => {
    // Bottom to top: 0° → 30° (followed), 30° → 180° (not), 180° → 30° (not).
    const rings = [slice(12, rect(20, 10), 180), slice(0, rect(20, 10)), slice(18, rect(16, 6), 30), slice(6, rect(16, 6), 30)]
    expect(reported(rings)).toEqual([1, 2])
  })

  it('is cleared by a slice in between with a Twist halfway, whichever of the outlines it has', () => {
    for (const middle of [rect(20, 10), rect(16, 6), rect(18, 8)]) {
      expect(reported([slice(0, rect(20, 10)), slice(3, middle, 75), slice(6, rect(16, 6), 150)])).toBeNull()
    }
  })

  it('does not report a circle, which is followed by being the same circle turned', () => {
    expect(reported([slice(0, rect(20, 10)), slice(6, circle, 150)])).toBeNull()
  })
})

describe('loftRings joins a mirrored Loft as the mirror image of the original (TODO/core-178)', () => {
  /** A seeded generator (mulberry32), so a failure names a pair that can be made again. */
  const seeded = (seed) => {
    let state = seed >>> 0
    return () => {
      state = (state + 0x6d2b79f5) | 0
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
    }
  }
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
  const regular = (n, radius) =>
    Array.from({ length: n }, (_, index) => [radius * Math.cos((2 * Math.PI * index) / n), radius * Math.sin((2 * Math.PI * index) / n)])
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  /** An irregular outline of `n` corners round the origin, no two at the same angle. */
  const irregular = (random, n) => {
    const from = 2 * Math.PI * random()
    const [w, h] = [6 + 10 * random(), 6 + 10 * random()]
    return Array.from({ length: n }, (_, index) => {
      const angle = from + ((index + 0.1 + 0.8 * random()) * 2 * Math.PI) / n
      const reach = 0.5 + 0.5 * random()
      return [w * reach * Math.cos(angle), h * reach * Math.sin(angle)]
    })
  }
  /** `ring` with a point part way along one of its sides. */
  const withSidePoint = (random, ring) => {
    const side = Math.floor(random() * ring.length)
    const share = 0.1 + 0.8 * random()
    const [a, b] = [ring[side], ring[(side + 1) % ring.length]]
    return [...ring.slice(0, side + 1), [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share], ...ring.slice(side + 1)]
  }
  const corners = (random) => 3 + Math.floor(random() * 7)

  // The app has no mirror tool in a sketch: a mirrored Loft is the same outlines drawn mirrored, point
  // for point, which turns their winding round, with each Twist the other way.
  const MIRRORS = { 'left to right': ([x, y]) => [-x, y], 'top to bottom': ([x, y]) => [x, -y] }
  /** @param {{ ring: number[][], deg?: number }[]} outlines */
  const loft = (outlines) =>
    loftRings(
      outlines.map(({ ring, deg }, index) => ({ zMm: 6 * index, pointsMm: deg ? turn(ring, deg) : ring, ...(deg ? { untwistedMm: ring } : {}) })),
      0,
    ).map((ring) => ring.pointsMm)
  const mirrored = (outlines, flip) => outlines.map(({ ring, deg }) => ({ ring: ring.map(flip), deg: deg ? -deg : 0 }))
  /** Whether two Lofts join the same points to each other, wherever their lists start. */
  const sameJoins = (one, other) => {
    const joins = (rings) => rings[0].map((_, index) => rings.flatMap((ring) => ring[index]))
    const [a, b] = [joins(one), joins(other)]
    const within = (join, list) => list.some((item) => item.every((value, axis) => Math.abs(value - join[axis]) < 1e-6))
    return a.length === b.length && a.every((join) => within(join, b)) && b.every((join) => within(join, a))
  }
  const volume = ([a, b]) => {
    const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
    return signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
  }
  /** How many of `count` seeded Lofts are not mirrored by mirroring their outlines. */
  const notMirrored = (make, flip, count = 150) => {
    const random = seeded(178)
    let missed = 0
    for (let index = 0; index < count; index += 1) {
      const outlines = make(random)
      const built = loft(outlines).map((ring) => ring.map(flip))
      if (!sameJoins(built, loft(mirrored(outlines, flip)))) missed += 1
    }
    return missed
  }

  const PAIRS = {
    'equal counts': (random) => {
      const n = corners(random)
      return [{ ring: irregular(random, n) }, { ring: irregular(random, n) }]
    },
    'different counts': (random) => [{ ring: irregular(random, corners(random)) }, { ring: irregular(random, corners(random)) }],
    'points on straight sides': (random) => [
      { ring: irregular(random, corners(random)) },
      { ring: withSidePoint(random, irregular(random, corners(random))) },
    ],
    'a Twist': (random) => [
      { ring: irregular(random, corners(random)) },
      { ring: irregular(random, corners(random)), deg: 360 * random() - 180 },
    ],
    'a rectangle below': (random) => [{ ring: rect(8 + 12 * random(), 8 + 12 * random()) }, { ring: irregular(random, corners(random)) }],
    'a circle below': (random) => [{ ring: regular(48, 8) }, { ring: irregular(random, corners(random)) }],
  }
  for (const [mirror, flip] of Object.entries(MIRRORS)) {
    it.each(Object.entries(PAIRS))(`random pairs mirrored ${mirror}: %s`, (_label, make) => {
      expect(notMirrored(make, flip)).toBe(0)
    })
  }

  it('an L under a rectangle is not pinched whichever way the L faces', () => {
    const lower = ell(15, 20, 4)
    for (const flip of [(point) => point, ...Object.values(MIRRORS), ([x, y]) => [-x, -y]]) {
      expect(volume(loft([{ ring: lower.map(flip) }, { ring: rect(16, 6).map(flip) }]))).toBeCloseTo(703.127, 3)
    }
  })

  it('an L drawn turned over the same L, smaller, keeps corner over corner', () => {
    const lower = ell(18, 12, 4)
    for (const deg of [-60, -45, -20, 20, 45, 60]) {
      const upper = turn(lower.map(([x, y]) => [0.7 * x, 0.7 * y]), deg)
      const [a, b] = loft([{ ring: lower }, { ring: upper }])
      expect(a, `${deg}°`).toHaveLength(6)
      lower.forEach((point, corner) => {
        const at = a.findIndex((other) => Math.hypot(other[0] - point[0], other[1] - point[1]) < 1e-9)
        expect(Math.hypot(b[at][0] - upper[corner][0], b[at][1] - upper[corner][1]), `${deg}° corner ${corner}`).toBeLessThan(1e-9)
      })
    }
  })

  it('joins the same points whichever corner of the rectangle below was drawn first', () => {
    const random = seeded(7)
    for (let index = 0; index < 60; index += 1) {
      const lower = rect(8 + 12 * random(), 8 + 12 * random())
      const upper = { ring: irregular(random, corners(random)) }
      const built = loft([{ ring: lower }, upper])
      for (const by of [1, 2, 3]) expect(sameJoins(built, loft([{ ring: roll(lower, by) }, upper])), `${index} from ${by}`).toBe(true)
    }
  })

  it('a wing drawn facing the other way still runs trailing edge to trailing edge', async () => {
    const { naca4 } = await import('./curves.js')
    const facing = MIRRORS['left to right']
    for (const closedTrailingEdge of [true, false]) {
      for (const [root, tip] of [['2412', '0012'], ['4415', '2412'], ['6409', '0006']]) {
        for (const points of [20, 61, 80]) {
          const outlines = [
            { ring: naca4(root, 120, { points: 60, closedTrailingEdge }) },
            { ring: naca4(tip, 70, { points, closedTrailingEdge }), deg: -2 },
          ]
          const label = `${root} ${tip} ${points} ${closedTrailingEdge}`
          const built = loft(outlines)
          const other = loft(mirrored(outlines, facing))
          // By volume: where two points nearly share a station, which of them merge can differ.
          expect(Math.abs(volume(other) / volume(built) - 1), label).toBeLessThan(1e-5)
          // The bottom ring's first point: the trailing edge, now at the far left.
          expect(other[0][0][0], label).toBeCloseTo(-120, 1)
        }
      }
    }
  })

  it('three slices mirror to within a ten-thousandth of their volume', () => {
    const random = seeded(3)
    const solid = (rings) => volume([rings[0], rings[1]]) + volume([rings[1], rings[2]])
    for (let index = 0; index < 100; index += 1) {
      const outlines = [0, 1, 2].map(() => ({ ring: irregular(random, corners(random)) }))
      const built = solid(loft(outlines))
      for (const flip of Object.values(MIRRORS)) {
        expect(Math.abs(solid(loft(mirrored(outlines, flip))) / built - 1), `${index}`).toBeLessThan(1e-4)
      }
    }
  })

  // A zero-area bottom outline has no centre of area, so no start can be weighed up.
  it.each([
    ['points on one line', Array.from({ length: 12 }, (_, at) => [at, 0])],
    ['one point repeated', Array.from({ length: 10 }, () => [1, 1])],
    ['a bow tie', [[0, 0], [10, 10], [10, 0], [0, 10]]],
  ])('still refuses a bottom outline of %s in plain words', (_, flat) => {
    expect(() => loft([{ ring: flat }, { ring: rect(10, 5) }])).toThrow(/encloses no area/)
  })

  it('outlines that are their own mirror image keep the start they had: farthest +X', async () => {
    const { naca4 } = await import('./curves.js')
    for (const [lower, upper, first] of [
      [rect(20, 10), rect(16, 6), [10, -5]],
      [rect(20, 10), regular(48, 6), [10, -5]],
      [regular(48, 6), rect(20, 10), [6, 0]],
      [rect(20, 20), regular(4, 10), [10, -10]],
      [regular(6, 10), regular(5, 8), [10, 0]],
      [naca4('2412', 120, { points: 60 }), naca4('0012', 70, { points: 47 }), [120, 0]],
    ]) {
      const [start] = loft([{ ring: lower }, { ring: upper }])[0]
      expect(start[0]).toBeCloseTo(first[0], 6)
      expect(start[1]).toBeCloseTo(first[1], 6)
    }
  })
})

describe('loftRings joins the same corners whichever way both outlines face (TODO/core-191)', () => {
  /** A seeded generator (mulberry32), so a failure names a pair that can be made again. */
  const seeded = (seed) => {
    let state = seed >>> 0
    return () => {
      state = (state + 0x6d2b79f5) | 0
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
    }
  }
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const ell = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]]
  const regular = (n, radius) =>
    Array.from({ length: n }, (_, index) => [radius * Math.cos((2 * Math.PI * index) / n), radius * Math.sin((2 * Math.PI * index) / n)])
  /** A gear-like outline: every corner real, and one tooth tip in two on its hull. */
  const toothed = (teeth, radius) =>
    Array.from({ length: 2 * teeth }, (_, index) => {
      const angle = (Math.PI * index) / teeth
      const reach = index % 2 ? 0.6 * radius : radius
      return [reach * Math.cos(angle), reach * Math.sin(angle)]
    })
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  /** `ring` mirrored in a line through the origin at `deg` to X. */
  const mirrorAt = (ring, deg) => turn(ring.map(([x, y]) => [x, -y]), 2 * deg)
  const scaled = (ring, by) => ring.map(([x, y]) => [by * x, by * y])
  const irregular = (random, n) => {
    const from = 2 * Math.PI * random()
    const [w, h] = [6 + 10 * random(), 6 + 10 * random()]
    return Array.from({ length: n }, (_, index) => {
      const angle = from + ((index + 0.1 + 0.8 * random()) * 2 * Math.PI) / n
      const reach = 0.5 + 0.5 * random()
      return [w * reach * Math.cos(angle), h * reach * Math.sin(angle)]
    })
  }
  const withMiddle = (ring, side) => {
    const [a, b] = [ring[side], ring[(side + 1) % ring.length]]
    return [...ring.slice(0, side + 1), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...ring.slice(side + 1)]
  }
  const corners = (random) => 3 + Math.floor(random() * 7)

  /** @param {{ ring: number[][], deg?: number }[]} outlines */
  const loft = (outlines) =>
    loftRings(
      outlines.map(({ ring, deg }, index) => ({ zMm: 6 * index, pointsMm: deg ? turn(ring, deg) : ring, ...(deg ? { untwistedMm: ring } : {}) })),
      0,
    ).map((ring) => ring.pointsMm)
  /** How both outlines are moved together, with the Twist the move leaves them. */
  const MOVES = {
    'turned 90°': { ring: (ring) => turn(ring, 90), twist: 1 },
    'turned 33°': { ring: (ring) => turn(ring, 33), twist: 1 },
    'mirrored in a line at 45°': { ring: (ring) => mirrorAt(ring, 45), twist: -1 },
    'mirrored in a line at 17°': { ring: (ring) => mirrorAt(ring, 17), twist: -1 },
  }
  const moved = (outlines, move) => outlines.map(({ ring, deg }) => ({ ring: move.ring(ring), deg: deg ? move.twist * deg : 0 }))
  const sameJoins = (one, other) => {
    const joins = (rings) => rings[0].map((_, index) => rings.flatMap((ring) => ring[index]))
    const [a, b] = [joins(one), joins(other)]
    const within = (join, list) => list.some((item) => item.every((value, axis) => Math.abs(value - join[axis]) < 1e-6))
    return a.length === b.length && a.every((join) => within(join, b)) && b.every((join) => within(join, a))
  }
  const volume = ([a, b]) => {
    const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
    return signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
  }

  const PAIRS = {
    'equal counts': (random) => {
      const n = corners(random)
      return [{ ring: irregular(random, n) }, { ring: irregular(random, n) }]
    },
    'different counts': (random) => [{ ring: irregular(random, corners(random)) }, { ring: irregular(random, corners(random)) }],
    'points on straight sides': (random) => [
      { ring: withMiddle(irregular(random, corners(random)), 1) },
      { ring: withMiddle(irregular(random, corners(random)), 0) },
    ],
    'a Twist': (random) => [
      { ring: irregular(random, corners(random)) },
      { ring: irregular(random, corners(random)), deg: 360 * random() - 180 },
    ],
    'a rectangle below': (random) => [{ ring: rect(8 + 12 * random(), 8 + 12 * random()) }, { ring: irregular(random, corners(random)) }],
    'a square below': (random) => [{ ring: rect(12, 12) }, { ring: irregular(random, corners(random)) }],
    'an L drawn turned over the same L': (random) => {
      const lower = ell(12 + 18 * random(), 12 + 18 * random(), 3 + 5 * random())
      return [{ ring: lower }, { ring: turn(scaled(lower, 0.7), 360 * random() - 180) }]
    },
  }
  for (const [name, move] of Object.entries(MOVES)) {
    it.each(Object.entries(PAIRS))(`random pairs ${name}: %s`, (_label, make) => {
      const random = seeded(191)
      let missed = 0
      for (let index = 0; index < 100; index += 1) {
        const outlines = make(random)
        if (!sameJoins(loft(outlines).map(move.ring), loft(moved(outlines, move)))) missed += 1
      }
      expect(missed).toBe(0)
    })
  }

  it('a wing starts at its trailing edge whichever way it points', async () => {
    const { naca4 } = await import('./curves.js')
    for (const closedTrailingEdge of [true, false]) {
      const outlines = [
        { ring: naca4('2412', 120, { points: 60, closedTrailingEdge }) },
        { ring: naca4('0012', 70, { points: 47, closedTrailingEdge }), deg: -2 },
      ]
      const built = loft(outlines)
      for (const [name, move] of Object.entries(MOVES)) {
        const other = loft(moved(outlines, move))
        // By volume: where two points nearly share a station, which of them merge can differ.
        expect(Math.abs(volume(other) / volume(built) - 1), name).toBeLessThan(1e-5)
        const [edge] = move.ring([[120, 0]])
        // Within the blunt edge's half thickness, 0.15 mm.
        expect(Math.hypot(other[0][0][0] - edge[0], other[0][0][1] - edge[1]), name).toBeLessThan(0.2)
      }
    }
  })

  it('a drawn turn is not settled by rounding where the steps of two Ls cancel out', () => {
    // Joined three corners on, an L's steps cancel exactly, so no turn fits them best.
    for (const [w, h, t, deg, exactMm3] of [[14, 12, 4, -120, 374.3], [14, 12, 6, 120, 477.2], [14, 15, 4, -130, 408.45]]) {
      const lower = ell(w, h, t)
      const upper = turn(scaled(lower, 0.7), deg)
      for (const facing of [0, 33, 90, 127, 180, 200, 300]) {
        const rings = loft([{ ring: turn(lower, facing) }, { ring: turn(upper, facing) }])
        expect(volume(rings), `${w} × ${h} × ${t} at ${facing}°`).toBeCloseTo(exactMm3, 0)
        expect(wallsCross(rings[0], rings[1]), `${w} × ${h} × ${t} at ${facing}°`).toBe(false)
      }
    }
  })

  it('passes over a start whose walls would cross for one whose walls do not', () => {
    // Sound before there were more starts to choose from: the least travel of them all crosses.
    for (const [w, h, t, deg] of [[20, 22, 6, -110], [22, 20, 6, 110], [12, 12, 8, 130], [20, 26, 4, -120]]) {
      const lower = ell(w, h, t)
      const [a, b] = loft([{ ring: lower }, { ring: turn(scaled(lower, 0.7), deg) }])
      expect(wallsCross(a, b), `${w} × ${h} × ${t}`).toBe(false)
    }
  })

  it('a point in the middle of a side is never taken for a corner, at an angle either', () => {
    const upper = [{ ring: ell(12, 9, 3) }]
    for (let side = 0; side < 4; side += 1) {
      const lower = withMiddle(rect(20, 10), side)
      const built = volume(loft([{ ring: lower }, ...upper]))
      for (const deg of [33, 90, 127]) {
        const other = loft([{ ring: turn(lower, deg) }, { ring: turn(upper[0].ring, deg) }])
        expect(volume(other), `side ${side} at ${deg}°`).toBeCloseTo(built, 6)
      }
    }
  })

  it('symmetric outlines, where starts tie exactly, enclose the same volume at any angle', () => {
    for (const [lower, upper] of [[rect(20, 10), rect(16, 6)], [rect(20, 10), regular(48, 6)], [rect(20, 20), regular(6, 8)]]) {
      const built = volume(loft([{ ring: lower }, { ring: upper }]))
      for (const deg of [33, 90, 127]) {
        expect(volume(loft([{ ring: turn(lower, deg) }, { ring: turn(upper, deg) }])), `${deg}°`).toBeCloseTo(built, 6)
      }
    }
  })

  describe('over a circle, a regular polygon, a rounded outline or a gear (TODO/core-212)', () => {
    const ellipse = (n, a, b) => regular(n, 1).map(([x, y]) => [a * x, b * y])
    const roundedRect = (w, h, r) =>
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) =>
        Array.from({ length: 5 }, (_, step) => {
          const angle = ((quarter + step / 4) * Math.PI) / 2
          return [(w / 2 - r) * sx + r * Math.cos(angle), (h / 2 - r) * sy + r * Math.sin(angle)]
        }),
      )
    const between = (random, from, to) => from + (to - from) * random()
    const BOTTOMS = {
      'a circle': (random) => regular(48, between(random, 4, 12)),
      'an ellipse': (random) => ellipse(48, between(random, 8, 14), between(random, 3, 7)),
      'a rounded rectangle': (random) => roundedRect(between(random, 12, 20), between(random, 7, 11), between(random, 1, 3)),
      'a regular polygon': (random) => regular(5 + Math.floor(8 * random()), between(random, 4, 12)),
      'a gear': (random) => toothed(16 + Math.floor(8 * random()), between(random, 8, 14)),
    }
    const TOPS = [
      (random) => ell(between(random, 10, 20), between(random, 10, 20), between(random, 3, 6)),
      (random) => irregular(random, corners(random)),
      (random) => turn(rect(between(random, 12, 18), between(random, 5, 9)), between(random, 10, 35)),
    ]
    /** How far, as a share, the volume moves when all the outlines are moved together. */
    const farthestOff = (outlines) => {
      const built = volume(loft(outlines))
      return Math.max(...Object.values(MOVES).map((move) => Math.abs(volume(loft(moved(outlines, move))) / built - 1)))
    }

    it.each(Object.entries(BOTTOMS))('is the same solid whichever way both outlines face: %s', (_label, bottom) => {
      const random = seeded(212)
      let missed = 0
      for (let index = 0; index < 24; index += 1) {
        const outlines = [{ ring: bottom(random) }, { ring: TOPS[index % TOPS.length](random), deg: index % 2 ? between(random, -60, 60) : 0 }]
        if (farthestOff(outlines) > 1e-5) missed += 1
      }
      expect(missed).toBe(0)
    })

    it('a circle under an L: one volume at each quarter turn of the L', () => {
      // 584 or 613 before, by which way the L faced.
      for (const deg of [0, 90, 180, 270]) {
        const [a, b] = loft([{ ring: regular(64, 5) }, { ring: turn(ell(15, 20, 4), deg) }])
        expect(volume([a, b]), `${deg}°`).toBeCloseTo(620.429, 2)
        expect(wallsCross(a, b)).toBe(false)
      }
    })

    it('a hexagon under a rectangle drawn turned 20°', () => {
      const outlines = [{ ring: regular(6, 8) }, { ring: turn(rect(15, 9), 20) }]
      expect(farthestOff(outlines)).toBeLessThan(1e-9)
      expect(volume(loft(outlines))).toBeCloseTo(908.958, 2)
    })

    // A Z is even about a half turn and has no mirror line, so it suits two opposite starts alike.
    const zed = (w, t, h) => {
      const half = [[-(w + t) / 2 + t, -h / 2], [(w + t) / 2, -h / 2], [(w + t) / 2, -h / 2 + t], [t / 2, -h / 2 + t], [t / 2, h / 2]]
      return [...half, [-(w + t) / 2, h / 2], [-(w + t) / 2, h / 2 - t], [-t / 2, h / 2 - t], [-t / 2, -h / 2 + t], [-(w + t) / 2 + t, -h / 2 + t]]
    }

    it('a rounded rectangle under a Z, which two opposite starts suit alike', () => {
      // 489 to 526 by facing, with the starts beside those two crowding out the rest.
      const outlines = [{ ring: roundedRect(11, 11, 1) }, { ring: turn(zed(8, 4, 7), 105) }]
      expect(farthestOff(outlines)).toBeLessThan(1e-9)
      const rings = loft(outlines)
      expect(volume(rings)).toBeCloseTo(507.6, 1)
      expect(wallsCross(rings[0], rings[1])).toBe(false)
    })

    it('a rounded rectangle under a Z and then a T', () => {
      const tee = [[-2, 0], [2, 0], [2, 10], [8, 10], [8, 14], [-8, 14], [-8, 10], [-2, 10]]
      const outlines = [{ ring: roundedRect(16, 8, 2) }, { ring: turn(zed(10, 4, 12), 30) }, { ring: tee }]
      const whole = (all) => {
        const rings = loft(all)
        for (const level of [1, 2]) expect(wallsCross(rings[level - 1], rings[level])).toBe(false)
        return volume(rings.slice(0, 2)) + volume(rings.slice(1))
      }
      for (const move of Object.values(MOVES)) expect(whole(moved(outlines, move))).toBeCloseTo(whole(outlines), 6)
    })

    it('a circle below another circle, with the L on the third slice', () => {
      // The first two say nothing about where to start: only the L does.
      const threeVolumes = [0, 90, 180, 270].map((deg) => {
        const rings = loft([{ ring: regular(64, 6) }, { ring: regular(64, 5) }, { ring: turn(ell(15, 20, 4), deg) }])
        return volume(rings.slice(0, 2)) + volume(rings.slice(1))
      })
      for (const each of threeVolumes) expect(each).toBeCloseTo(threeVolumes[0], 6)
    })

    it('outlines that need more shared stations than a ring may have', () => {
      const outlines = [{ ring: ellipse(200, 14, 6) }, { ring: ellipse(190, 14, 6).map(([x, y]) => [x + 0.05 * y * y, y]) }]
      expect(farthestOff([outlines[0], { ring: turn(outlines[1].ring, 25) }])).toBeLessThan(1e-5)
    })

    it('Lofts that never depended on facing stay as they were', () => {
      const as = (lower, upper, before) => expect(volume(loft([{ ring: lower }, { ring: upper }]))).toBeCloseTo(before, 3)
      as(regular(64, 5), rect(16, 6), 534.26)
      as(regular(48, 6), turn(rect(15, 9), 20), 749.495)
      as(regular(6, 6), rect(20, 10), 873.927)
      as(regular(5, 8), rect(14, 9), 841.86)
      as(regular(6, 8), regular(6, 5), 670.304)
      as(ellipse(48, 12, 5), regular(48, 6), 905.452)
      as(roundedRect(20, 10, 2), rect(14, 9), 960.136)
      as(roundedRect(20, 10, 2), roundedRect(12, 12, 3), 1012.336)
      as(toothed(20, 12), regular(40, 6), 1126.328)
      as(toothed(20, 12), toothed(20, 9), 1250.224)
    })
  })
})

describe('loftRings joins outlines that are symmetric in the same direction evenly to both sides (TODO/core-192)', () => {
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
  const rhombus = (w, h) => [[w / 2, 0], [0, h / 2], [-w / 2, 0], [0, -h / 2]]
  const trapezoid = (bottom, top, h) => [[-bottom / 2, -h / 2], [bottom / 2, -h / 2], [top / 2, h / 2], [-top / 2, h / 2]]
  const plus = (a, t) => [[-t, -a], [t, -a], [t, -t], [a, -t], [a, t], [t, t], [t, a], [-t, a], [-t, t], [-a, t], [-a, -t], [-t, -t]]
  const regular = (n, radius, fromDeg = 0) =>
    Array.from({ length: n }, (_, index) => {
      const angle = (2 * Math.PI * index) / n + (fromDeg * Math.PI) / 180
      return [radius * Math.cos(angle), radius * Math.sin(angle)]
    })
  const roundedRect = (w, h, r) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) =>
    Array.from({ length: 5 }, (_, step) => {
      const angle = ((quarter + step / 4) * Math.PI) / 2
      return [(w / 2 - r) * sx + r * Math.cos(angle), (h / 2 - r) * sy + r * Math.sin(angle)]
    }),
  )
  const turn = (ring, deg) => {
    const r = (deg * Math.PI) / 180
    return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
  }
  const moved = (ring, dx, dy) => ring.map(([x, y]) => [x + dx, y + dy])
  const roll = (ring, by) => [...ring.slice(by), ...ring.slice(0, by)]
  const withPoint = (ring, side, share) => {
    const [a, b] = [ring[side], ring[(side + 1) % ring.length]]
    return [...ring.slice(0, side + 1), [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share], ...ring.slice(side + 1)]
  }
  /** Outlines 6 mm apart, each a ring or a ring with its Twist. */
  const loft = (outlines, resolution = 0) =>
    loftRings(
      outlines.map((outline, index) => {
        const { ring, deg } = Array.isArray(outline) ? { ring: outline, deg: 0 } : outline
        return { zMm: 6 * index, pointsMm: deg ? turn(ring, deg) : ring, ...(deg ? { untwistedMm: ring } : {}) }
      }),
      resolution,
    ).map((ring) => ring.pointsMm)
  /** The exact volume of the first two rings' smooth walls. */
  const volume = ([a, b]) => {
    const middle = a.map((point, i) => [(point[0] + b[i][0]) / 2, (point[1] + b[i][1]) / 2])
    return signedAreaMm2(a) + 4 * signedAreaMm2(middle) + signedAreaMm2(b)
  }
  /** How far, in mm, any join lies from the nearest one of the other Loft. */
  const farthestJoin = (one, other) => {
    const joins = (rings) => rings[0].map((_, index) => rings.flatMap((ring) => ring[index]))
    const others = joins(other)
    return Math.max(...joins(one).map((join) => Math.min(...others.map((item) => Math.max(...item.map((value, axis) => Math.abs(value - join[axis])))))))
  }
  /** How far a Loft is from its own mirror image in the line through the origin at `deg` to X. */
  const lean = (rings, deg) => farthestJoin(rings, rings.map((ring) => turn(ring.map(([x, y]) => [x, -y]), 2 * deg)))
  const expectWellFormed = (rings, outlines) => {
    for (const [level, ring] of rings.entries()) {
      expect(ring).toHaveLength(rings[0].length)
      expect(signedAreaMm2(ring)).toBeCloseTo(Math.abs(signedAreaMm2(outlines[level])), 6)
      for (const corner of outlines[level]) expect(hasPoint(ring, corner, 1e-9), `${corner}`).toBe(true)
      if (level > 0) expect(wallsCross(rings[level - 1], ring)).toBe(false)
    }
  }

  // [name, lower, upper, the directions both are symmetric in, in degrees to X]
  const SHARED = [
    ['a rectangle and a circle', rect(16, 6), regular(64, 5), [0, 90]],
    ['a rectangle and a hexagon', rect(20, 10), regular(6, 6), [0, 90]],
    ['an upright rectangle and a hexagon', rect(10, 20), regular(6, 6), [0, 90]],
    ['a square and a circle', rect(20, 20), regular(48, 6), [0, 45, 90, 135]],
    ['a square and a hexagon', rect(20, 20), regular(6, 8), [0, 90]],
    ['a rectangle and a pentagon, through a corner of one', rect(20, 10), regular(5, 6), [0]],
    ['a pentagon and a hexagon, through a corner of both', regular(5, 8), regular(6, 10), [0]],
    ['a trapezoid and a circle', trapezoid(20, 12, 10), regular(48, 6), [90]],
    ['a triangle and a rectangle', regular(3, 10, 90), rect(16, 6), [90]],
    ['a plus sign and a rectangle', plus(10, 3), rect(16, 6), [0, 90]],
    ['a rounded rectangle and a rectangle', roundedRect(20, 10, 2), rect(16, 6), [0, 90]],
    ['a circle and an ellipse', regular(64, 10), regular(64, 1).map(([x, y]) => [15 * x, 6 * y]), [0, 90]],
  ]

  for (const [name, one, other, lines] of SHARED) {
    it(`is its own mirror image, whichever is below: ${name}`, () => {
      for (const outlines of [[one, other], [other, one]]) {
        const rings = loft(outlines)
        for (const deg of lines) expect(lean(rings, deg), `at ${deg}°`).toBeLessThan(1e-6)
        expectWellFormed(rings, outlines)
      }
    })
  }

  it('is the same solid whichever is below, from any first point, either way round and at any angle', () => {
    for (const [name, one, other] of SHARED) {
      const built = loft([one, other])
      expect(volume(loft([other, one])), name).toBeCloseTo(volume(built), 6)
      for (const deg of [33, 90, 127]) {
        const facing = loft([turn(one, deg), turn(other, deg)])
        expect(farthestJoin(facing, built.map((ring) => turn(ring, deg))), `${name} at ${deg}°`).toBeLessThan(1e-6)
      }
      const listed = loft([roll(one, 1), roll([...other].reverse(), 2)])
      expect(farthestJoin(listed, built), `${name}, listed otherwise`).toBeLessThan(1e-6)
    }
  })

  it('also off the origin, and with one outline moved along the line of symmetry', () => {
    const [one, other] = [rect(20, 10), regular(6, 6)]
    const built = volume(loft([one, other]))
    const away = loft([moved(one, 300, -70), moved(other, 300, -70)])
    expect(lean(away.map((ring) => moved(ring, -300, 70)), 0)).toBeLessThan(1e-6)
    const along = loft([one, moved(other, 4, 0)])
    expect(lean(along, 0)).toBeLessThan(1e-6)
    expect(volume(along)).toBeCloseTo(built, 6)
  })

  it('a point on a straight side or a repeated point does not make it lean', () => {
    const [one, other] = [rect(20, 10), regular(6, 6)]
    const built = volume(loft([one, other]))
    for (const [side, share] of [[0, 0.3], [1, 0.5], [1, 0.2], [3, 0.7]]) {
      const below = withPoint(one, side, share)
      const rings = loft([below, other])
      expect(volume(rings), `side ${side} at ${share}`).toBeCloseTo(built, 6)
      expectWellFormed(rings, [below, other])
    }
    const repeated = [one[0], ...one]
    expect(farthestJoin(loft([repeated, other]), loft([one, other]))).toBeLessThan(1e-9)
    const flat = [[0, 0], [5, 0], [10, 0], [5, 0]]
    expect(() => loft([flat, other])).toThrow(/encloses no area/)
    expect(() => loft([one, flat])).toThrow(/encloses no area/)
  })

  it('three slices: corner stays on corner between the rectangles, and the circle above is even', () => {
    const outlines = [rect(20, 10), rect(16, 6), regular(64, 5)]
    const rings = loft(outlines)
    expect(lean(rings, 0)).toBeLessThan(1e-6)
    expect(lean(rings, 90)).toBeLessThan(1e-6)
    expect(volume(rings)).toBeCloseTo(872, 6)
    expectWellFormed(rings, outlines)
  })

  it('at a higher resolution, and with as many points as an outline may have', () => {
    const outlines = [rect(16, 6), regular(6, 5)]
    expect(volume(loft(outlines, 64))).toBeCloseTo(volume(loft(outlines)), 6)
    expect(loft(outlines, 64)[0]).toHaveLength(64)
    for (const count of [250, 256]) {
      const [a, b] = loft([rect(16, 6), regular(count, 5)])
      expect(a.length).toBeLessThanOrEqual(256)
      expect(b).toHaveLength(a.length)
      expect(wallsCross(a, b)).toBe(false)
    }
  })

  it('a Twist turns the even joins, and a twisted circle is still a circle', () => {
    const [lower, upper] = [rect(20, 10), regular(6, 6)]
    const [below, above] = loft([lower, upper])
    expect(farthestJoin(loft([lower, { ring: upper, deg: 25 }]), [below, turn(above, 25)])).toBeLessThan(1e-6)
    const straight = volume(loft([rect(16, 6), regular(64, 5)]))
    for (const deg of [0.5, 1, 3, 20, 77]) {
      const twisted = volume(loft([rect(16, 6), { ring: regular(64, 5), deg }]))
      expect(Math.abs(twisted / straight - 1), `${deg}°`).toBeLessThan(1e-3)
    }
  })

  it('gives up being even where the walls could then no longer follow a Twist', () => {
    // Even, these walls cross at 130°, and the Loft would fall back to 417 mm³ with its Twist undone.
    const upper = regular(6, 6)
    let told = 0
    const rings = loftRings(
      [{ zMm: 0, pointsMm: rect(8, 6) }, { zMm: 6, pointsMm: turn(upper, 130), untwistedMm: upper }],
      0,
      () => { told += 1 },
    ).map((ring) => ring.pointsMm)
    expect(told).toBe(0)
    expect(volume(rings)).toBeCloseTo(238.878, 3)
  })

  const OFFSETS = [[0, 0], [3, 0], [0.02, 0.02], [2, 3], [-5, 4], [140, -75]]
  /** Every slice put back over the origin: how a Loft pairs its points, whatever its offsets. */
  const pairing = (outlines, offsets) => {
    const rings = loftRings(
      outlines.map((outline, level) => {
        const { ring, deg } = Array.isArray(outline) ? { ring: outline, deg: 0 } : outline
        const at = (points) => moved(points, ...offsets[level])
        return { zMm: 6 * level, pointsMm: at(deg ? turn(ring, deg) : ring), ...(deg ? { untwistedMm: at(ring) } : {}) }
      }),
      0,
    )
    return rings.map((ring, level) => moved(ring.pointsMm, -offsets[level][0], -offsets[level][1]))
  }
  const expectSamePairing = (one, other, label) => {
    expect(one[0], label).toHaveLength(other[0].length)
    const farthest = Math.max(...one.flatMap((ring, level) => ring.map((point, at) => Math.hypot(point[0] - other[level][at][0], point[1] - other[level][at][1]))))
    expect(farthest, label).toBeLessThan(1e-9)
  }

  it.each([
    ['a hexagon under a rectangle', [regular(6, 6), rect(10, 20)], 870.985],
    ['a circle under a rectangle', [regular(64, 5), rect(6, 16)], 534.264],
    ['a pentagon under a rectangle', [regular(5, 8), rect(14, 9)], 841.856],
    ['a hexagon under a rectangle with a Twist', [regular(6, 6), { ring: rect(10, 20), deg: 25 }], null],
    ['a rectangle under a circle with a Twist', [rect(16, 6), { ring: regular(64, 5), deg: 25 }], null],
    ['an L under a rectangle', [[[0, 0], [15, 0], [15, 4], [4, 4], [4, 20], [0, 20]], rect(16, 6)], 703.127],
  ])('moving a slice never changes how the points are paired: %s', (_, outlines, exactMm3) => {
    const still = pairing(outlines, [[0, 0], [0, 0]])
    for (const offset of OFFSETS) {
      const label = `offset ${offset}`
      const rings = pairing(outlines, [[0, 0], offset])
      expectSamePairing(rings, still, label)
      expect(volume(rings), label).toBeCloseTo(volume(still), 9)
      if (exactMm3 !== null) expect(volume(rings), label).toBeCloseTo(exactMm3, 2)
    }
  })

  it('moving the middle one of three slices never changes how the points are paired', () => {
    for (const outlines of [
      [regular(6, 6), rect(10, 20), regular(64, 5)],
      [regular(64, 5), rect(6, 16), rect(8, 12)],
      [rect(20, 10), { ring: regular(6, 6), deg: 20 }, regular(48, 4)],
    ]) {
      const none = [[0, 0], [0, 0], [0, 0]]
      const still = pairing(outlines, none)
      for (const offset of OFFSETS) expectSamePairing(pairing(outlines, [[0, 0], offset, [0, 0]]), still, `offset ${offset}`)
    }
  })

  it('a Twist about the origin of an outline drawn off it pairs the points as one about its own centre', () => {
    // The app turns a slice about the sketch's origin, which carries an outline drawn off it round.
    for (const [lower, upper] of [[rect(20, 10), regular(6, 6)], [rect(16, 6), regular(64, 5)]]) {
      for (const deg of [25, 60, 90]) {
        const [cx, cy] = turn([[7, -4]], deg)[0]
        const drawnOff = moved(upper, 7, -4)
        const [a, b] = loft([lower, { ring: drawnOff, deg }])
        const [c, d] = loft([lower, { ring: upper, deg }])
        expectSamePairing([a, moved(b, -cx, -cy)], [c, d], `${deg}°`)
      }
    }
  })

  it('beside a circle, a small Twist changes a Loft a little, and no angle undoes one', () => {
    const total = (outlines) => {
      const rings = loft(outlines)
      return volume(rings) + volume(rings.slice(1))
    }
    for (const [name, stack] of [
      ['a rectangle, a twisted hexagon, a circle', (deg) => [rect(20, 10), { ring: regular(6, 6), deg }, regular(48, 4)]],
      ['a circle, a twisted rectangle, a rectangle', (deg) => [regular(64, 5), { ring: rect(6, 16), deg }, rect(5, 12)]],
      ['a circle, a twisted hexagon, a rectangle', (deg) => [regular(64, 5), { ring: regular(6, 6), deg }, rect(6, 16)]],
    ]) {
      for (const deg of [0, 30, 60]) {
        expect(Math.abs(total(stack(deg + 0.01)) / total(stack(deg)) - 1), `${name} at ${deg}°`).toBeLessThan(2e-3)
      }
    }
  })

  // Values from before this rule: only outlines symmetric in the same direction are joined otherwise.
  it('leaves alone outlines not symmetric in the same direction, and corners already on corners', () => {
    const leaves = (outlines, before) => expect(volume(loft(outlines))).toBeCloseTo(before, 3)
    leaves([rect(20, 10), turn(regular(6, 6), 20)], 866.671)
    leaves([rect(20, 10), rhombus(16, 8)], 688)
    leaves([rect(20, 20), regular(4, 10)], 1600)
    leaves([rect(20, 10), rect(16, 6)], 872)
    leaves([[[0, 0], [15, 0], [15, 4], [4, 4], [4, 20], [0, 20]], rect(16, 6)], 703.127)
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — fixture outlines are plain literals; the module under test types them.
import { describe, expect, it } from 'vitest'

import { loftRings, normalizeCcw, resampleClosed, rotateToPlusX } from './resample.js'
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

  it('a point in the middle of a straight side on one outline only keeps the by-distance pairing', () => {
    const [a, b] = loft([[[-10, -5], [0, -5], [10, -5], [10, 5], [-10, 5]], rect(16, 6)])
    expect(a).toHaveLength(b.length)
    expect(a.length).toBeGreaterThan(5)
    for (const corner of rect(16, 6)) expect(hasPoint(b, corner, 1e-12)).toBe(true)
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

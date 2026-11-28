// SPDX-License-Identifier: AGPL-3.0-or-later
// The thread's slice rings: the transverse section twisted once per lead, with the end chamfer
// built into the slices (TODO/core-074).
import { describe, expect, it } from 'vitest'

import { endRadiusLimitMm, threadRings } from './helix.js'
import { threadDimensions, threadSection } from './profile.js'

const TWO_PI = 2 * Math.PI

/** An M6 × 1, 4 mm long, coarse enough to check every vertex. */
const M6 = Object.freeze({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 4, segmentsPerTurn: 16 })

/** @param {number} rad */
const wrap = (rad) => Math.atan2(Math.sin(rad), Math.cos(rad))

/** @param {number[]} p */
const radiusOf = (p) => Math.hypot(p[0], p[1])

describe('threadRings — the twist', () => {
  it('has steps + 1 rings, spaced evenly from −L/2 to +L/2: the part is lengthMm long, centred', () => {
    const dims = threadDimensions(M6)
    const { rings, steps } = threadRings(dims, 'external')
    expect(steps).toBe(4 * 16)
    expect(rings).toHaveLength(steps + 1)
    expect(rings[0].inner[0][2]).toBeCloseTo(-2, 12)
    expect(rings.at(-1)?.inner[0][2]).toBeCloseTo(2, 12)
    for (const ring of rings) for (const p of ring.inner) expect(p[2]).toBe(ring.inner[0][2])
  })

  it('ring 0 is the section itself, tooth 0 on +X', () => {
    const dims = threadDimensions(M6)
    const section = threadSection(dims, 'external').points
    const [first] = threadRings(dims, 'external').rings
    expect(first.inner).toHaveLength(section.length)
    section.forEach(([theta, r], i) => {
      expect(first.inner[i][0]).toBeCloseTo(r * Math.cos(theta), 12)
      expect(first.inner[i][1]).toBeCloseTo(r * Math.sin(theta), 12)
    })
  })

  it.each([
    ['right', 1],
    ['left', -1],
  ])('a %s hand turns every vertex by %d·2π·Δz/lead — CCW going up for a right hand', (hand, sign) => {
    const dims = threadDimensions({ ...M6, hand: /** @type {'right' | 'left'} */ (hand), starts: 2 })
    const { rings } = threadRings(dims, 'external')
    const z0 = rings[0].inner[0][2]
    // Two starts: a 2 mm lead, two turns, 32 steps.
    for (const k of [1, 5, 17, 32]) {
      const dz = rings[k].inner[0][2] - z0
      rings[k].inner.forEach((p, i) => {
        const q = rings[0].inner[i]
        expect(radiusOf(p)).toBeCloseTo(radiusOf(q), 12)
        expect(wrap(Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]) - (sign * TWO_PI * dz) / dims.leadMm)).toBeCloseTo(0, 9)
      })
    }
  })

  it('advances pitch × starts per turn: the ring one lead up is the same ring, shifted in Z only', () => {
    for (const starts of [1, 3]) {
      const dims = threadDimensions({ ...M6, lengthMm: 6, starts, segmentsPerTurn: 18 })
      const { rings, steps } = threadRings(dims, 'external')
      expect(steps / dims.turns).toBeCloseTo(18, 9)
      const perLead = Math.round(steps / dims.turns)
      const upper = rings[perLead]
      expect(upper.inner[0][2] - rings[0].inner[0][2]).toBeCloseTo(starts * 1, 9)
      upper.inner.forEach((p, i) => {
        expect(p[0]).toBeCloseTo(rings[0].inner[i][0], 9)
        expect(p[1]).toBeCloseTo(rings[0].inner[i][1], 9)
      })
    }
  })

  it('right and left hands are mirror images: the crest one quarter-lead up sits at +90° and −90°', () => {
    /** @param {'right' | 'left'} hand */
    const crestBearingAt = (hand) => {
      const dims = threadDimensions({ ...M6, hand })
      const { rings, steps } = threadRings(dims, 'external')
      const ring = rings[steps / dims.turns / 4]
      // The crest's centre vertex — ring 0's first vertex, carried up.
      return Math.atan2(ring.inner[0][1], ring.inner[0][0])
    }
    expect(crestBearingAt('right')).toBeCloseTo(Math.PI / 2, 9)
    expect(crestBearingAt('left')).toBeCloseTo(-Math.PI / 2, 9)
  })

  it('a part shorter than one turn still gets at least one step, and its own length', () => {
    const dims = threadDimensions({ majorDiameterMm: 20, pitchMm: 3, lengthMm: 0.5, segmentsPerTurn: 24 })
    const { rings, steps } = threadRings(dims, 'external')
    expect(steps).toBeGreaterThanOrEqual(1)
    expect(rings[rings.length - 1].inner[0][2] - rings[0].inner[0][2]).toBeCloseTo(0.5, 12)
  })
})

describe('threadRings — the end chamfer is built into the slices', () => {
  it('external: no vertex is outside major − chamfer + distance-from-the-end', () => {
    const dims = threadDimensions({ ...M6, chamferMm: 0.4 })
    const { rings } = threadRings(dims, 'external')
    for (const ring of rings) {
      const z = ring.inner[0][2]
      const fromEnd = Math.min(z + 2, 2 - z)
      for (const p of ring.inner) expect(radiusOf(p)).toBeLessThanOrEqual(3 - 0.4 + fromEnd + 1e-12)
    }
    expect(Math.max(...rings[0].inner.map(radiusOf))).toBeCloseTo(2.6, 12)
    const middle = rings[Math.floor(rings.length / 2)]
    expect(Math.max(...middle.inner.map(radiusOf))).toBeCloseTo(3, 12)
  })

  it('internal: the hole flares to minor + clearance + chamfer at each face', () => {
    const dims = threadDimensions({ ...M6, chamferMm: 0.4, clearanceMm: 0.2 })
    const { rings } = threadRings(dims, 'internal')
    const rMinor = dims.minorDiameterMm / 2 + 0.2
    expect(Math.min(...rings[0].inner.map(radiusOf))).toBeCloseTo(rMinor + 0.4, 12)
    expect(Math.min(...(rings.at(-1)?.inner ?? []).map(radiusOf))).toBeCloseTo(rMinor + 0.4, 12)
    const middle = rings[Math.floor(rings.length / 2)]
    expect(Math.min(...middle.inner.map(radiusOf))).toBeCloseTo(rMinor, 12)
  })

  it('endRadiusLimitMm: a 45° cone from each end — external caps, internal floors', () => {
    const dims = threadDimensions({ ...M6, chamferMm: 0.4, clearanceMm: 0.2 })
    expect(endRadiusLimitMm(dims, 'external', 0)).toBeCloseTo(2.6, 12)
    expect(endRadiusLimitMm(dims, 'external', 0.1)).toBeCloseTo(2.7, 12)
    expect(endRadiusLimitMm(dims, 'external', 3.9)).toBeCloseTo(2.7, 12)
    const rMinor = dims.minorDiameterMm / 2 + 0.2
    expect(endRadiusLimitMm(dims, 'internal', 0)).toBeCloseTo(rMinor + 0.4, 12)
    expect(endRadiusLimitMm(dims, 'internal', 0.1)).toBeCloseTo(rMinor + 0.3, 12)
  })

  it('no chamfer, no clamp: every ring is the section turned', () => {
    const dims = threadDimensions(M6)
    const { rings } = threadRings(dims, 'external')
    const r0 = rings[0].inner.map(radiusOf)
    for (const ring of rings) ring.inner.forEach((p, i) => expect(radiusOf(p)).toBeCloseTo(r0[i], 12))
  })
})

describe('threadRings — a collar (the nut)', () => {
  it('carries a fixed hex outer loop, CCW, corners on ±X, the same in every ring', () => {
    const dims = threadDimensions(M6)
    const { rings } = threadRings(dims, 'internal', { outer: { shape: 'hex', widthMm: 10 } })
    const outer = rings[0].outer ?? []
    expect(outer).toHaveLength(6)
    expect(outer[0][0]).toBeCloseTo(10 / Math.sqrt(3), 12)
    expect(outer[0][1]).toBeCloseTo(0, 12)
    for (const ring of rings) {
      ring.outer?.forEach((p, i) => {
        expect(p[0]).toBe(outer[i][0])
        expect(p[1]).toBe(outer[i][1])
        expect(p[2]).toBe(ring.inner[0][2])
      })
    }
  })

  it('a round collar is a circle of the given diameter, sampled by the caller’s count', () => {
    const dims = threadDimensions(M6)
    const { rings } = threadRings(dims, 'internal', { outer: { shape: 'round', widthMm: 12, segments: 40 } })
    expect(rings[0].outer).toHaveLength(40)
    for (const p of rings[0].outer ?? []) expect(radiusOf(p)).toBeCloseTo(6, 12)
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { unitLoads } from './unitLoads.js'

/** @typedef {[number, number, number]} Vec3 */

/** @param {Vec3[]} forces */
const loadsOf = (...forces) => forces.map((forceN, i) => ({ nodes: [i], forceN, label: `load ${i + 1}` }))
/** A force as the tool makes one: a size along a direction of any length. @param {number} newtons @param {Vec3} direction @returns {Vec3} */
const along = (newtons, direction) => /** @type {Vec3} */ (direction.map((c) => (c / Math.hypot(...direction)) * newtons))

describe('unitLoads', () => {
  it('makes the largest component 1 and says what it was', () => {
    const { loads, scaleN } = unitLoads(loadsOf([0, 0, -222.411], [50, 0, 0]))
    expect(scaleN).toBe(222.411)
    expect(loads[0].forceN[2]).toBe(-1)
    expect(loads[1].forceN[0] * scaleN).toBeCloseTo(50, 6)
    expect(loads[0]).toMatchObject({ nodes: [0], label: 'load 1' })
  })

  it('gives the very same numbers for proportional loads, whatever their size and direction', () => {
    /** @param {number} k */
    const at = (k) => unitLoads(loadsOf(along(k, [80, 0, -180]), along(0.37 * k, [1, 2, -3]))).loads.map(({ forceN }) => forceN)
    const one = at(1)
    for (let k = 0.013; k < 1e12; k *= 1.7) expect(at(k), `${k} N`).toEqual(one)
  })

  it('without the rounding they would not be the same: why it is there', () => {
    const ratios = new Set()
    for (let k = 1; k < 400; k++) {
      const [x, , z] = along(k, [80, 0, -180])
      ratios.add(x / z)
    }
    expect(ratios.size).toBeGreaterThan(1)
  })

  it('keeps opposite loads opposite, and leaves the ones it was given alone', () => {
    const given = loadsOf([0, 0, -37.3], [0, 0, 37.3])
    const { loads } = unitLoads(given)
    expect(loads.map(({ forceN }) => forceN[2])).toEqual([-1, 1])
    expect(given[0].forceN).toEqual([0, 0, -37.3])
  })

  it('takes a tiny and a very large load', () => {
    for (const k of [Number.MIN_VALUE, 1e-300, 1e300]) expect(unitLoads(loadsOf([0, 0, -k]))).toMatchObject({ scaleN: k, loads: [{ forceN: [0, 0, -1] }] })
  })

  it('a load no larger than a billionth of a billionth of another counts for nothing', () => {
    expect(unitLoads(loadsOf([0, 0, -1e18], [1, 0, 0])).loads[1].forceN).toEqual([0, 0, 0])
  })

  it('leaves zero loads, none at all, and ones that are not numbers for the solver to answer', () => {
    for (const loads of [loadsOf([0, 0, 0]), [], loadsOf([0, NaN, 0], [0, 0, 5]), loadsOf([0, 0, Infinity])]) expect(unitLoads(loads)).toEqual({ loads, scaleN: 1 })
    const malformed = /** @type {any[]} */ ([{ nodes: [0] }, null])
    expect(unitLoads(malformed)).toEqual({ loads: malformed, scaleN: 1 })
  })
})

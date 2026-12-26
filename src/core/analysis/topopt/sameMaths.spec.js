// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { expOf, lengthOf, logOf, powOf, tanhOf } from './sameMaths.js'

/** How far off, as a share of the value. @param {number} got @param {number} wanted */
const off = (got, wanted) => (got === wanted ? 0 : Math.abs(got - wanted) / Math.abs(wanted))
/** @param {number} count @param {number} from @param {number} to */
const between = (count, from, to) => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.37)) / count)

describe('sameMaths: the built-in answers, to 1 part in 10¹⁴ or so', () => {
  it('logarithm, over many sizes', () => {
    for (const x of between(4000, 1e-3, 3)) expect(off(logOf(x), Math.log(x)), `${x}`).toBeLessThan(4e-15)
    for (let x = 1e-320; x < 1e300; x *= 91.7) expect(off(logOf(x), Math.log(x)), `${x}`).toBeLessThan(1e-15)
    expect([logOf(1), logOf(0), logOf(-1), logOf(Infinity), logOf(NaN)]).toEqual([0, -Infinity, NaN, Infinity, NaN])
  })

  it('exponential, down to the smallest numbers and up to the largest', () => {
    for (const x of between(4000, -707, 709)) expect(off(expOf(x), Math.exp(x)), `${x}`).toBeLessThan(1e-15)
    expect(expOf(0)).toBe(1)
    // Under the smallest normal number a double keeps fewer digits.
    expect(Math.abs(expOf(-740) - Math.exp(-740))).toBeLessThan(1e-323)
    expect([expOf(-800), expOf(800), expOf(NaN), expOf(-Infinity), expOf(Infinity)]).toEqual([0, Infinity, NaN, 0, Infinity])
  })

  it('powers: every one the layout takes', () => {
    // The penalty and one less, the overhang filter's 40, 39 and roots, the stress norm's 4, 3, 1/8 and −7.
    for (const y of [0.02, 1 / 37.678, 1 / 37.678 - 1, 1 / 8, 1 / 3, 0.5, 1, 1.0375, 2.35, 3, 4, 39, 40, -7]) {
      for (const x of between(500, 0, 1)) expect(off(powOf(x, y), x ** y), `${x} ** ${y}`).toBeLessThan(5e-14)
      for (const x of between(50, 1, 900)) expect(off(powOf(x, y), x ** y), `${x} ** ${y}`).toBeLessThan(5e-14)
    }
    expect([powOf(0, 0), powOf(0, 3), powOf(0, 2.5), powOf(0, -0.5), powOf(1, 3.7), powOf(5, 0)]).toEqual([1, 0, 0, Infinity, 1, 1])
    // An emptied cell's 40th power is nothing at all.
    expect(powOf(1e-9, 40)).toBe(0)
    expect(powOf(NaN, 2.5)).toBeNaN()
  })

  it('tanh, on both sides of where the way it is worked out changes', () => {
    for (const x of [...between(4000, -20, 20), ...between(1000, -0.11, 0.11), 1e-12, 0.1, -0.1, 25]) expect(off(tanhOf(x), Math.tanh(x)), `${x}`).toBeLessThan(5e-15)
    expect([tanhOf(0), tanhOf(1e9), tanhOf(-1e9), tanhOf(NaN)]).toEqual([0, 1, -1, NaN])
  })

  it('length, in the plane and in space', () => {
    expect([lengthOf(3, 4), lengthOf(-3, 0, 4), lengthOf(0, 0)]).toEqual([5, 5, 0])
  })
})

describe('sameMaths: the layout’s loop takes nothing else (TODO/FIND-core-169)', () => {
  /**
   * What the engine chooses the last digit of, and may appear all the same: only what cannot reach a density. The lengths
   * and tangents here are compared with a margin, and give a whole answer (which axis, which cells, refused or not).
   */
  const ALLOWED = [
    /Math\.hypot\(\.\.\.load\.forceN\)/,
    /const length = Math\.hypot\(direction\[0\]/,
    /stencilWithin\(Math\.tan\(/,
    // Two to a whole power is exact in every engine.
    /2 \*\* \(1 \+ doublings\)/,
  ]
  for (const file of ['sameMaths.js', 'simp.js', 'cuts.js', 'columns.js', 'filters.js', 'objective.js']) {
    it(file, () => {
      const code = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      const found = code.split('\n').filter((line) => /\*\*|Math\.(?!abs|sqrt|min|max|floor|ceil|round|PI\b)\w+/.test(line) && !ALLOWED.some((allowed) => allowed.test(line)))
      expect(found).toEqual([])
    })
  }
})

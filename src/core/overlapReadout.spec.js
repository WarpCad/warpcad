// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { closestGapLine, overlapRows } from './overlapReadout.js'

/** `TODO/ui-176`: the words the overlap list says, from a `core/overlap.js` report. */

/**
 * @param {string} id
 * @param {string} name
 * @param {string[]} [parts] The part, when the side is one of a group.
 * @param {boolean} [clearance]
 */
const ref = (id, name, [part] = [], clearance = false) => ({
  id,
  name,
  ...(part ? { part } : {}),
  ...(clearance ? { clearance: /** @type {true} */ (true) } : {}),
})

/**
 * @param {any} a
 * @param {any} b
 * @param {number} volumeMm3
 * @param {number[]} size From the origin.
 * @returns {any} As much of an `Overlap` as the readout reads.
 */
const overlap = (a, b, volumeMm3, size) => ({
  a,
  b,
  volumeMm3,
  boundsMm: [[0, 0, 0], size],
  geometry: { id: `${a.id}-${b.id}-${volumeMm3}` },
})

describe('overlapRows', () => {
  it('names body × body › part, the volume and the size, largest first', () => {
    const rows = overlapRows([
      overlap(ref('c', 'Pi case'), ref('pi', 'Pi', ['usb1']), 0.0421, [1, 0.1, 0.42]),
      overlap(ref('c', 'Pi case'), ref('pi', 'Pi', ['ethernet']), 101.2, [21.4, 3, 13.8]),
    ])
    expect(rows.map((row) => [row.label, row.volume, row.size])).toEqual([
      ['Pi case × Pi › ethernet', '101 mm³', '21.4 × 3.0 × 13.8 mm'],
      ['Pi case × Pi › usb1', '0.042 mm³', '1.0 × 0.1 × 0.4 mm'],
    ])
    expect(rows[0].geometry).toEqual({ id: 'c-pi-101.2' })
    expect(rows[0].boundsMm).toEqual([[0, 0, 0], [21.4, 3, 13.8]])
    expect(new Set(rows.map((row) => row.key)).size).toBe(2)
  })

  it('names a part on either side, and labels a clearance zone as plug clearance', () => {
    const [row] = overlapRows([overlap(ref('a', 'Case', ['lid']), ref('pi', 'Pi', ['clearance-ethernet'], true), 40, [2, 4, 5])])
    expect(row.label).toBe('Case › lid × Pi › clearance-ethernet')
    expect(row.clearance).toBe(true)
  })

  it('rounds a whole number of mm³ without decimals and keeps one for small ones', () => {
    const rows = overlapRows([
      overlap(ref('a', 'A'), ref('b', 'B'), 500.0000001, [5, 10, 10]),
      overlap(ref('a', 'A'), ref('c', 'C'), 3.25, [1, 1, 3.25]),
    ])
    expect(rows.map((row) => row.volume)).toEqual(['500 mm³', '3.3 mm³'])
  })
})

describe('overlapRows: thin slivers', () => {
  it('never prints a thickness as 0.0 mm: under a tenth it keeps two decimals', () => {
    const [row] = overlapRows([overlap(ref('c', 'Pi case'), ref('pi', 'Pi', ['usbc']), 0.75, [0.049, 4.8, 3.2])])
    expect(row.size).toBe('0.05 × 4.8 × 3.2 mm')
  })
})

describe('closestGapLine', () => {
  const pair = (/** @type {any} */ extra) => ({ a: ref('c', 'Pi case'), b: ref('pi', 'Pi'), gapMm: 0.4, ...extra })

  it('says the smallest gap and where, naming the part', () => {
    expect(closestGapLine([pair({ gapMm: 3 }), pair({ closestParts: { b: 'usb' } })])).toBe('closest gap 0.4 mm, Pi case to Pi › usb')
  })

  it('says touching for a zero gap', () => {
    expect(closestGapLine([pair({ gapMm: 0 })])).toBe('touching: Pi case and Pi')
  })

  it('keeps two decimals under a tenth, and is empty when nothing was measured', () => {
    expect(closestGapLine([pair({ gapMm: 0.05 })])).toBe('closest gap 0.05 mm, Pi case to Pi')
    expect(closestGapLine([pair({ gapMm: null })])).toBe('')
    expect(closestGapLine([])).toBe('')
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { formatTiltDeg, formatVolumeMm3, hitsLine, isOuterTwin, liftingEdge, partKeyOf, tickRanges } from './tiltReadout.js'

const PI = { id: 'pi', name: 'Pi 5', part: 'ethernet' }

describe('formatTiltDeg and formatVolumeMm3', () => {
  it('rounds to a tenth, drops a trailing .0, and uses a true minus sign', () => {
    expect(formatTiltDeg(14)).toBe('14°')
    expect(formatTiltDeg(8.366)).toBe('8.4°')
    expect(formatTiltDeg(-45)).toBe('−45°')
    expect(formatTiltDeg(-0.01)).toBe('0°')
  })

  it('gives whole mm³ from 10 up, a tenth below, and never claims zero', () => {
    expect(formatVolumeMm3(42.4)).toBe('42')
    expect(formatVolumeMm3(3.25)).toBe('3.3')
    expect(formatVolumeMm3(0.004)).toBe('<0.1')
  })
})

describe('hitsLine', () => {
  const range = /** @type {[number, number]} */ ([-45, 45])

  it('names each part hit, with its size once the exact check is in', () => {
    const volumes = new Map([[partKeyOf(PI), 42]])
    expect(hitsLine({ angleDeg: 14, hits: [PI], volumes, rangeDeg: range, neverHit: false })).toBe('At 14°: Pi 5 › ethernet (42 mm³)')
    expect(hitsLine({ angleDeg: 14, hits: [PI], volumes: new Map(), rangeDeg: range, neverHit: false })).toBe('At 14°: Pi 5 › ethernet')
  })

  it('says when a part is hit where the body sits', () => {
    const hit = { ...PI, seated: true }
    const volumes = new Map([[partKeyOf(PI), 2]])
    expect(hitsLine({ angleDeg: 0, hits: [hit], volumes, rangeDeg: range, neverHit: false })).toBe('At 0°: Pi 5 › ethernet (2 mm³, where it sits)')
  })

  it('reads clear at the angle, or over the whole range when the sweep found nothing', () => {
    expect(hitsLine({ angleDeg: 0, hits: [], volumes: new Map(), rangeDeg: range, neverHit: false })).toBe('Clear at 0°')
    expect(hitsLine({ angleDeg: 7, hits: [], volumes: new Map(), rangeDeg: range, neverHit: true })).toBe('Clear from −45° to 45°')
  })

  it('a hit still shows when the sweep found nothing (a sliver between samples)', () => {
    expect(hitsLine({ angleDeg: 7, hits: [PI], volumes: new Map(), rangeDeg: range, neverHit: true })).toBe('At 7°: Pi 5 › ethernet')
  })
})

describe('tickRanges', () => {
  const part = (/** @type {string} */ name, /** @type {{ fromDeg: number, toDeg: number, seated?: boolean }[]} */ intervals, extra = {}) => ({ id: 'pi', name: 'Pi 5', part: name, intervals, ...extra })
  const sweep = /** @type {any} */ ({
    parts: [
      part('ethernet', [{ fromDeg: 3.5, toDeg: 13 }, { fromDeg: -45, toDeg: -20 }]),
      part('hole1', [{ fromDeg: -45, toDeg: 45 }]),
      part('clearance-ethernet', [{ fromDeg: 3, toDeg: 12 }, { fromDeg: 30, toDeg: 31 }], { clearance: true }),
      part('usb1', [{ fromDeg: -2, toDeg: 2, seated: true }]),
      part('usb2', [{ fromDeg: -30, toDeg: -1 }]),
    ],
  })
  const ignored = new Set([partKeyOf({ id: 'pi', part: 'hole1' })])

  it('merges what overlaps into one mark naming the parts, ignored parts left out', () => {
    const ranges = tickRanges(sweep, ignored)
    expect(ranges).toEqual([
      { fromDeg: -2, toDeg: 2, parts: ['Pi 5 › usb1'], seated: true, clearance: false },
      { fromDeg: -45, toDeg: -1, parts: ['Pi 5 › ethernet', 'Pi 5 › usb2'], seated: false, clearance: false },
      { fromDeg: 3, toDeg: 13, parts: ['Pi 5 › clearance-ethernet', 'Pi 5 › ethernet'], seated: false, clearance: false },
      { fromDeg: 30, toDeg: 31, parts: ['Pi 5 › clearance-ethernet'], seated: false, clearance: true },
    ])
  })
})

describe('liftingEdge', () => {
  const centre = /** @type {[number, number, number]} */ ([41, 28, 7])

  it('runs the edge so a positive angle lifts the body, whichever way it was drawn', () => {
    const up = { fromMm: [-14, 66, -8], toMm: [-14, -10, -8] }
    expect(liftingEdge({ startMm: [-14, 66, -8], endMm: [-14, -10, -8] }, centre)).toEqual(up)
    expect(liftingEdge({ startMm: [-14, -10, -8], endMm: [-14, 66, -8] }, centre)).toEqual(up)
  })

  it('leaves a vertical edge as drawn, since neither way lifts', () => {
    expect(liftingEdge({ startMm: [0, 0, 0], endMm: [0, 0, 5] }, centre)).toEqual({ fromMm: [0, 0, 0], toMm: [0, 0, 5] })
  })
})

describe('isOuterTwin', () => {
  /** A 2 mm wall at x −14…−12 of a case whose middle is at x 41: its two bottom edges. */
  const centre = /** @type {[number, number, number]} */ ([41, 28, 7])
  const edge = (/** @type {number[]} */ startMm, /** @type {number[]} */ endMm) => ({ startMm, endMm })
  const outer = edge([-14, -10, -8], [-14, 66, -8])
  const inner = edge([-12, 66, -8], [-12, -10, -8])

  it('is the outside edge of a thin wall, seen from its inside one, whichever way each is drawn', () => {
    expect(isOuterTwin(outer, inner, centre)).toBe(true)
    expect(isOuterTwin(inner, outer, centre)).toBe(false)
  })

  it('is not a corner edge, a far parallel edge, or one that is not alongside', () => {
    expect(isOuterTwin(edge([-14, -10, -8], [-14, -10, 22]), inner, centre)).toBe(false)
    expect(isOuterTwin(edge([-14, -10, 22], [-14, 66, 22]), inner, centre)).toBe(false)
    expect(isOuterTwin(edge([-14, 70, -8], [-14, 90, -8]), inner, centre)).toBe(false)
  })

  it('refuses a zero-length edge', () => {
    expect(isOuterTwin(edge([-14, 0, -8], [-14, 0, -8]), inner, centre)).toBe(false)
    expect(isOuterTwin(outer, edge([0, 0, 0], [0, 0, 0]), centre)).toBe(false)
  })
})

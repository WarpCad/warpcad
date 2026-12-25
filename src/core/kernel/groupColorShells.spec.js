// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { libraryRow } from '../library.js'
import { add, addHole, colorShellsOf, createGroup, exportSolidsOf, volumeOf } from './group.js'
import { evaluate } from './index.js'
import { makeWatertight, openEdgesOf } from './watertight.js'

const { booleans, primitives } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

const RED = 0xff0000
const WHITE = 0xffffff
const BLUE = 0x0000ff

/** @param {[number, number, number]} size @param {[number, number, number]} center */
const box = (size, center) => primitives.cuboid({ size, center })
/** @param {number} radius @param {number} height @param {[number, number, number]} center */
const rod = (radius, height, center) => primitives.cylinder({ radius, height, center, segments: 48 })

/**
 * @param {[string, number, Geom3, { hidden?: boolean }?][]} parts name, colour, solid
 * @param {Geom3[]} [holes]
 */
function groupOf(parts, holes = []) {
  let group = createGroup('G')
  for (const [name, color, solid, options] of parts) group = add(group, solid, name, { color, ...options })
  for (const hole of holes) group = addHole(group, hole)
  return group
}

/** @param {any} group */
const shellsOf = (group) => colorShellsOf(group, (name) => (name === undefined ? BLUE : group.colors[name].color))

/** @param {{ solid: Geom3 }[]} shells */
const volumes = (shells) => shells.map(({ solid }) => volumeOf(solid))

/**
 * Closed, sharing no volume between colours, and adding up to what the STL holds.
 *
 * @param {any} group
 */
function check(group) {
  const shells = shellsOf(group)
  for (const { solid } of shells) expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
  const whole = volumes(exportSolidsOf(group)).reduce((sum, value) => sum + value, 0)
  const total = volumes(shells).reduce((sum, value) => sum + value, 0)
  expect(Math.abs(total - whole) / whole).toBeLessThan(1e-3)
  shells.forEach((a, i) => shells.slice(i + 1).forEach((b) => {
    if (a.color !== b.color) expect(volumeOf(booleans.intersect(a.solid, b.solid))).toBeLessThan(whole * 1e-6)
  }))
  return shells
}

describe('colorShellsOf: one closed shell per colour, sharing no volume (io-066)', () => {
  it('two overlapping cubes: the later part keeps the overlap', () => {
    const shells = check(groupOf([['A', WHITE, box([10, 10, 10], [0, 0, 0])], ['B', RED, box([10, 10, 10], [5, 0, 0])]]))
    expect(shells.map(({ part, color }) => [part, color])).toEqual([['A', WHITE], ['B', RED]])
    expect(volumes(shells)[0]).toBeCloseTo(500, 6)
    expect(volumes(shells)[1]).toBeCloseTo(1000, 6)
  })

  it('two cubes that share a face are both left whole', () => {
    const shells = check(groupOf([['A', WHITE, box([10, 10, 10], [0, 0, 0])], ['B', RED, box([10, 10, 10], [10, 0, 0])]]))
    expect(volumes(shells).map(Math.round)).toEqual([1000, 1000])
  })

  it('a cylinder sunk into a box cuts its own seat', () => {
    const peg = rod(3, 10, [1, 2, 8])
    const shells = check(groupOf([['Box', WHITE, box([20, 20, 10], [0, 0, 0])], ['Peg', RED, peg]]))
    expect(volumes(shells)[1]).toBeCloseTo(volumeOf(peg), 6)
  })

  it('a later part wholly inside an earlier one hollows it', () => {
    const shells = check(groupOf([['Out', WHITE, box([10, 10, 10], [0, 0, 0])], ['In', RED, box([4, 4, 4], [0, 0, 0])]]))
    expect(volumes(shells)[0]).toBeCloseTo(936, 6)
    expect(volumes(shells)[1]).toBeCloseTo(64, 6)
  })

  it('an earlier part wholly inside a later one has nothing left, and is dropped', () => {
    const shells = check(groupOf([['In', RED, box([4, 4, 4], [0, 0, 0])], ['Out', WHITE, box([10, 10, 10], [0, 0, 0])]]))
    expect(shells.map(({ part }) => part)).toEqual(['Out'])
  })

  it('identical parts in two colours: the later one is the whole of it', () => {
    for (const same of [() => box([10, 10, 10], [3, 1, 2]), () => rod(4.3, 7, [3.1, 1.7, 2.9])]) {
      expect(check(groupOf([['A', RED, same()], ['B', WHITE, same()]])).map(({ part }) => part)).toEqual(['B'])
    }
  })

  it('a hole through both colours is cut from both', () => {
    const group = groupOf(
      [['Low', WHITE, box([20, 20, 10], [0, 0, 0])], ['High', RED, box([10, 10, 10], [0, 0, 7])]],
      [rod(2, 60, [0, 0, 0])]
    )
    const shells = check(group)
    expect(shells).toHaveLength(2)
    const bore = volumeOf(rod(2, 1, [0, 0, 0]))
    expect(volumes(shells)[1]).toBeCloseTo(1000 - bore * 10, 3)
  })

  it('a hidden part is neither written nor allowed to cut', () => {
    const shells = check(groupOf([['A', WHITE, box([10, 10, 10], [0, 0, 0])], ['B', RED, box([4, 4, 40], [0, 0, 0]), { hidden: true }], ['C', BLUE, box([2, 2, 2], [20, 0, 0])]]))
    expect(shells.map(({ part }) => part)).toEqual(['A', 'C'])
    expect(volumes(shells)[0]).toBeCloseTo(1000, 6)
  })

  it('parts of one colour are one solid even when another colour comes between them in part order', () => {
    // A red, B white over A, C red over B: the point in all three is red again.
    const shells = check(groupOf([
      ['A', RED, box([10, 10, 10], [0, 0, 0])],
      ['B', WHITE, box([10, 10, 10], [5, 0, 0])],
      ['C', RED, box([10, 4, 4], [5, 0, 0])],
    ]))
    expect(shells.map(({ part, color }) => [part, color])).toEqual([['A + C', RED], ['B', WHITE]])
    expect(volumes(shells)[0]).toBeCloseTo(500 + 160, 6)
    expect(volumes(shells)[1]).toBeCloseTo(840, 6)
  })

  it('one colour is exactly what the other formats write', () => {
    const group = groupOf([['A', RED, box([10, 10, 10], [0, 0, 0])], ['B', RED, box([10, 10, 10], [5, 0, 0])]])
    expect(shellsOf(group)).toEqual(exportSolidsOf(group).map((shell) => ({ ...shell, color: RED })))
  })

  it('a bare solid is one shell in the whole-body colour', () => {
    const solid = box([1, 1, 1], [0, 0, 0])
    expect(colorShellsOf(solid, (name) => (name === undefined ? BLUE : RED))).toEqual([{ solid, color: BLUE }])
  })

  it('a group with no visible part is refused, as it is for STL', () => {
    const group = groupOf([['A', RED, box([1, 1, 1], [0, 0, 0]), { hidden: true }]])
    expect(() => exportSolidsOf(group)).toThrow(/no pieces/)
    expect(() => shellsOf(group)).toThrow(/no pieces/)
  })

  it('gears stay separate shells whatever their colours, and nothing is cut from them', () => {
    const pair = /** @type {any} */ (evaluate([{ id: 'p', op: 'gear.pair', params: libraryRow('gear.pair').defaults }]).byId.get('p'))
    const shells = colorShellsOf(pair, (name) => (name === pair.names[0] ? RED : WHITE))
    expect(shells.map(({ part, solid }) => [part, solid === pair.parts[/** @type {string} */ (part)]])).toEqual(pair.names.map((/** @type {string} */ name) => [name, true]))
  })
})

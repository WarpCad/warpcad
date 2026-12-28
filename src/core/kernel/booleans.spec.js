// SPDX-License-Identifier: AGPL-3.0-or-later
// Every boolean the kernel runs on solids keeps the whole of each flat face (TODO/core-190), as Split has
// since core-177. `@jscad/modeling` merges a boolean's fragments with a sweep that loses parts of a face: a
// wing with a box joined to it, cut out of it or crossed with it had the wrong volume, and often open edges.
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'
import intersectSub from '@jscad/modeling/src/operations/booleans/intersectGeom3Sub.js'
import subtractSub from '@jscad/modeling/src/operations/booleans/subtractGeom3Sub.js'
import unionSub from '@jscad/modeling/src/operations/booleans/unionGeom3Sub.js'

import { naca4 } from '../../sketch/curves.js'
import { evaluate } from './index.js'
import * as booleans from './retessellate.js'
import { policyFor } from './tessellation.js'
import { makeWatertight, openEdgesOf } from './watertight.js'

const { geometries, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Vec3 */

/** The pieces of each result before any merge, so the volume owes nothing to either sweep. */
const FRAGMENTS = { union: unionSub, subtract: subtractSub, intersect: intersectSub }
const KINDS = /** @type {(keyof typeof FRAGMENTS)[]} */ (Object.keys(FRAGMENTS))

/** A 24-slice NACA 2412 panel standing on its root: chord 150 to 87 mm over 200 mm, 3 degrees of washout. */
const WING = {
  id: 'wing',
  op: 'primitive.sketch',
  params: {
    center: [0, 0, 0],
    extrusion: { method: 'loft', resolution: 0 },
    slices: Array.from({ length: 24 }, (_, index) => {
      const share = index / 23
      const turn = (-3 * share * Math.PI) / 180
      const pointsMm = naca4('2412', 150 - 63 * share, { points: 80 }).map(([x, y]) => [
        x * Math.cos(turn) - y * Math.sin(turn),
        x * Math.sin(turn) + y * Math.cos(turn),
      ])
      return { id: `s${index}`, zMm: 200 * share, profiles: [{ id: `p${index}`, kind: 'polyline', role: 'solid', closed: true, pointsMm }] }
    }),
  },
}

/** @param {Geom3} solid */
const loops = (solid) => geometries.geom3.toPolygons(solid).map(({ vertices }) => vertices.map((vertex) => Array.from(vertex)))

describe('Union, Subtract and Intersect on a lofted wing', { timeout: 30_000 }, () => {
  const placed = /** @type {{ size: Vec3, center: Vec3 }[]} */ ([
    { size: [40, 60, 30], center: [35, 2, 87] },
    { size: [40, 60, 30], center: [35, 2, 121] },
    { size: [30, 60, 80], center: [35, 2, 121] },
  ])

  it.each(placed.flatMap((box) => KINDS.map((kind) => ({ kind, ...box }))))('$kind with a $size box at $center', ({ kind, size, center }) => {
    const { byId } = evaluate(
      [WING, { id: 'box', op: 'primitive.cuboid', params: { size, center } }, { id: 'it', op: `boolean.${kind}`, target: 'wing', operands: ['box'] }],
      { policy: policyFor('normal') }
    )
    const solid = /** @type {(id: string) => Geom3} */ ((id) => /** @type {Geom3} */ (byId.get(id)))
    const expected = measurements.measureVolume(FRAGMENTS[kind](solid('wing'), solid('box')))
    expect(Math.abs(measurements.measureVolume(solid('it')) - expected)).toBeLessThan(0.001)
    expect(openEdgesOf(makeWatertight(solid('it'))).openEdges).toBe(0)
  })
})

describe('they take what JSCAD’s booleans take', () => {
  const box = primitives.cuboid({ size: [20, 20, 20] })
  const rod = transforms.rotate([0.3, 0.2, 0.1], primitives.cylinder({ radius: 6, height: 40, segments: 32 }))
  const ball = primitives.sphere({ radius: 11, segments: 24, center: [6, 5, 4] })
  const square = primitives.square({ size: 10 })
  const disc = primitives.circle({ radius: 4, segments: 16, center: [4, 3] })
  const path = geometries.path2.fromPoints({}, [[0, 0], [1, 0]])

  it.each(KINDS)('%s: solids in a list, nested or one by one', (kind) => {
    const jscad = modeling.booleans[kind]
    const expected = loops(jscad(box, rod, ball))
    expect(loops(booleans[kind]([box, rod, ball]))).toEqual(expected)
    expect(loops(booleans[kind](box, [rod, [ball]]))).toEqual(expected)
    expect(loops(booleans[kind](box, rod, ball))).toEqual(expected)
    expect(loops(booleans[kind]([box]))).toEqual(loops(jscad([box])))
  })

  it.each(KINDS)('%s: outlines come out as JSCAD’s', (kind) => {
    const jscad = modeling.booleans[kind]
    expect(geometries.geom2.toSides(booleans[kind](square, disc))).toEqual(geometries.geom2.toSides(jscad(square, disc)))
    expect(geometries.geom2.toSides(booleans[kind]([square, disc]))).toEqual(geometries.geom2.toSides(jscad([square, disc])))
  })

  it.each(KINDS)('%s: refuses what JSCAD’s refuses, in its words', (kind) => {
    const own = /** @type {(...shapes: any[]) => any} */ (booleans[kind])
    const jscad = /** @type {(...shapes: any[]) => any} */ (modeling.booleans[kind])
    for (const shapes of [[], [[]], [box, square], [square, box], [box, path], [box, undefined]]) {
      /** @param {(...shapes: any[]) => any} run */
      const message = (run) => {
        try {
          run(...shapes)
        } catch (error) {
          return /** @type {Error} */ (error).message
        }
        return null
      }
      expect(message(jscad)).toEqual(expect.any(String))
      expect(message(own)).toBe(message(jscad))
    }
    expect(own(path, path)).toBe(path)
  })
})

describe('no kernel file goes back to JSCAD’s own booleans', () => {
  const folder = fileURLToPath(new URL('../../', import.meta.url))
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(
    (name) => name.endsWith('.js') && !name.endsWith('.spec.js') && !name.includes('__fixtures__') && !name.endsWith('kernel/retessellate.js')
  )

  it('only retessellate.js takes them from the package', () => {
    expect(files).toContain('core/kernel/registry.js')
    const offenders = files.filter((name) => {
      const code = readFileSync(`${folder}${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      return /modeling\s*\.\s*booleans|\{[^}]*\bbooleans\b[^}]*\}\s*=\s*modeling|modeling\/src\/operations\/booleans|from '@jscad\/modeling\/src\/operations\/modifiers\/retessellate/.test(code)
    })
    expect(offenders).toEqual([])
  })
})

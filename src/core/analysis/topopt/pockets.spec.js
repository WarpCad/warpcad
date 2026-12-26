// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { describe, expect, it } from 'vitest'

import { selfIntersects, signedAreaMm2 } from '../../../sketch/profile.js'
import { createDocument } from '../../document.js'
import { createGroup, evaluate } from '../../kernel/index.js'
import { triangleSoup } from '../../kernel/meshQuery.js'
import { closedShellsOf, massPropertiesOf } from '../massProperties.js'
import { fitPockets, pocketRecords } from './pockets.js'

/** @typedef {import('./cuts.js').CutOutline} CutOutline */
/** @typedef {import('./cuts.js').CutAxis} CutAxis */
/** @typedef {[number, number, number]} Vec3 */

const { geometries } = modeling
const AXES = /** @type {const} */ (['x', 'y', 'z'])
/** How deep every body is along its cut, mm. */
const DEEP = 10

/**
 * A block with a layout on it: `across` cells of 1 mm, `DEEP` mm along the axis, its low corner at
 * (3, −5, 7) so that nothing is centred on the origin.
 *
 * @param {object} asked
 * @param {CutAxis} [asked.axis]
 * @param {[number, number]} [asked.across]
 * @param {(u: number, v: number) => number} asked.density At a cell's centre, mm from the low corner.
 * @param {(u: number, v: number) => boolean} [asked.kept]
 */
function blockWith({ axis = 'z', across = [30, 20], density, kept = () => false }) {
  const a = AXES.indexOf(axis)
  const [u, v] = [0, 1, 2].filter((i) => i !== a)
  const low = /** @type {Vec3} */ ([3, -5, 7])
  const size = /** @type {Vec3} */ ([0, 0, 0])
  size[a] = DEEP
  size[u] = across[0]
  size[v] = across[1]
  const cells = across[0] * across[1]
  /** @type {CutOutline} */
  const outline = {
    axis,
    plane: [AXES[u], AXES[v]],
    dims: across,
    originMm: [low[u], low[v]],
    cellSizeMm: 1,
    fromMm: low[a],
    toMm: low[a] + DEEP,
    density: new Float64Array(cells),
    kept: new Uint8Array(cells),
    inside: new Uint8Array(cells).fill(1),
  }
  for (let c = 0; c < cells; c++) {
    const at = /** @type {[number, number]} */ ([(c % across[0]) + 0.5, Math.floor(c / across[0]) + 0.5])
    outline.kept[c] = kept(...at) ? 1 : 0
    outline.density[c] = outline.kept[c] === 1 ? 1 : density(...at)
  }
  const document = createDocument({ resolution: 'normal' })
  document.append(
    { id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size, center: /** @type {Vec3} */ (low.map((l, i) => l + size[i] / 2)) } },
    { origin: 'local' },
  )
  const original = document.bodies()[0].geometry
  return { outline, document, original, low, size, u, v, a, volumeMm3: size[0] * size[1] * size[2] }
}

/** How much of a cell is outside a circle: 0 inside it, 1 outside, the share on its rim. */
const roundHole = (/** @type {number} */ cu, /** @type {number} */ cv, /** @type {number} */ r) => (/** @type {number} */ u, /** @type {number} */ v) => {
  let out = 0
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (Math.hypot(u - 0.5 + (i + 0.5) / 8 - cu, v - 0.5 + (j + 0.5) / 8 - cv) > r) out += 1 / 64
  return out
}
/** 0 in the rectangle, 1 outside it. */
const window = (/** @type {number} */ u0, /** @type {number} */ v0, /** @type {number} */ u1, /** @type {number} */ v1) => (/** @type {number} */ u, /** @type {number} */ v) =>
  u > u0 && u < u1 && v > v0 && v < v1 ? 0 : 1
/** The emptiest of several. @param {((u: number, v: number) => number)[]} fields */
const all = (...fields) => (/** @type {number} */ u, /** @type {number} */ v) => Math.min(...fields.map((f) => f(u, v)))

const OPERAND = { id: 'part', terminal: 'part', name: 'Block', ref: 'part' }

/** Land a fit in the block's own document. @param {ReturnType<typeof blockWith>} block @param {any} fit */
function land(block, fit) {
  const records = pocketRecords(block.document, OPERAND, fit.cut)
  block.document.appendAll(records, { origin: 'local' })
  const bodies = block.document.bodies()
  expect(bodies).toHaveLength(1)
  return { records, geometry: bodies[0].geometry }
}

/** @param {any} geometry */
function volumeOf(geometry) {
  const properties = massPropertiesOf(geometry)
  if (!properties.ok) throw new Error(properties.reason)
  return properties.volumeMm3
}

/** The flat area of a body on one plane. @param {any} geometry @param {number} axis @param {number} atMm */
function areaOnPlane(geometry, axis, atMm) {
  const closed = closedShellsOf(geometry)
  if (!closed.ok) throw new Error(closed.reason)
  let area = 0
  for (const shell of closed.shells) {
    const soup = triangleSoup(shell)
    for (let t = 0; t < soup.count; t++) if ([0, 3, 6].every((p) => Math.abs(soup.positions[9 * t + p + axis] - atMm) < 1e-4)) area += soup.areas[t]
  }
  return area
}

/** The kernel, for a spec that wants to watch or break it. @param {any} original @param {readonly any[]} records @returns {any} */
const kernel = (original, records) => evaluate(records, { initial: { byId: new Map([['original', original]]), group: createGroup('') } }).byId.get(records.at(-1).id)

/** @param {any} outcome */
function fitted(outcome) {
  if (!outcome.ok) throw new Error(`${outcome.code}: ${outcome.reason}`)
  return outcome
}

describe('fitPockets', () => {
  it('traces one round hole to one outline of its area and place', async () => {
    const block = blockWith({ density: roundHole(11, 8, 5) })
    const hole = Math.PI * 25
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - hole * DEEP, keptFaces: [] }))
    expect(fit.cut.pockets).toHaveLength(1)
    const [{ role, pointsMm }] = fit.cut.pockets
    expect(role).toBe('solid')
    expect(Math.abs(Math.abs(signedAreaMm2(pointsMm)) / hole - 1)).toBeLessThan(0.01)
    for (const [x, y] of pointsMm) expect(Math.abs(Math.hypot(x - (3 + 11), y - (-5 + 8)) - 5)).toBeLessThan(0.25)
    // Few enough points to edit, on a grid a person can read.
    expect(pointsMm.length).toBeLessThan(40)
    for (const value of pointsMm.flat()) expect(value).toBe(Math.round(value * 100) / 100)
  })

  it('meets the volume asked within 0.2 %, on the body it returns', async () => {
    const block = blockWith({ density: all(window(4, 4, 13, 16), window(17, 4, 26, 16)) })
    for (const share of [0.6, 0.64, 0.68]) {
      const target = share * block.volumeMm3
      const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }))
      expect(Math.abs(fit.volumeMm3 / target - 1)).toBeLessThanOrEqual(0.002)
      expect(volumeOf(fit.geometry)).toBe(fit.volumeMm3)
      expect(fit.cut.pockets).toHaveLength(2)
    }
  })

  it('returns records that build the same body in the document, and writes nothing itself', async () => {
    const block = blockWith({ axis: 'x', density: roundHole(11, 8, 5) })
    const before = block.document.bodies()[0].geometry
    const target = block.volumeMm3 - Math.PI * 25 * DEEP
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }))
    expect(block.document.bodies()[0].geometry).toBe(before)
    const { records, geometry } = land(block, fit)
    expect(records.map((record) => record.op)).toEqual(['primitive.sketch', 'transform.rotate', 'boolean.subtract'])
    expect(records[0].name).toBe('Pockets')
    expect(records[1].supersedes).toBe(records[0].id)
    expect(records[2]).toMatchObject({ target: 'part', operands: [records[1].id], consumes: ['part', records[1].id] })
    expect(new Set(records.map((record) => record.id)).size).toBe(3)
    expect(volumeOf(geometry)).toBeCloseTo(fit.volumeMm3, 6)
    // Plain data, so it can cross from a worker.
    expect(structuredClone(fit.cut)).toEqual(fit.cut)
    expect(JSON.parse(JSON.stringify(fit.cut))).toEqual(fit.cut)
  })

  it.each(AXES)('puts an off-centre hole along %s where the field has it', async (axis) => {
    const block = blockWith({ axis, density: roundHole(8, 14, 3) })
    const target = block.volumeMm3 - Math.PI * 9 * DEEP
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }))
    const { records, geometry } = land(block, fit)
    expect(records.some((record) => record.op === 'transform.rotate')).toBe(axis !== 'z')
    // The wall of the hole: every corner of the body that is not on the block's outside, across the axis.
    const closed = closedShellsOf(geometry)
    if (!closed.ok) throw new Error(closed.reason)
    const { u, v, a, low, size } = block
    let corners = 0
    /** @type {Set<number>} */
    const ends = new Set()
    for (const polygon of geometries.geom3.toPolygons(closed.shells[0])) {
      for (const vertex of polygon.vertices) {
        const [du, dv] = [vertex[u] - low[u], vertex[v] - low[v]]
        if (du < 1e-6 || dv < 1e-6 || du > size[u] - 1e-6 || dv > size[v] - 1e-6) continue
        corners += 1
        ends.add(Math.round((vertex[a] - low[a]) * 1e6) / 1e6)
        expect(Math.abs(Math.hypot(du - 8, dv - 14) - 3)).toBeLessThan(0.25)
      }
    }
    expect(corners).toBeGreaterThan(20)
    // Right through, from one end to the other.
    expect(ends.has(0) && ends.has(DEEP)).toBe(true)
  })

  it('leaves the kept faces exactly as they were', async () => {
    // Kept a wall deep at the back; everything beside it is to go, right up to it and out at the front and sides.
    const block = blockWith({ axis: 'y', density: all(window(0, 0, 12, 18), window(18, 5, 30, 18)), kept: (_, v) => v > 18 })
    const { low, size, v } = block
    const keptFaces = [{ axis: /** @type {2} */ (v), sign: /** @type {1} */ (1), atMm: low[v] + size[v] }]
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: 0.4 * block.volumeMm3, keptFaces }))
    const { geometry } = land(block, fit)
    expect(Math.abs(areaOnPlane(geometry, v, low[v] + size[v]) - 30 * DEEP)).toBeLessThan(1e-6)
    expect(areaOnPlane(geometry, v, low[v])).toBeLessThan(30 * DEEP - 50)
  })

  it('keeps a kept column solid at a level that would eat into it', async () => {
    // More is to go than the layout has empty, so the level climbs and the outlines spread, but not into what is kept.
    const block = blockWith({ density: window(6, 6, 24, 18), kept: (_, v) => v > 18 })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - 1.08 * 18 * 12 * DEEP, keptFaces: [] }))
    expect(fit.level).toBeGreaterThan(0.6)
    const { low, v } = block
    const reach = Math.max(...fit.cut.pockets[0].pointsMm.map((/** @type {number[]} */ point) => point[1] - low[v]))
    expect(reach).toBeLessThan(18.05)
  })

  it('gives one closed body still when a point is moved in the sketch', async () => {
    const block = blockWith({ axis: 'y', density: all(window(4, 4, 13, 16), window(17, 4, 26, 16)) })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: 0.64 * block.volumeMm3, keptFaces: [] }))
    const records = structuredClone(pocketRecords(block.document, OPERAND, fit.cut))
    const [first] = /** @type {any} */ (records[0]).params.slices[0].profiles
    first.pointsMm[0][0] += 0.7
    first.pointsMm[0][1] -= 0.4
    block.document.appendAll(records, { origin: 'local' })
    const [body, ...others] = block.document.bodies()
    expect(others).toEqual([])
    const volume = volumeOf(body.geometry)
    expect(volume).not.toBeCloseTo(fit.volumeMm3, 3)
    expect(volume / fit.volumeMm3).toBeCloseTo(1, 1)
  })
})

describe('fitPockets, degenerate layouts', () => {
  it('keeps a web one cell thick between two pockets as one closed body', async () => {
    const block = blockWith({ density: all(window(4, 4, 14, 16), window(15, 4, 25, 16)) })
    const target = block.volumeMm3 - 2 * 10 * 12 * DEEP
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }))
    expect(fit.cut.pockets.map((/** @type {any} */ pocket) => pocket.role)).toEqual(['solid', 'solid'])
    expect(volumeOf(land(block, fit).geometry)).toBeCloseTo(fit.volumeMm3, 6)
  })

  it('refuses a layout cut in two', async () => {
    const block = blockWith({ density: window(12, -1, 18, 21) })
    const outcome = await fitPockets({ ...block, targetVolumeMm3: 0.8 * block.volumeMm3, keptFaces: [] })
    expect(outcome).toMatchObject({ ok: false, code: 'pieces' })
    expect(/** @type {any} */ (outcome).reason).toMatch(/2 separate pieces/)
  })

  it('stops a pocket at the layer kept at one end', async () => {
    for (const axis of AXES) {
      for (const keptLayersMm of /** @type {[number, number][]} */ ([[2.5, 0], [0, 2.5]])) {
        const block = blockWith({ axis, density: window(6, 6, 20, 14) })
        const { low, a, u, v, size } = block
        const [near, far] = keptLayersMm[0] > 0 ? [low[a], low[a] + DEEP] : [low[a] + DEEP, low[a]]
        const keptFaces = [{ axis: /** @type {0 | 1 | 2} */ (a), sign: /** @type {1 | -1} */ (keptLayersMm[0] > 0 ? -1 : 1), atMm: near }]
        const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - 14 * 8 * 7.5, keptFaces, keptLayersMm }))
        const { geometry } = land(block, fit)
        const whole = size[u] * size[v]
        expect(areaOnPlane(geometry, a, near)).toBeCloseTo(whole, 6)
        // The floor of the pocket is the kept layer's inner side.
        const floor = areaOnPlane(geometry, a, near + (keptLayersMm[0] > 0 ? 2.5 : -2.5))
        expect(floor).toBeGreaterThan(100)
        expect(areaOnPlane(geometry, a, far)).toBeCloseTo(whole - floor, 6)
      }
    }
  })

  it('refuses a cut kept at both ends', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    const outcome = await fitPockets({ ...block, targetVolumeMm3: 0.8 * block.volumeMm3, keptFaces: [], keptLayersMm: [2, 2] })
    expect(outcome).toMatchObject({ ok: false, code: 'cavity' })
  })

  it('drops an island standing free in a pocket, and the pocket inside it', async () => {
    // A ring cut out, a ring of material in it, and a hole in the middle of that.
    const island = (/** @type {number} */ u, /** @type {number} */ v) => (window(4, 3, 26, 17)(u, v) === 0 && (window(9, 6, 21, 14)(u, v) === 1 || window(12, 8, 18, 12)(u, v) === 0) ? 0 : 1)
    const block = blockWith({ density: island })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - 22 * 14 * DEEP, keptFaces: [] }))
    expect(fit.cut.pockets.map((/** @type {any} */ pocket) => pocket.role)).toEqual(['solid'])
    expect(volumeOf(land(block, fit).geometry)).toBeCloseTo(fit.volumeMm3, 6)
  })

  it('keeps an island in a blind pocket, which stands on its floor', async () => {
    const island = (/** @type {number} */ u, /** @type {number} */ v) => (window(4, 3, 26, 17)(u, v) === 0 && window(11, 7, 19, 13)(u, v) === 1 ? 0 : 1)
    const block = blockWith({ density: island })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - (22 * 14 - 8 * 6) * 8, keptFaces: [], keptLayersMm: [2, 0] }))
    expect(fit.cut.pockets.map((/** @type {any} */ pocket) => pocket.role)).toEqual(['solid', 'hole'])
    expect(volumeOf(land(block, fit).geometry)).toBeCloseTo(fit.volumeMm3, 6)
  })

  it('refuses a through pocket round an island that is kept', async () => {
    const island = (/** @type {number} */ u, /** @type {number} */ v) => (window(4, 3, 26, 17)(u, v) === 0 && window(11, 7, 19, 13)(u, v) === 1 ? 0 : 1)
    const block = blockWith({ density: island, kept: (u, v) => window(14, 9, 16, 11)(u, v) === 0 })
    const outcome = await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - (22 * 14 - 8 * 6) * DEEP, keptFaces: [] })
    expect(outcome).toMatchObject({ ok: false, code: 'pieces' })
  })

  it('drops a pocket under two walls each way', async () => {
    const block = blockWith({ density: all(window(4, 4, 16, 16), window(22, 9, 24, 11)) })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - 12 * 12 * DEEP, keptFaces: [] }))
    expect(fit.cut.pockets).toHaveLength(1)
  })

  it('never hands on an outline that crosses itself once simplified', async () => {
    // A tongue of material on an arc, whose two sides nearly meet at some level: simplified by the usual 0.15 of a cell,
    // they cross. Found by searching thicknesses. The body is never cut here, so the levels climb through the whole range.
    const thick = 1.46
    const tongue = (/** @type {number} */ u, /** @type {number} */ v) => {
      let on = 0
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        const x = u - 0.5 + (i + 0.5) / 8
        if (x > 8 && Math.abs(Math.hypot(x - 15, v - 0.5 + (j + 0.5) / 8 + 4) - 14) < thick / 2) on += 1 / 64
      }
      return on
    }
    const block = blockWith({ density: (u, v) => (window(4, 4, 26, 16)(u, v) === 1 ? 1 : tongue(u, v)) })
    let rings = 0
    let crossed = 0
    await fitPockets({ ...block, targetVolumeMm3: 0.5 * block.volumeMm3, keptFaces: [], keptLayersMm: [2, 0] }, {
      evaluate: (original, records) => {
        for (const profile of /** @type {any} */ (records[0]).params.slices[0].profiles) {
          rings += 1
          if (selfIntersects(profile)) crossed += 1
        }
        return original
      },
    })
    expect(rings).toBeGreaterThan(12)
    expect(crossed).toBe(0)
  })

  it('counts a hollow original as one piece', async () => {
    const block = blockWith({ density: window(16, 6, 26, 14) })
    const { low } = block
    block.document.appendAll(
      [
        { id: 'void', op: 'primitive.cuboid', name: 'Void', params: { size: [4, 4, 4], center: [low[0] + 7, low[1] + 10, low[2] + 5] } },
        { id: 'hollow', op: 'boolean.subtract', name: 'Hollow', target: 'part', operands: ['void'], consumes: ['part', 'void'] },
      ],
      { origin: 'local' },
    )
    const original = block.document.bodies()[0].geometry
    const fit = fitted(await fitPockets({ ...block, original, targetVolumeMm3: volumeOf(original) - 800, keptFaces: [] }))
    expect(fit.cut.pockets).toHaveLength(1)
  })

  it('refuses a layout with nothing to cut, and one with no body', async () => {
    const block = blockWith({ density: () => 1 })
    const asked = { ...block, targetVolumeMm3: 0.5 * block.volumeMm3, keptFaces: [] }
    expect(await fitPockets(asked)).toMatchObject({ ok: false, code: 'empty' })
    const nowhere = { ...block.outline, inside: new Uint8Array(block.outline.inside.length) }
    expect(await fitPockets({ ...asked, outline: nowhere })).toMatchObject({ ok: false, code: 'empty' })
  })

  it('refuses a volume no level reaches, too little or too much', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    for (const share of [0.3, 0.99]) {
      const outcome = await fitPockets({ ...block, targetVolumeMm3: share * block.volumeMm3, keptFaces: [] })
      expect(outcome).toMatchObject({ ok: false, code: 'volume' })
    }
    // Everything to go: no level leaves a body.
    const gone = blockWith({ density: () => 0 })
    expect(await fitPockets({ ...gone, targetVolumeMm3: 0.5 * gone.volumeMm3, keptFaces: [] })).toMatchObject({ ok: false, code: 'volume' })
    for (const target of [0, -1, NaN]) expect(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] })).toMatchObject({ ok: false, code: 'volume' })
  })

  it('refuses when a kept face changed', async () => {
    // The layout opens a pocket on the face, and nothing in it says that face is kept.
    const block = blockWith({ density: window(-1, 6, 14, 14) })
    const keptFaces = [{ axis: /** @type {0} */ (0), sign: /** @type {-1} */ (-1), atMm: block.low[0] }]
    const outcome = await fitPockets({ ...block, targetVolumeMm3: block.volumeMm3 - 14 * 8 * DEEP, keptFaces })
    expect(outcome).toMatchObject({ ok: false, code: 'keptFace' })
    expect(/** @type {any} */ (outcome).reason).toMatch(/200\.000 mm² as drawn, 11\d\.\d+ mm²/)
  })

  it('throws for a kept face the original does not have, rather than pass it unseen', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    const keptFaces = [{ axis: /** @type {0} */ (0), sign: /** @type {-1} */ (-1), atMm: block.low[0] + 1 }]
    await expect(fitPockets({ ...block, targetVolumeMm3: 0.8 * block.volumeMm3, keptFaces })).rejects.toThrow(/no flat face/)
  })
})

describe('fitPockets, when a pocket comes in all at once (TODO/FIND-core-170)', () => {
  /** A dip in the density: `floor` within `r` of its middle, and rising by `slope` a millimetre. */
  const dip = (/** @type {number} */ cu, /** @type {number} */ cv, /** @type {number} */ r, /** @type {number} */ floor, /** @type {number} */ slope) => (/** @type {number} */ u, /** @type {number} */ v) =>
    Math.min(1, Math.max(0, floor + slope * Math.max(0, Math.hypot(u - cu, v - cv) - r)))
  /** One wide pocket, and a small one that is worth cutting only from a level of about 0.52: 58 mm³, 1.3 %, at once. */
  const late = all(dip(10, 10, 5, 0, 0.25), dip(24, 10, 0, 0.35, 0.12))
  const solids = (/** @type {any} */ fit) => fit.cut.pockets.filter((/** @type {any} */ pocket) => pocket.role === 'solid').length

  it('widens the pockets there were, and leaves the new one out', async () => {
    const block = blockWith({ density: late })
    for (const target of [4430, 4440, 4450]) {
      const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }))
      expect(Math.abs(fit.volumeMm3 / target - 1)).toBeLessThanOrEqual(0.002)
      expect(volumeOf(fit.geometry)).toBe(fit.volumeMm3)
      expect(solids(fit)).toBe(1)
    }
    // Either side of the step nothing is left out.
    expect(solids(fitted(await fitPockets({ ...block, targetVolumeMm3: 4470, keptFaces: [] })))).toBe(1)
    expect(solids(fitted(await fitPockets({ ...block, targetVolumeMm3: 4410, keptFaces: [] })))).toBe(2)
  })

  it('leaves it out still when two of the others run into one', async () => {
    // Told apart by how many there are, the new one would come in as those two become one.
    const block = blockWith({ density: all(dip(6, 10, 2.5, 0, 0.2), dip(13.4, 10, 2.5, 0, 0.2), dip(24, 10, 0, -0.01, 0.12)) })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: 5300, keptFaces: [] }))
    expect(Math.abs(fit.volumeMm3 / 5300 - 1)).toBeLessThanOrEqual(0.002)
    expect(solids(fit)).toBe(1)
    for (const [x] of fit.cut.pockets[0].pointsMm) expect(x - block.low[0]).toBeLessThan(20)
  })

  it('leaves out what stands inside it too', async () => {
    // The new pocket is a ring round a kept column.
    const off = (/** @type {number} */ u, /** @type {number} */ v) => Math.max(Math.abs(u - 24.5), Math.abs(v - 10.5))
    const block = blockWith({ density: (u, v) => Math.min(dip(10, 10, 5, 0, 0.25)(u, v), off(u, v) < 4 ? 0.5 : 1), kept: (u, v) => off(u, v) < 2 })
    const fit = fitted(await fitPockets({ ...block, targetVolumeMm3: 4490, keptFaces: [] }))
    expect(fit.cut.pockets.map((/** @type {any} */ pocket) => pocket.role)).toEqual(['solid'])
  })

  it('refuses still when the others cannot make up the step', async () => {
    // 80 mm² that go at once at a level of 0.5, beside a window with upright sides.
    const block = blockWith({ density: (u, v) => Math.min(window(3, 6, 11, 14)(u, v), window(16, 6, 26, 14)(u, v) === 0 ? 0.5 : 1) })
    const outcome = await fitPockets({ ...block, targetVolumeMm3: 6000 - 640 - 400, keptFaces: [] })
    expect(outcome).toMatchObject({ ok: false, code: 'volume' })
    expect(/** @type {any} */ (outcome).reason).toMatch(/leaves 4960 mm³ of material: the nearest leaves \d+ mm³/)
  })

  it('can be stopped while it widens them', async () => {
    const block = blockWith({ density: late })
    const controller = new AbortController()
    let calls = 0
    const outcome = await fitPockets({ ...block, targetVolumeMm3: 4440, keptFaces: [] }, {
      signal: controller.signal,
      sliceMs: 0,
      evaluate: (original, records) => {
        // The levels alone take 13.
        if (++calls === 14) controller.abort()
        return kernel(original, records)
      },
    })
    expect(outcome).toMatchObject({ ok: false, cancelled: true })
    expect(calls).toBe(14)
  })

  it('fits the 30 × 15 × 15 mm block that was refused 0.5 % off', async () => {
    // The optimiser's own layout along y: held at −x and kept there, 190 N on +x toward (−60, 0, 180), half to stay. A
    // column a digit, base 36, from 0 empty to z solid.
    const rows = [
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzz20000zz',
      'zzzzzzzzzzzz8000000000001vzzzz1000zz',
      'zzzzzzzzzzzx00000000000001zzzzz100zz',
      'zzz00000zzzz00000000000001xyyzzz1gzz',
      'zz0000000zzz3000000000000uy300zzzzzz',
      'zz00000000zzz000000000002yy0001zzzzz',
      'zz000000000yzy0000000000vzx0000wzzzz',
      'zz0000000000zzy000000000yz80001zzzzz',
      'zz0000000000wzzy00000000zz6000zzzzzz',
      'zz0000000000uzzz00000002zzz30zzzzzzz',
      'zz0000000000zzzzy000000zzzzzzzzzzzzz',
      'zz100000000yzzyzzz0000zzzzzzzx501zzz',
      'zzz0000000yzz100zzz00zzzzz50000000zz',
      'zzzz00000zzzz000xzzzzzzz0000000000zz',
      'zzzzz000zzzzzx00zzzzzz200000000000zz',
      'zzzzzz0zzzzzzzyzzzzzz0000000000000zz',
      'zzzzzzzzzzzzzzzzzzzz00000000000000zz',
      'zzzzzzzzzzzzzzzzzzz000000000000000zz',
    ]
    const document = createDocument({ resolution: 'normal' })
    document.append({ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size: [30, 15, 15], center: [0, 0, 7.5] } }, { origin: 'local' })
    const original = document.bodies()[0].geometry
    const columns = rows.join('')
    /** @type {CutOutline} */
    const outline = {
      axis: 'y',
      plane: ['x', 'z'],
      dims: [36, 18],
      originMm: [-15, 0],
      cellSizeMm: 30 / 36,
      fromMm: -7.5,
      toMm: 7.5,
      density: Float64Array.from(columns, (digit) => parseInt(digit, 36) / 35),
      kept: Uint8Array.from(columns, (_, c) => (c % 36 < 2 || c % 36 > 33 ? 1 : 0)),
      inside: new Uint8Array(36 * 18).fill(1),
    }
    const target = 3334
    const fit = fitted(await fitPockets({ outline, original, targetVolumeMm3: target, keptFaces: [{ axis: 0, sign: -1, atMm: -15 }] }))
    expect(Math.abs(fit.volumeMm3 / target - 1)).toBeLessThanOrEqual(0.002)
    expect(solids(fit)).toBe(5)
    document.appendAll(pocketRecords(document, OPERAND, fit.cut), { origin: 'local' })
    expect(volumeOf(document.bodies()[0].geometry)).toBeCloseTo(fit.volumeMm3, 6)
    expect(areaOnPlane(document.bodies()[0].geometry, 0, -15)).toBeCloseTo(15 * 15, 6)
  })
})

describe('fitPockets, when the boolean leaves the body open', () => {
  /** @param {any} geometry A body with one of its faces missing. */
  const torn = (geometry) => geometries.geom3.create(geometries.geom3.toPolygons(geometry).slice(1))

  it('tries four nearby levels, then refuses', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    const target = block.volumeMm3 - 14 * 8 * DEEP
    for (const [open, ok] of /** @type {[number, boolean][]} */ ([[4, true], [5, false]])) {
      let calls = 0
      const outcome = await fitPockets({ ...block, targetVolumeMm3: target, keptFaces: [] }, { evaluate: (original, records) => (calls++ < open ? torn(kernel(original, records)) : kernel(original, records)) })
      expect(outcome.ok).toBe(ok)
      if (outcome.ok) expect(outcome.openTrials).toBe(4)
      else {
        expect(outcome).toMatchObject({ code: 'open' })
        expect(calls).toBe(5)
        expect(outcome.reason).toMatch(/closed solid/)
      }
    }
  })

  it('reads a kernel that throws the same way, and says what it threw', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    const outcome = await fitPockets({ ...block, targetVolumeMm3: 0.8 * block.volumeMm3, keptFaces: [] }, { evaluate: () => { throw new Error('no such luck') } })
    expect(outcome).toMatchObject({ ok: false, code: 'open' })
    expect(/** @type {any} */ (outcome).reason).toMatch(/no such luck/)
  })
})

describe('fitPockets, stopped', () => {
  it('answers cancelled before it starts, and between two trials', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    const asked = { ...block, targetVolumeMm3: 0.3 * block.volumeMm3, keptFaces: [] }
    const early = new AbortController()
    early.abort()
    expect(await fitPockets(asked, { signal: early.signal })).toMatchObject({ ok: false, cancelled: true })

    const controller = new AbortController()
    let calls = 0
    const outcome = await fitPockets(asked, {
      signal: controller.signal,
      sliceMs: 0,
      evaluate: (original, records) => {
        // As a worker's cancel message: heard only when the fit lets the event loop run.
        if (++calls === 2) setTimeout(() => controller.abort(), 0)
        return kernel(original, records)
      },
    })
    expect(outcome).toMatchObject({ ok: false, cancelled: true })
    expect(calls).toBeLessThanOrEqual(3)
  })

  it('reports progress that only rises, to 1', async () => {
    const block = blockWith({ density: window(6, 6, 20, 14) })
    /** @type {number[]} */
    const seen = []
    fitted(await fitPockets({ ...block, targetVolumeMm3: 0.79 * block.volumeMm3, keptFaces: [] }, { onProgress: (progress) => seen.push(progress) }))
    expect(seen.length).toBeGreaterThan(1)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    expect(seen.at(-1)).toBe(1)
  })
})

describe('fitPockets along two axes (TODO/FIND-core-156)', () => {
  /** An L: a 24 × 16 × 4 mm arm and a 4 × 16 × 20 mm plate at its low x end, its low corner at (3, −5, 7). */
  const LOW = /** @type {Vec3} */ ([3, -5, 7])
  const elbow = () => {
    const document = createDocument({ resolution: 'normal' })
    const boxed = (/** @type {string} */ id, /** @type {Vec3} */ size) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center: LOW.map((l, a) => l + size[a] / 2) } })
    document.appendAll([boxed('arm', [24, 16, 4]), boxed('plate', [4, 16, 20]), { id: 'part', op: 'boolean.union', name: 'Elbow', target: 'arm', operands: ['plate'], consumes: ['arm', 'plate'] }], { origin: 'local' })
    const original = document.bodies()[0].geometry
    return { document, original, volumeMm3: 24 * 16 * 4 + 4 * 16 * 16 }
  }
  /**
   * The elbow seen along one axis, on 1 mm cells, the first and last millimetre of x kept.
   *
   * @param {'y' | 'z'} axis
   * @param {(u: number, v: number) => number} density
   * @returns {CutOutline}
   */
  const seen = (axis, density) => {
    const up = axis === 'y' ? 20 : 16
    const outline = {
      axis,
      plane: /** @type {[CutAxis, CutAxis]} */ (axis === 'y' ? ['x', 'z'] : ['x', 'y']),
      dims: /** @type {[number, number]} */ ([24, up]),
      originMm: /** @type {[number, number]} */ (axis === 'y' ? [LOW[0], LOW[2]] : [LOW[0], LOW[1]]),
      cellSizeMm: 1,
      fromMm: axis === 'y' ? LOW[1] : LOW[2],
      toMm: axis === 'y' ? LOW[1] + 16 : LOW[2] + 20,
      density: new Float64Array(24 * up),
      kept: new Uint8Array(24 * up),
      inside: new Uint8Array(24 * up),
    }
    for (let c = 0; c < 24 * up; c++) {
      const [i, j] = [c % 24, Math.floor(c / 24)]
      outline.inside[c] = axis === 'z' || i < 4 || j < 4 ? 1 : 0
      outline.kept[c] = outline.inside[c] === 1 && (i === 0 || i === 23) ? 1 : 0
      outline.density[c] = outline.kept[c] === 1 ? 1 : density(i + 0.5, j + 0.5)
    }
    return outline
  }
  /** Trims the plate above the arm down to its kept layer, and cuts a window out of the arm that ends at that same layer. */
  const trim = (/** @type {number} */ u, /** @type {number} */ v) => (v > 8 && u < 4 ? 0 : 1)
  const trimmed = seen('y', trim)
  const windowed = seen('z', window(1, 4, 18, 12))
  const KEPT_BACK = /** @type {const} */ ([{ axis: 0, sign: -1, atMm: 3 }])
  // The plate loses 3 × 16 × 12, the arm 17 × 8 × 4, and the plate's foot (4 to 8 mm up) 3 × 8 × 4.
  const LEFT = 24 * 16 * 4 + 4 * 16 * 16 - 3 * 16 * 12 - 17 * 8 * 4 - 3 * 8 * 4

  it('pockets from both axes that meet at a kept face land as two sketches and two Subtracts, watertight, with the volume measured', async () => {
    const { document, original } = elbow()
    const fit = fitted(await fitPockets({ outline: trimmed, thenOutline: windowed, original, targetVolumeMm3: LEFT, keptFaces: KEPT_BACK }))
    expect(fit.cut.axis).toBe('y')
    expect(fit.cut.then.axis).toBe('z')
    expect(fit.cut.then.then).toBeUndefined()
    expect(structuredClone(fit.cut)).toEqual(fit.cut)
    expect(Math.abs(fit.volumeMm3 / LEFT - 1)).toBeLessThanOrEqual(0.002)

    const records = pocketRecords(document, OPERAND, fit.cut)
    expect(records.map(({ op }) => op)).toEqual(['primitive.sketch', 'transform.rotate', 'boolean.subtract', 'primitive.sketch', 'boolean.subtract'])
    expect(new Set(records.map(({ id }) => id)).size).toBe(5)
    expect(records.filter(({ op }) => op === 'primitive.sketch').map(({ name }) => name)).toEqual(['Pockets along Y', 'Pockets along Z'])
    document.appendAll(records, { origin: 'local' })
    const bodies = document.bodies()
    expect(bodies).toHaveLength(1)
    // `volumeOf` throws on an open edge.
    expect(volumeOf(bodies[0].geometry)).toBeCloseTo(fit.volumeMm3, 6)
    expect(areaOnPlane(bodies[0].geometry, 0, 3)).toBeCloseTo(16 * 20, 6)
    expect(areaOnPlane(bodies[0].geometry, 0, 27)).toBeCloseTo(16 * 4, 6)
  })

  it('stays closed at every level it might stop at', async () => {
    const { original, volumeMm3 } = elbow()
    // Slanted edges, so the level moves both outlines through each other's corners.
    const alongY = seen('y', (u, v) => (u < 4 && v > 6 ? Math.min(1, Math.max(0, 0.35 + 0.06 * (12 - v) + 0.05 * u)) : 1))
    const alongZ = seen('z', (u, v) => Math.min(1, Math.max(0, 0.12 * Math.hypot(u - 9, 1.6 * (v - 8)))))
    let tried = 0
    for (const share of [0.55, 0.62, 0.7, 0.78, 0.86]) {
      const outcome = await fitPockets({ outline: alongY, thenOutline: alongZ, original, targetVolumeMm3: share * volumeMm3, keptFaces: KEPT_BACK })
      expect(outcome.ok || outcome.code, `${share}`).not.toBe('open')
      if (!outcome.ok) continue
      tried += 1
      expect(outcome.volumeMm3).toBeCloseTo(volumeOf(outcome.geometry), 9)
    }
    expect(tried).toBeGreaterThanOrEqual(4)
  })

  it('one outline with nothing to cut leaves one sketch, named as ever', async () => {
    const { document, original, volumeMm3 } = elbow()
    for (const [outline, thenOutline, axis] of /** @type {[CutOutline, CutOutline, string][]} */ ([
      [trimmed, seen('z', () => 1), 'y'],
      [seen('y', () => 1), windowed, 'z'],
    ])) {
      const removed = axis === 'y' ? 3 * 16 * 12 : 17 * 8 * 4 + 3 * 8 * 16
      const fit = fitted(await fitPockets({ outline, thenOutline, original, targetVolumeMm3: volumeMm3 - removed, keptFaces: KEPT_BACK }))
      expect(fit.cut.axis).toBe(axis)
      expect(fit.cut.then).toBeUndefined()
      expect(pocketRecords(document, OPERAND, fit.cut)[0].name).toBe('Pockets')
    }
  })

  it('a pocket that comes in all at once is left out when the other outline has nothing to give', async () => {
    const { original } = elbow()
    // A wide pocket through the arm, and a small one worth cutting only from a level of about 0.5: 23 mm³ at once.
    const dip = (/** @type {number} */ u, /** @type {number} */ r, /** @type {number} */ floor, /** @type {number} */ slope) => (/** @type {number} */ x, /** @type {number} */ y) =>
      Math.min(1, Math.max(0, floor + slope * Math.max(0, Math.hypot(x - u, y - 8) - r)))
    const late = seen('z', all(dip(10, 3, 0, 0.25), dip(20, 0, 0.35, 0.12)))
    const target = 2235
    const fit = fitted(await fitPockets({ outline: seen('y', () => 1), thenOutline: late, original, targetVolumeMm3: target, keptFaces: KEPT_BACK }))
    expect(Math.abs(fit.volumeMm3 / target - 1)).toBeLessThanOrEqual(0.002)
    expect(fit.cut.axis).toBe('z')
    expect(fit.cut.pockets).toHaveLength(1)
  })

  it('a volume that steps at one level is met by cutting the second outline deeper than the first', async () => {
    const { original } = elbow()
    // Along y the plate goes all at once, at a level of 0.5. Along z the window grows with the level.
    const stepped = seen('y', (u, v) => (v > 8 && u < 4 ? 0.5 : 1))
    const growing = seen('z', (u, v) => Math.min(1, Math.max(0, 0.1 * Math.hypot(u - 12, v - 8))))
    const at = async (/** @type {number} */ level) => {
      const fit = fitted(await fitPockets({ outline: seen('y', () => 1), thenOutline: growing, original, targetVolumeMm3: level, keptFaces: [] }))
      return fit
    }
    // More than is left once the plate has gone, less than while it stands.
    const whole = await at(24 * 16 * 4 + 4 * 16 * 16 - 260)
    expect(whole.level).toBeGreaterThan(0.45)
    const target = whole.volumeMm3 - 200
    const fit = fitted(await fitPockets({ outline: stepped, thenOutline: growing, original, targetVolumeMm3: target, keptFaces: [] }))
    expect(Math.abs(fit.volumeMm3 / target - 1)).toBeLessThanOrEqual(0.002)
    expect(volumeOf(fit.geometry)).toBeCloseTo(fit.volumeMm3, 9)
  })
})

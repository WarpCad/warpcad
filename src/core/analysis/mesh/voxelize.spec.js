// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { evaluate, evaluateOp } from '../../kernel/index.js'
import { triangleSoup } from '../../kernel/meshQuery.js'
import { policyFor } from '../../kernel/tessellation.js'
import { cellCentreMm, islandsOf, surfaceNodesOf } from './grid.js'
import { DEFAULT_CELL_COUNT, MAX_CELL_COUNT, VOLUME_TOLERANCE, scanOccupancy, voxelize } from './voxelize.js'

const { booleans, geometries, primitives } = modeling

/**
 * A body cut into cubes for the stress solver (`TODO/FIND-core-140`): scanline parity along z, one
 * column per (x, y) cell centre, over the triangles the export writes. The task's bar: volume within
 * 2 % for a box, a sphere, a tube and the bracket fixture at the default cell count, symmetric
 * bodies giving symmetric grids, and every degenerate body either refined or refused with a sentence,
 * never an empty grid in silence.
 */

/** The resolution a new document starts at (`DEFAULT_RESOLUTION`). */
const policy = policyFor('normal')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')

/**
 * @param {import('./voxelize.js').VoxelizeResult} result
 * @returns {import('./voxelize.js').Voxelized}
 */
function ok(result) {
  if (!result.ok) throw new Error(`expected a grid, got a refusal: ${result.reason}`)
  return result
}

/** @param {unknown} geometry */
const asBody = (geometry) => /** @type {any} */ (geometry)

/**
 * Cells whose mirror image across the grid's middle, along `axis`, is not the same.
 *
 * @param {import('./grid.js').VoxelGrid} grid
 * @param {0 | 1 | 2} axis
 */
function mirrorMismatches(grid, axis) {
  const [nx, ny, nz] = grid.dims
  let mismatches = 0
  for (let k = 0; k < nz; k += 1)
    for (let j = 0; j < ny; j += 1)
      for (let i = 0; i < nx; i += 1) {
        const mi = axis === 0 ? nx - 1 - i : i
        const mj = axis === 1 ? ny - 1 - j : j
        const mk = axis === 2 ? nz - 1 - k : k
        if (grid.occupancy[i + nx * (j + ny * k)] !== grid.occupancy[mi + nx * (mj + ny * mk)]) mismatches += 1
      }
  return mismatches
}

/** The bracket fixture, evaluated as the app evaluates a document: its scene group. */
function bracket() {
  const text = readFileSync(resolve(ROOT, 'e2e', 'fixtures', 'bracket.warpcad'), 'utf8')
  const records = text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line))
  return evaluate(records, { policy }).group
}

/** @returns {any} A Ø40/Ø20 × 50 tube at the default resolution. */
function tube() {
  const outer = evaluateOp('primitive.cylinder', { diameter: 40, height: 50 }, { policy })
  const inner = evaluateOp('primitive.cylinder', { diameter: 20, height: 60 }, { policy })
  return booleans.subtract(asBody(outer), asBody(inner))
}

describe('voxelize — volume within 2 % at the default cell count (TODO/FIND-core-140)', () => {
  const cases = /** @type {[string, () => any][]} */ ([
    ['a 10 × 20 × 30 box off the origin', () => primitives.cuboid({ size: [10, 20, 30], center: [5, -7, 40] })],
    ['a Ø40 sphere', () => evaluateOp('primitive.sphere', { diameter: 40 }, { policy })],
    ['a Ø40/Ø20 × 50 tube', tube],
    ['the bracket fixture (e2e/fixtures/bracket.warpcad)', bracket],
  ])

  for (const [name, make] of cases) {
    it(`${name}: within ${VOLUME_TOLERANCE * 100} %, without refining, near the default cell count`, () => {
      const result = ok(voxelize(make()))
      expect(Math.abs(result.volumeError)).toBeLessThanOrEqual(VOLUME_TOLERANCE)
      expect(result.volumeToleranceRelative).toBe(VOLUME_TOLERANCE)
      expect(result.refinements).toBe(0)
      expect(result.capped).toBe(false)
      expect(result.requestedCellCount).toBe(DEFAULT_CELL_COUNT)
      expect(result.cellCount).toBeGreaterThan(DEFAULT_CELL_COUNT * 0.6)
      expect(result.cellCount).toBeLessThan(DEFAULT_CELL_COUNT * 1.6)
      expect(result.cellCount).toBe(result.grid.elementCount)
      expect(result.cellSizeMm).toBe(result.grid.cellSizeMm)
      expect(result.gridVolumeMm3).toBeCloseTo(result.cellCount * result.cellSizeMm ** 3, 6)
      expect(result.islands).toBe(1)
    })
  }

  it('a box exactly divisible by the cell size given comes out exact', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [10, 10, 10] }), { cellSizeMm: 1 }))
    expect(result.grid.dims).toEqual([10, 10, 10])
    expect(result.cellCount).toBe(1000)
    expect(result.volumeError).toBeCloseTo(0, 12)
    expect(result.cellSizeMm).toBe(1)
  })

  it('a target cell count sets the size; the size used is returned', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [20, 20, 20] }), { cellCount: 8000 }))
    expect(result.requestedCellCount).toBe(8000)
    expect(result.cellCount).toBeGreaterThan(8000 * 0.7)
    expect(result.cellCount).toBeLessThan(8000 * 1.4)
    expect(result.cellSizeMm).toBeGreaterThan(0)
  })

  it('the grid is plain typed arrays and numbers: nothing for a document to persist or a store to watch', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [4, 4, 4] }), { cellSizeMm: 1 }))
    expect(result.grid.occupancy).toBeInstanceOf(Uint8Array)
    expect(result.grid.elementNodes).toBeInstanceOf(Int32Array)
    expect(result.grid.nodeOfLattice).toBeInstanceOf(Int32Array)
  })
})

describe('voxelize — symmetric bodies give symmetric grids (TODO/FIND-core-140)', () => {
  it('a box centred on the origin is symmetric across all three axes', () => {
    const { grid } = ok(voxelize(primitives.cuboid({ size: [12, 7, 5] })))
    for (const axis of /** @type {const} */ ([0, 1, 2])) expect(mirrorMismatches(grid, axis)).toBe(0)
  })

  it('a sphere at the origin is symmetric across all three axes', () => {
    const { grid } = ok(voxelize(evaluateOp('primitive.sphere', { diameter: 40 }, { policy })))
    for (const axis of /** @type {const} */ ([0, 1, 2])) expect(mirrorMismatches(grid, axis)).toBe(0)
  })

  it('a cylinder is symmetric across x and y, and end to end', () => {
    const { grid } = ok(voxelize(evaluateOp('primitive.cylinder', { diameter: 30, height: 20 }, { policy })))
    for (const axis of /** @type {const} */ ([0, 1, 2])) expect(mirrorMismatches(grid, axis)).toBe(0)
  })
})

describe('scanOccupancy — rays through edges and corners count once (TODO/FIND-core-140)', () => {
  it('an octahedron on an odd grid, whose middle columns run exactly through its edges and apex: every column closes', () => {
    const r = 10
    /** @type {[number, number, number][]} */
    const corners = [
      [r, 0, 0],
      [-r, 0, 0],
      [0, r, 0],
      [0, -r, 0],
      [0, 0, r],
      [0, 0, -r],
    ]
    /** @type {[number, number, number][]} */
    const faces = [
      [0, 2, 4],
      [2, 1, 4],
      [1, 3, 4],
      [3, 0, 4],
      [2, 0, 5],
      [1, 2, 5],
      [3, 1, 5],
      [0, 3, 5],
    ]
    const solid = geometries.geom3.create(faces.map((face) => geometries.poly3.create(face.map((index) => corners[index]))))
    const soup = triangleSoup(solid)
    const n = 21
    const scan = scanOccupancy([soup], [0, 0, 0], [n, n, n], (2 * r) / n)
    expect(scan.oddColumns).toBe(0)
    let occupied = 0
    for (const cell of scan.occupancy) occupied += cell
    // The middle column (x = y = 0) runs apex to apex: all 21 of its cells are inside.
    const middle = (n - 1) / 2
    for (let k = 0; k < n; k += 1) expect(scan.occupancy[middle + n * (middle + n * k)]).toBe(1)
    const volume = occupied * ((2 * r) / n) ** 3
    expect(Math.abs(volume - (4 * r ** 3) / 3) / ((4 * r ** 3) / 3)).toBeLessThan(0.1)
  })
})

describe('voxelize — degenerate bodies are refined or refused, never an empty grid in silence (TODO/FIND-core-140)', () => {
  it('a plate thinner than the default cell is refined until its volume is within tolerance', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [40, 40, 0.4] })))
    expect(result.refinements).toBeGreaterThanOrEqual(1)
    expect(Math.abs(result.volumeError)).toBeLessThanOrEqual(VOLUME_TOLERANCE)
    expect(result.cellCount).toBeGreaterThan(0)
  })

  it('a sheet too thin to resolve under the cap is refused with a sentence naming the cell size', () => {
    const result = voxelize(primitives.cuboid({ size: [100, 100, 0.05] }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toMatch(/thinner than|too thin/)
    expect(result.reason).toMatch(/\d mm/)
  })

  it('two separate blocks are two islands, and say so', () => {
    const a = primitives.cuboid({ size: [10, 10, 10], center: [-15, 0, 0] })
    const b = primitives.cuboid({ size: [10, 10, 10], center: [15, 0, 0] })
    const result = ok(voxelize(asBody(booleans.union(a, b))))
    expect(result.islands).toBe(2)
    expect(Math.abs(result.volumeError)).toBeLessThanOrEqual(VOLUME_TOLERANCE)
  })

  it('a cube with a closed cavity: the cavity is empty and its walls carry surface nodes', () => {
    const outer = primitives.cuboid({ size: [30, 30, 30] })
    const inner = primitives.cuboid({ size: [10, 10, 10] })
    const result = ok(voxelize(asBody(booleans.subtract(outer, inner))))
    expect(Math.abs(result.volumeError)).toBeLessThanOrEqual(VOLUME_TOLERANCE)
    expect(result.islands).toBe(1)
    const { grid } = result
    const [nx, ny, nz] = grid.dims
    const middle = Math.floor(nx / 2) + nx * (Math.floor(ny / 2) + ny * Math.floor(nz / 2))
    expect(grid.occupancy[middle]).toBe(0)
    // Some surface node lies within 6 mm of the centre: on the cavity's wall, not the outside.
    const surface = surfaceNodesOf(grid)
    let inside = 0
    const h = grid.cellSizeMm
    for (const node of surface.nodes) {
      const lattice = grid.latticeOfNode[node]
      const px = nx + 1
      const py = ny + 1
      const x = grid.originMm[0] + (lattice % px) * h
      const y = grid.originMm[1] + (Math.floor(lattice / px) % py) * h
      const z = grid.originMm[2] + Math.floor(lattice / (px * py)) * h
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 6) inside += 1
    }
    expect(inside).toBeGreaterThan(0)
  })

  it('an open body (one face missing) is refused with the watertight sentence', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] }))
    const result = voxelize(geometries.geom3.create(polygons.slice(1)))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight: /)
  })

  it('a non-manifold body (two cubes sharing only an edge) is refused', () => {
    const a = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] }))
    const b = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [15, 15, 5] }))
    const result = voxelize(geometries.geom3.create([...a, ...b]))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight: /)
  })

  it('a zero-volume body (a square and its back face) is refused, not voxelised to nothing', () => {
    /** @type {[number, number, number][]} */
    const square = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
    ]
    const sliver = geometries.geom3.create([geometries.poly3.create(square), geometries.poly3.create([...square].reverse())])
    const result = voxelize(sliver)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/no volume/)
  })

  it('an empty solid is refused', () => {
    const result = voxelize(geometries.geom3.create())
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/no solid geometry/)
  })

  it('a cell count over the cap is held to the cap, and the result says so', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [20, 20, 20] }), { cellCount: MAX_CELL_COUNT * 10 }))
    expect(result.capped).toBe(true)
    expect(result.requestedCellCount).toBe(MAX_CELL_COUNT * 10)
    expect(result.cellCount).toBeLessThanOrEqual(MAX_CELL_COUNT)
    expect(result.notes.join(' ')).toMatch(/cap/)
  })

  it('a cell size so small it would pass the cap is enlarged to the cap, and says so', () => {
    const result = ok(voxelize(primitives.cuboid({ size: [20, 20, 20] }), { cellSizeMm: 0.01 }))
    expect(result.capped).toBe(true)
    expect(result.cellCount).toBeLessThanOrEqual(MAX_CELL_COUNT)
    expect(result.cellSizeMm).toBeGreaterThan(0.01)
  })

  it('a cell count or size that is not a positive number is a caller error', () => {
    const box = primitives.cuboid({ size: [10, 10, 10] })
    expect(() => voxelize(box, { cellCount: 0 })).toThrow(RangeError)
    expect(() => voxelize(box, { cellCount: Number.NaN })).toThrow(RangeError)
    expect(() => voxelize(box, { cellSizeMm: -1 })).toThrow(RangeError)
  })
})

describe('voxelize — what it says it did not check (TODO/FIND-core-140)', () => {
  it('names the stair-step surface and the corner stress it overstates', () => {
    const result = ok(voxelize(evaluateOp('primitive.sphere', { diameter: 20 }, { policy })))
    const text = result.notChecked.join(' ').toLowerCase()
    expect(text).toMatch(/stair/)
    expect(text).toMatch(/peak stress/)
    expect(text).toMatch(/corner/)
  })
})

describe('voxelize — closed findings re-run (TODO/FIND-core-140)', () => {
  it('core-093: a 24-tooth helical gear voxelises to one island, its 24 teeth each joined to the hub', () => {
    const gear = evaluateOp('gear.spur', { teeth: 24, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 25 })
    const result = ok(voxelize(gear))
    expect(Math.abs(result.volumeError)).toBeLessThanOrEqual(VOLUME_TOLERANCE)
    expect(result.islands).toBe(1)
    expect(islandsOf(result.grid).count).toBe(1)

    // The ring of cells past the root circle, in the middle layer, falls into 24 separate teeth.
    const { grid } = result
    const [nx, ny, nz] = grid.dims
    const k = Math.floor(nz / 2)
    // A helical gear's transverse module is m / cos β: pitch radius 26.48 mm, root 23.98, tip 28.48.
    const pitchRadius = (24 * 2) / (2 * Math.cos((25 * Math.PI) / 180))
    const rootRadius = pitchRadius - 1.25 * 2
    const centre = new Float64Array(3)
    const inRing = new Uint8Array(nx * ny)
    for (let j = 0; j < ny; j += 1)
      for (let i = 0; i < nx; i += 1) {
        const cell = i + nx * (j + ny * k)
        if (grid.occupancy[cell] === 0) continue
        cellCentreMm(grid, cell, centre)
        if (Math.hypot(centre[0], centre[1]) > rootRadius + 1) inRing[i + nx * j] = 1
      }
    let teeth = 0
    const seen = new Uint8Array(nx * ny)
    for (let start = 0; start < nx * ny; start += 1) {
      if (inRing[start] === 0 || seen[start] === 1) continue
      teeth += 1
      const stack = [start]
      seen[start] = 1
      while (stack.length > 0) {
        const at = /** @type {number} */ (stack.pop())
        const i = at % nx
        const j = Math.floor(at / nx)
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const a = i + di
          const b = j + dj
          if (a < 0 || b < 0 || a >= nx || b >= ny) continue
          const next = a + nx * b
          if (inRing[next] === 1 && seen[next] === 0) {
            seen[next] = 1
            stack.push(next)
          }
        }
      }
    }
    expect(teeth).toBe(24)
  })
})

describe('voxelize — fitBox: cells that fit the body’s box, for a caller that keeps faces (TODO/FIND-core-153)', () => {
  /** @param {[number, number, number]} size */
  const box = (size) => asBody(primitives.cuboid({ size }))

  it('without the option the grids are the ones it always gave', () => {
    // Pinned from main at 58f5481c.
    for (const [size, cellSizeMm, dims] of /** @type {[[number, number, number], number, number[]][]} */ ([
      [[60, 20, 30], 2.28942848510666, [26, 9, 13]],
      [[61.3, 19.7, 29.1], 2.452, [25, 8, 12]],
      [[40, 10, 10], 10 / 9, [36, 9, 9]],
    ])) {
      const cut = ok(voxelize(box(size), { cellCount: 3000 }))
      expect(cut.cellSizeMm).toBeCloseTo(cellSizeMm, 12)
      expect(cut.grid.dims).toEqual(dims)
    }
  })

  it('takes a size that fits the box in whole cells within its 10 % search, though the asked size passes, and says so', () => {
    const cut = ok(voxelize(box([60, 20, 30]), { cellCount: 3000, fitBox: true }))
    expect(cut.cellSizeMm).toBeCloseTo(2.5, 12)
    expect(cut.grid.dims).toEqual([24, 8, 12])
    expect(cut.cellCount).toBe(2304)
    expect(cut.volumeError).toBeCloseTo(0, 12)
    expect(cut.notes.join(' ')).toMatch(/moved from 2\.289 to 2\.5 mm to fit/)
  })

  it('a box no size fits gets the grid it gets without the option', () => {
    const plain = ok(voxelize(box([61.3, 19.7, 29.1]), { cellCount: 3000 }))
    const fitted = ok(voxelize(box([61.3, 19.7, 29.1]), { cellCount: 3000, fitBox: true }))
    expect(fitted.cellSizeMm).toBe(plain.cellSizeMm)
    expect(fitted.grid.dims).toEqual(plain.grid.dims)
  })

  it('takes the larger of the sizes that fit, so the count does not grow when it need not', () => {
    // 100 mm cube, 10 mm cells asked: 100/11 and 100/10 both fit; 12 % up (100/9) is out of the search.
    expect(ok(voxelize(box([100, 100, 100]), { cellCount: 1000, fitBox: true })).cellSizeMm).toBeCloseTo(10, 12)
    // 10.4 mm asked: 100/10 is 4 % down, 100/9 is 7 % up; up wins.
    expect(ok(voxelize(box([100, 100, 100]), { cellSizeMm: 10.4, fitBox: true })).cellSizeMm).toBeCloseTo(100 / 9, 12)
  })
})

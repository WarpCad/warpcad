// SPDX-License-Identifier: AGPL-3.0-or-later
// `TODO/FIND-render-012`: the field an analysis hands the viewport. A voxel grid of per-cell values
// (world millimetres, Z-up, x fastest), its range and peak, the cell a surface point reads, how far
// to exaggerate the bend, and the handle a tool result carries instead of the arrays.
import { afterEach, describe, expect, it } from 'vitest'

import {
  RESULT_FIELD_KEEP,
  cellIndexAt,
  clearResultFields,
  createResultField,
  deflectionScale,
  fieldStats,
  registerResultField,
  releaseResultField,
  resultFieldOf,
} from './resultField.js'

/**
 * A 2 × 1 × 1 grid of 10 mm cells from the origin: cell 0 is x 0..10, cell 1 is x 10..20.
 *
 * @param {(number | null)[]} [values]
 * @param {object} [extra]
 */
const twoCells = (values = [1, 3], extra = {}) =>
  createResultField({ bodyId: 'c1', quantity: 'von Mises stress', unit: 'MPa', originMm: [0, 0, 0], cellMm: 10, dims: [2, 1, 1], values, ...extra })

describe('createResultField', () => {
  it('keeps the values in a Float32Array and reads null as no value', () => {
    const field = twoCells([2, null])
    expect(field.values).toBeInstanceOf(Float32Array)
    expect(field.values[0]).toBe(2)
    expect(Number.isNaN(field.values[1])).toBe(true)
    expect(field.displacementMm).toBeNull()
    expect(field.unit).toBe('MPa')
  })

  it('refuses a value count that does not match the grid, naming both numbers', () => {
    expect(() => twoCells([1, 2, 3])).toThrow(/3 values.*2 cells/)
  })

  it('refuses a displacement that is not three numbers per cell', () => {
    expect(() => twoCells([1, 2], { displacementMm: [0, 0, 1] })).toThrow(/displacement/)
  })

  it('refuses a cell size that is not a positive number, and a grid with a non-integer side', () => {
    expect(() => twoCells([1, 2], { cellMm: 0 })).toThrow(/cellMm/)
    expect(() => createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [1.5, 1, 1], values: [1] })).toThrow(/dims/)
  })

  it('accepts an empty grid: a field with no cells at all', () => {
    const field = createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [0, 0, 0], values: [] })
    expect(field.values.length).toBe(0)
  })
})

describe('fieldStats', () => {
  it('gives the range and the peak at its cell centre', () => {
    const stats = fieldStats(twoCells([1, 3]))
    expect(stats.count).toBe(2)
    expect(stats.min).toBe(1)
    expect(stats.max).toBe(3)
    expect(stats.peak?.value).toBe(3)
    expect(stats.peak?.index).toBe(1)
    const [x, y, z] = /** @type {[number, number, number]} */ (stats.peak?.pointMm)
    expect(x).toBeCloseTo(15, 9)
    expect(y).toBeCloseTo(5, 9)
    expect(z).toBeCloseTo(5, 9)
  })

  it('skips cells with no value', () => {
    const stats = fieldStats(twoCells([Number.NaN, 4]))
    expect(stats.count).toBe(1)
    expect(stats.min).toBe(4)
    expect(stats.max).toBe(4)
  })

  it('a constant field has its minimum equal to its maximum', () => {
    const stats = fieldStats(twoCells([5, 5]))
    expect(stats.min).toBe(5)
    expect(stats.max).toBe(5)
    expect(stats.peak?.value).toBe(5)
  })

  it('an empty field, or one with no value anywhere, has no range and no peak', () => {
    for (const field of [twoCells([null, null]), createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [0, 0, 0], values: [] })]) {
      const stats = fieldStats(field)
      expect(stats.count).toBe(0)
      expect(Number.isNaN(stats.min)).toBe(true)
      expect(Number.isNaN(stats.max)).toBe(true)
      expect(stats.peak).toBeNull()
    }
  })

  it('gives the largest displacement as a length', () => {
    const stats = fieldStats(twoCells([1, 2], { displacementMm: [0, 0, 0, 0.3, 0, -0.4] }))
    // Stored as float32: 0.3 and 0.4 are each off by about 1e-8.
    expect(stats.displacementPeakMm).toBeCloseTo(0.5, 6)
    expect(fieldStats(twoCells()).displacementPeakMm).toBe(0)
  })
})

describe('cellIndexAt', () => {
  it('reads the cell a point is in', () => {
    const field = twoCells()
    expect(cellIndexAt(field, 2, 5, 5)).toBe(0)
    expect(cellIndexAt(field, 12, 5, 5)).toBe(1)
  })

  it('reads a point on the boundary of the grid, as a body surface vertex is', () => {
    const field = twoCells()
    expect(cellIndexAt(field, 0, 0, 0)).toBe(0)
    expect(cellIndexAt(field, 20, 10, 10)).toBe(1)
  })

  it('reads the nearest cell with a value when the point lands in an empty one (a stair-step surface)', () => {
    const field = twoCells([7, null])
    expect(cellIndexAt(field, 15, 5, 5)).toBe(0)
  })

  it('clamps a point just outside the grid to the cell beside it', () => {
    expect(cellIndexAt(twoCells(), -0.5, 5, 5)).toBe(0)
  })

  it('gives -1 with no value within one cell, and for an empty grid', () => {
    const field = createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [4, 1, 1], values: [1, null, null, null] })
    expect(cellIndexAt(field, 3.5, 0.5, 0.5)).toBe(-1)
    expect(cellIndexAt(field, 1.5, 0.5, 0.5)).toBe(0)
    expect(cellIndexAt(twoCells([null, null]), 5, 5, 5)).toBe(-1)
    expect(cellIndexAt(createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [0, 0, 0], values: [] }), 0, 0, 0)).toBe(-1)
  })

  it('gives -1 for a point far outside the grid', () => {
    expect(cellIndexAt(twoCells(), 500, 5, 5)).toBe(-1)
  })
})

describe('deflectionScale', () => {
  it('scales the largest displacement up to a twentieth of the grid diagonal', () => {
    // Diagonal of a 20 × 10 × 10 grid is √600 ≈ 24.495 mm; a twentieth is ≈ 1.2247 mm.
    const field = twoCells([1, 2], { displacementMm: [0, 0, 0, 0, 0, 0.1] })
    expect(deflectionScale(field, fieldStats(field))).toBeCloseTo(Math.sqrt(600) / 20 / 0.1, 6)
  })

  it('never shrinks a displacement that is already large', () => {
    const field = twoCells([1, 2], { displacementMm: [0, 0, 0, 0, 0, 50] })
    expect(deflectionScale(field, fieldStats(field))).toBe(1)
  })

  it('is 0 with no displacement, or none that moves', () => {
    expect(deflectionScale(twoCells(), fieldStats(twoCells()))).toBe(0)
    const still = twoCells([1, 2], { displacementMm: [0, 0, 0, 0, 0, 0] })
    expect(deflectionScale(still, fieldStats(still))).toBe(0)
  })
})

describe('result field handles', () => {
  afterEach(() => clearResultFields())

  it('a tool result carries a handle; the arrays stay here', () => {
    const field = twoCells()
    const handle = registerResultField(field)
    expect(typeof handle).toBe('string')
    expect(resultFieldOf(handle)).toBe(field)
    expect(resultFieldOf('nope')).toBeNull()
    releaseResultField(handle)
    expect(resultFieldOf(handle)).toBeNull()
  })

  it(`keeps only the last ${RESULT_FIELD_KEEP}, so old results do not pile up in memory`, () => {
    const handles = []
    for (let index = 0; index < RESULT_FIELD_KEEP + 2; index += 1) handles.push(registerResultField(twoCells()))
    expect(resultFieldOf(handles[0])).toBeNull()
    expect(resultFieldOf(handles[1])).toBeNull()
    expect(resultFieldOf(handles[2])).not.toBeNull()
    expect(resultFieldOf(handles.at(-1) ?? '')).not.toBeNull()
  })
})

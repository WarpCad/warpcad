// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A result field (`TODO/FIND-render-012`): what an analysis hands the viewport to colour a body
 * by. A voxel grid over the body, one scalar per cell (a stress, a temperature), and optionally the
 * displacement of each cell for the exaggerated-deflection view. The solver that fills one is
 * `TODO/FIND-ai-080` (`analyse_stress`, on `core-140`'s voxel mesh and `core-141`'s static
 * solve); until it lands a fixture field drives the view.
 *
 * ## Spaces
 *
 * World millimetres, Z-up, like every document coordinate. Cell `(i, j, k)` spans
 * `originMm + [i, j, k] * cellMm` to one `cellMm` further, and is stored at
 * `i + nx * (j + ny * k)` (x fastest). A cell with no material, or no result, holds `NaN`; JSON
 * cannot hold `NaN`, so {@link createResultField} reads `null` as one.
 *
 * ## Handles, not arrays
 *
 * A tool result is sent to the model as JSON, so it must never carry the field's arrays. The tool
 * registers the field here and puts the returned handle in its result (`field: 'field-3'`); the
 * Assistant's result card hands the handle to the viewport. Only the last
 * {@link RESULT_FIELD_KEEP} fields are kept. Nothing here is document state: it is not saved,
 * merged or undone, and geometry derived from the timeline is always disposable (CLAUDE.md).
 *
 * Framework-free and allocation-free in the per-vertex paths ({@link cellIndexAt}).
 *
 * @module core/analysis/resultField
 */

/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} ResultField
 * @property {string} bodyId The body the field was computed on (its lineage-root id).
 * @property {string} quantity What the values are, for the legend ("von Mises stress").
 * @property {string} unit The values' unit ("MPa").
 * @property {Vec3} originMm The grid's minimum corner, world millimetres.
 * @property {number} cellMm The side of one cubic cell, millimetres.
 * @property {Vec3} dims Cells along x, y and z.
 * @property {Float32Array} values One per cell, x fastest; `NaN` where there is no value.
 * @property {Float32Array | null} displacementMm Three per cell (x, y, z millimetres), or `null`.
 */

/**
 * @typedef {object} ResultFieldInput What a solver or a JSON fixture gives: arrays may be plain.
 * @property {string} bodyId
 * @property {string} [quantity]
 * @property {string} unit
 * @property {readonly number[]} originMm
 * @property {number} cellMm
 * @property {readonly number[]} dims
 * @property {ArrayLike<number | null>} values
 * @property {ArrayLike<number | null> | null} [displacementMm]
 */

/**
 * @typedef {object} FieldPeak
 * @property {number} value The largest value.
 * @property {number} index Its cell.
 * @property {Vec3} pointMm Its cell's centre, world millimetres.
 *
 * @typedef {object} FieldStats
 * @property {number} count Cells with a value.
 * @property {number} min `NaN` with no value anywhere.
 * @property {number} max `NaN` with no value anywhere.
 * @property {FieldPeak | null} peak `null` with no value anywhere.
 * @property {number} displacementPeakMm The largest displacement's length; 0 without one.
 */

/** @param {unknown} value @returns {value is number} */
const finite = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * Copy into a `Float32Array`, reading `null` (and anything not a number) as `NaN`.
 *
 * @param {ArrayLike<number | null>} source
 * @returns {Float32Array}
 */
function toFloat32(source) {
  if (source instanceof Float32Array) return source
  const out = new Float32Array(source.length)
  for (let index = 0; index < source.length; index += 1) {
    const value = source[index]
    out[index] = typeof value === 'number' ? value : Number.NaN
  }
  return out
}

/**
 * Check a field and put its arrays in `Float32Array`s. A `Float32Array` given is kept, not copied.
 *
 * @param {ResultFieldInput} input
 * @returns {ResultField}
 * @throws {Error} naming what is wrong: a grid side that is not a whole number, a cell size that is
 *   not positive, a value count or displacement count that does not match the grid.
 */
export function createResultField(input) {
  const dims = input.dims
  if (!Array.isArray(dims) || dims.length !== 3 || !dims.every((side) => Number.isInteger(side) && side >= 0)) {
    throw new Error(`createResultField: dims must be three whole numbers, not ${JSON.stringify(dims)}`)
  }
  if (!finite(input.cellMm) || input.cellMm <= 0) throw new Error(`createResultField: cellMm must be a positive number, not ${input.cellMm}`)
  const origin = input.originMm
  if (!Array.isArray(origin) || origin.length !== 3 || !origin.every(finite)) {
    throw new Error(`createResultField: originMm must be three numbers, not ${JSON.stringify(origin)}`)
  }
  const cells = dims[0] * dims[1] * dims[2]
  if (input.values.length !== cells) throw new Error(`createResultField: ${input.values.length} values for ${cells} cells`)
  const displacement = input.displacementMm ?? null
  if (displacement !== null && displacement.length !== cells * 3) {
    throw new Error(`createResultField: displacementMm needs 3 numbers per cell (${cells * 3}), not ${displacement.length}`)
  }
  return {
    bodyId: String(input.bodyId),
    quantity: typeof input.quantity === 'string' ? input.quantity : '',
    unit: String(input.unit),
    originMm: [origin[0], origin[1], origin[2]],
    cellMm: input.cellMm,
    dims: [dims[0], dims[1], dims[2]],
    values: toFloat32(input.values),
    displacementMm: displacement === null ? null : toFloat32(displacement),
  }
}

/**
 * The range, the peak and the largest displacement. Cells with no value are skipped.
 *
 * @param {ResultField} field
 * @returns {FieldStats}
 */
export function fieldStats(field) {
  const { values, dims, originMm, cellMm } = field
  let count = 0
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  let peakIndex = -1
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index]
    if (!Number.isFinite(value)) continue
    count += 1
    if (value < min) min = value
    if (value > max) {
      max = value
      peakIndex = index
    }
  }
  let displacementPeakMm = 0
  const displacement = field.displacementMm
  if (displacement !== null) {
    for (let index = 0; index < displacement.length; index += 3) {
      const length = Math.hypot(displacement[index], displacement[index + 1], displacement[index + 2])
      if (Number.isFinite(length) && length > displacementPeakMm) displacementPeakMm = length
    }
  }
  if (count === 0) return { count, min: Number.NaN, max: Number.NaN, peak: null, displacementPeakMm }
  const i = peakIndex % dims[0]
  const j = Math.floor(peakIndex / dims[0]) % dims[1]
  const k = Math.floor(peakIndex / (dims[0] * dims[1]))
  /** @type {Vec3} */
  const pointMm = [originMm[0] + (i + 0.5) * cellMm, originMm[1] + (j + 0.5) * cellMm, originMm[2] + (k + 0.5) * cellMm]
  return { count, min, max, peak: { value: max, index: peakIndex, pointMm }, displacementPeakMm }
}

/**
 * The cell a world point reads its value from: the cell it is in, or, when that cell has no value
 * (a body's surface vertex on a stair-stepped voxel boundary), the nearest of its 26 neighbours that
 * has one. A point up to one cell outside the grid is clamped onto it; further out it reads
 * nothing. Allocation-free.
 *
 * @param {ResultField} field
 * @param {number} xMm
 * @param {number} yMm
 * @param {number} zMm
 * @returns {number} The cell index, or -1 when there is no value within one cell.
 */
export function cellIndexAt(field, xMm, yMm, zMm) {
  const { dims, originMm, cellMm, values } = field
  const nx = dims[0]
  const ny = dims[1]
  const nz = dims[2]
  if (nx === 0 || ny === 0 || nz === 0) return -1
  const fx = (xMm - originMm[0]) / cellMm
  const fy = (yMm - originMm[1]) / cellMm
  const fz = (zMm - originMm[2]) / cellMm
  if (!(fx >= -1 && fx <= nx + 1 && fy >= -1 && fy <= ny + 1 && fz >= -1 && fz <= nz + 1)) return -1
  // A point exactly on the far face belongs to the last cell, not one past it.
  const i = Math.min(nx - 1, Math.max(0, Math.floor(fx)))
  const j = Math.min(ny - 1, Math.max(0, Math.floor(fy)))
  const k = Math.min(nz - 1, Math.max(0, Math.floor(fz)))
  const own = i + nx * (j + ny * k)
  if (Number.isFinite(values[own])) return own
  let best = -1
  let bestDistance = Number.POSITIVE_INFINITY
  for (let dk = -1; dk <= 1; dk += 1) {
    const kk = k + dk
    if (kk < 0 || kk >= nz) continue
    for (let dj = -1; dj <= 1; dj += 1) {
      const jj = j + dj
      if (jj < 0 || jj >= ny) continue
      for (let di = -1; di <= 1; di += 1) {
        const ii = i + di
        if (ii < 0 || ii >= nx) continue
        const index = ii + nx * (jj + ny * kk)
        if (!Number.isFinite(values[index])) continue
        const ex = ii + 0.5 - fx
        const ey = jj + 0.5 - fy
        const ez = kk + 0.5 - fz
        const distance = ex * ex + ey * ey + ez * ez
        if (distance < bestDistance) {
          bestDistance = distance
          best = index
        }
      }
    }
  }
  return best
}

/** The exaggerated bend shows its largest displacement at this fraction of the grid's diagonal. */
export const DEFLECTION_VIEW_FRACTION = 1 / 20

/**
 * How much to multiply the displacement by for the **Deflection** view, so the bend can be seen: the
 * largest displacement is drawn at {@link DEFLECTION_VIEW_FRACTION} of the grid's diagonal. A bend
 * that is already that large is drawn true size (never shrunk).
 *
 * @param {ResultField} field
 * @param {FieldStats} stats
 * @returns {number} The factor; 0 when there is no displacement, or none that moves.
 */
export function deflectionScale(field, stats) {
  const peak = stats.displacementPeakMm
  if (field.displacementMm === null || !(peak > 0)) return 0
  const diagonalMm = field.cellMm * Math.hypot(field.dims[0], field.dims[1], field.dims[2])
  return Math.max(1, (DEFLECTION_VIEW_FRACTION * diagonalMm) / peak)
}

// --- handles -----------------------------------------------------------------------------------

/** How many fields are kept; registering one more forgets the oldest. */
export const RESULT_FIELD_KEEP = 4

/** Handle → field, oldest first (a `Map` keeps insertion order). Plain, never reactive. */
const fields = new Map()
let nextHandle = 1

/**
 * Keep a field for the viewport and return the handle a tool result carries in its place.
 *
 * @param {ResultField} field
 * @returns {string}
 */
export function registerResultField(field) {
  const handle = `field-${nextHandle}`
  nextHandle += 1
  fields.set(handle, field)
  while (fields.size > RESULT_FIELD_KEEP) {
    const oldest = fields.keys().next().value
    if (oldest === undefined) break
    fields.delete(oldest)
  }
  return handle
}

/**
 * @param {string} handle
 * @returns {ResultField | null} `null` for a handle never given or already forgotten.
 */
export function resultFieldOf(handle) {
  return fields.get(handle) ?? null
}

/**
 * Forget one field.
 *
 * @param {string} handle
 * @returns {void}
 */
export function releaseResultField(handle) {
  fields.delete(handle)
}

/**
 * Forget every field (tests, and a project being closed).
 *
 * @returns {void}
 */
export function clearResultFields() {
  fields.clear()
}

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `text.label` builder (TODO/render-002) — `jscad-utils`' `label()` ported to
 * `@jscad/modeling`.
 *
 * ## Why this does not go through `profile.extrudeLinear`
 *
 * The TODO proposed reusing that op, on the assumption `vector_text()` returns a
 * `geom2`. It does not: it returns **open stroke polylines** (a single-line "Hershey"
 * font), which have no interior to extrude. V1's `label()` thickened each polyline with
 * `rectangular_extrude({ w, h })` and unioned the pieces. Here each is thickened flat (JSCAD's
 * `expand`), the area they cover together is found (`region.js`), and that is extruded once
 * (`TODO/core-213`).
 *
 * Framework-free: no Vue, no DOM. Talks to `@jscad/modeling` directly, like the other
 * native builders in `registry.js`.
 *
 * @module core/kernel/text
 */

import modeling from '@jscad/modeling'

import { triangulateFace } from './flatFaces.js'
import { coveredOutlines } from './region.js'

// See group.js: default import, not named, so this runs under raw Node ESM too.
const { expansions, extrusions, geometries, maths, measurements, text, transforms } = modeling
const { EPS } = maths.constants

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

const OP = 'text.label'

/**
 * `TODO/core-132`: the longest label, in characters. 256 build in 0.2 s or less, letters
 * wide enough to run together included (`TODO/core-213`); a saved label is a few.
 */
export const MAX_LABEL_CHARS = 256

/**
 * Upstream's `vectorText({ height })` is a nominal font size, not a cap height: measured,
 * an "H" at `height: 10` spans y 0..15. Dividing by this makes `size` mean what the
 * Inspector label says, the height of a capital letter.
 */
const CAP_HEIGHT_RATIO = 1.5

/** Two points of a stroke nearer than this are one point: they give no direction to thicken along. */
const SAME_POINT_MM = 1e-9

/**
 * @param {unknown} value
 * @param {string} key
 * @returns {number}
 */
function requirePositive(value, key) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${OP}: ${key} must be a positive number, got ${String(value)}`)
  }
  return value
}

/**
 * Build the label solid, bounding-box-centred on `center` (default the origin) the way
 * every `primitive.*` is, so the Library's drop arithmetic needs no special case.
 *
 * @param {Record<string, any>} params Validated here, since a record's params are plain
 *   JSON of unknown shape.
 *   - `text` — ASCII string; characters outside 32-126 render as `?` (upstream's behaviour).
 *   - `size` — character (cap) height, mm.
 *   - `strokeWidth` — how far each stroke reaches to either side of its line, mm, so a stroke is
 *     twice this across.
 *   - `height` — extrusion depth, mm; V1's `height`.
 *   - `center` — `[x, y, z]`, mm; optional.
 * @returns {Geom3}
 */
export function label(params) {
  if (typeof params.text !== 'string' || params.text.trim() === '') {
    throw new Error(`${OP}: text must contain at least one drawable character`)
  }
  if (params.text.length > MAX_LABEL_CHARS) {
    throw new Error(`${OP}: text is ${params.text.length} characters, over the ${MAX_LABEL_CHARS} limit — shorten it or split it into several labels`)
  }
  const size = requirePositive(params.size, 'size')
  const strokeWidth = requirePositive(params.strokeWidth, 'strokeWidth')
  const height = requirePositive(params.height, 'height')

  const strokes = text.vectorText({ height: size / CAP_HEIGHT_RATIO }, params.text)
  const solid = solidOfStrokes(/** @type {any} */ (strokes), strokeWidth, height)
  if (solid === null) {
    throw new Error(`${OP}: text must contain at least one drawable character`)
  }

  const [min, max] = measurements.measureBoundingBox(solid)
  const center = params.center ?? [0, 0, 0]
  return transforms.translate(
    [
      center[0] - (min[0] + max[0]) / 2,
      center[1] - (min[1] + max[1]) / 2,
      center[2] - (min[2] + max[2]) / 2,
    ],
    solid
  )
}

/**
 * Thicken pen strokes and extrude the area they cover together, as one closed solid from z = 0 up
 * (`TODO/core-213`). The area is found flat and extruded once: a solid per stroke, unioned, came out
 * open wherever a stroke crossed itself ("8", "@") and at some bends where two met ("a" at 12 mm).
 *
 * @param {[number, number][][]} strokes The points each stroke runs through, mm. One that ends where
 *   it starts is a closed ring; one with no length draws nothing.
 * @param {number} strokeWidth How far the stroke reaches to **each side** of its points, mm.
 * @param {number} height mm.
 * @returns {Geom3 | null} `null` when no stroke has any length.
 */
export function solidOfStrokes(strokes, strokeWidth, height) {
  const shapes = strokes
    .map((points) => points.filter((point, at) => at === 0 || Math.hypot(point[0] - points[at - 1][0], point[1] - points[at - 1][1]) > SAME_POINT_MM))
    // A one-point stroke has no direction to thicken along.
    .filter((points) => points.length > 1)
    .map((points) => {
      const path = geometries.path2.fromPoints({ closed: false }, points)
      return geometries.geom2.toSides(expansions.expand({ delta: strokeWidth, corners: 'edge' }, path))
    })
  if (shapes.length === 0) return null

  const low = [Infinity, Infinity]
  const high = [-Infinity, -Infinity]
  for (const shape of shapes) {
    for (const [point] of shape) {
      for (const axis of [0, 1]) {
        low[axis] = Math.min(low[axis], point[axis])
        high[axis] = Math.max(high[axis], point[axis])
      }
    }
  }
  // `measureEpsilon` of the solid, which the export snaps to.
  const grid = (EPS * (high[0] - low[0] + high[1] - low[1] + height)) / 3
  const outlines = coveredOutlines(/** @type {any} */ (shapes), grid)
  return prism(outlines, height)
}

/**
 * Extrude outlines from z = 0 up. The caps are cut by the kernel's own triangulator: the one in
 * JSCAD's `extrudeLinear` passes over a corner in line with its neighbours, which opens the cap there.
 *
 * @param {import('./region.js').Point[][]} outlines As `coveredOutlines` returns them.
 * @param {number} height mm.
 * @returns {Geom3}
 */
function prism(outlines, height) {
  /** @type {[number, number, number][]} */
  const corners = []
  const loops = outlines.map((outline) => outline.map(([x, y]) => corners.push([x, y, 0]) - 1))
  const cap = triangulateFace(loops, corners, [0, 0, 1])
  if (cap === null) {
    const sides = outlines.flatMap((outline) => outline.map((point, at) => [point, outline[(at + 1) % outline.length]]))
    return extrusions.extrudeLinear({ height }, geometries.geom2.create(/** @type {any} */ (sides)))
  }
  /** @param {number} corner @param {number} z @returns {[number, number, number]} */
  const at = (corner, z) => [corners[corner][0], corners[corner][1], z]
  const faces = loops.flatMap((loop) =>
    loop.map((from, index) => {
      const to = loop[(index + 1) % loop.length]
      return [at(from, 0), at(to, 0), at(to, height), at(from, height)]
    })
  )
  for (const [a, b, c] of cap) faces.push([at(a, height), at(b, height), at(c, height)], [at(c, 0), at(b, 0), at(a, 0)])
  return geometries.geom3.create(faces.map((vertices) => geometries.poly3.create(vertices)))
}

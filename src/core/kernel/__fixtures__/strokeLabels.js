// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Test-only: what a text label should weigh, worked out without the code that builds it, and what is
 * wrong with the STL it is written to (`TODO/core-213`).
 *
 * @module core/kernel/__fixtures__/strokeLabels
 */

import modeling from '@jscad/modeling'

import { exportBodies } from '../../export.js'

/** @typedef {[number, number]} Point */
/** @typedef {{ low: Point, high: Point, turns: number }} Line `turns`: 1 when walked from low x to high, else -1. */

/** The printable characters but for the space. */
export const PRINTABLE = Array.from({ length: 94 }, (_, index) => String.fromCharCode(33 + index))

/**
 * One four-cornered piece per stretch of a stroke, reaching `reach` to each side, mitred at its corners.
 *
 * @param {Point[]} stroke
 * @param {number} reach mm.
 * @returns {Point[][]} All walked the same way, but for pieces a tight bend turns inside out.
 */
function piecesOf(stroke, reach) {
  const closed = stroke.length > 2 && Math.hypot(stroke[0][0] - stroke[stroke.length - 1][0], stroke[0][1] - stroke[stroke.length - 1][1]) < 1e-9
  const points = closed ? stroke.slice(0, -1) : stroke
  const count = points.length
  const last = closed ? count : count - 1
  /** The two ends of stretch `at`, moved `side * reach` to its left. @param {number} at @param {number} side */
  const moved = (at, side) => {
    const [from, to] = [points[at % count], points[(at + 1) % count]]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const x = (-(to[1] - from[1]) / length) * reach * side
    const y = ((to[0] - from[0]) / length) * reach * side
    return [[from[0] + x, from[1] + y], [to[0] + x, to[1] + y]]
  }
  /** @param {number} at @param {number} side @returns {Point} */
  const corner = (at, side) => {
    if (!closed && at === 0) return /** @type {Point} */ (moved(0, side)[0])
    if (!closed && at === last) return /** @type {Point} */ (moved(last - 1, side)[1])
    const [a, b] = moved((at - 1 + count) % count, side)
    const [c, d] = moved(at, side)
    const cross = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
    if (Math.abs(cross) < 1e-12) return /** @type {Point} */ (c)
    const part = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / cross
    return [a[0] + part * (b[0] - a[0]), a[1] + part * (b[1] - a[1])]
  }
  return Array.from({ length: last }, (_, at) => [corner(at, -1), corner(at + 1, -1), corner(at + 1, 1), corner(at, 1)])
}

/**
 * The area any of the strokes covers, exact but for rounding: upright strips between every corner and
 * crossing, in which each side is a straight line, so the length covered at mid-strip is its mean.
 *
 * @param {Point[][]} strokes
 * @param {number} reach How far a stroke reaches to each side of its points, mm.
 * @returns {number} mm².
 */
export function areaOfStrokes(strokes, reach) {
  const shapes = strokes.map((stroke) =>
    piecesOf(stroke, reach).flatMap((piece) =>
      piece.map((from, at) => {
        const to = piece[(at + 1) % 4]
        return /** @type {Line} */ (from[0] < to[0] ? { low: from, high: to, turns: 1 } : { low: to, high: from, turns: -1 })
      })
    )
  )
  const lines = shapes.flat()
  const stops = lines.flatMap(({ low, high }) => [low[0], high[0]])
  lines.forEach(({ low: a, high: b }, index) => {
    for (const { low: c, high: d } of lines.slice(0, index)) {
      const cross = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
      if (cross === 0) continue
      const here = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / cross
      const there = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / cross
      if (here > 0 && here < 1 && there > 0 && there < 1) stops.push(a[0] + here * (b[0] - a[0]))
    }
  })
  stops.sort((p, q) => p - q)
  let area = 0
  for (let at = 1; at < stops.length; at += 1) {
    const width = stops[at] - stops[at - 1]
    if (width < 1e-9) continue
    const x = stops[at - 1] + width / 2
    /** @type {Point[]} */
    const covered = []
    for (const shape of shapes) {
      const crossed = shape
        .filter(({ low, high }) => low[0] < x && high[0] > x)
        .map(({ low, high, turns }) => ({ y: low[1] + ((x - low[0]) / (high[0] - low[0])) * (high[1] - low[1]), turns }))
        .sort((p, q) => p.y - q.y)
      let inside = 0
      crossed.forEach(({ y, turns }, index) => {
        inside += turns
        if (inside !== 0 && index + 1 < crossed.length) covered.push([y, crossed[index + 1].y])
      })
    }
    covered.sort((p, q) => p[0] - q[0])
    let reached = -Infinity
    for (const [from, to] of covered) {
      if (to <= reached) continue
      area += (to - Math.max(from, reached)) * width
      reached = to
    }
  }
  return area
}

/**
 * The volume a label should have, mm³.
 *
 * @param {{ text: string, size: number, strokeWidth: number, height: number }} params
 */
export function volumeOfLabel({ text, size, strokeWidth, height }) {
  const strokes = /** @type {Point[][]} */ (/** @type {unknown} */ (modeling.text.vectorText({ height: size / 1.5 }, text)))
  return areaOfStrokes(strokes, strokeWidth) * height
}

/**
 * The binary STL a solid is exported as.
 *
 * @param {import('@jscad/modeling').geometries.geom3.Geom3} solid
 * @returns {{ badSides: number, volume: number, triangles: number }} `badSides`: not walked exactly
 *   once each way.
 */
export function writtenStl(solid) {
  const { bytes } = exportBodies([{ id: 'part', name: 'Part', geometry: solid }], 'stl')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const triangles = view.getUint32(80, true)
  /** @type {Map<string, number[]>} */
  const sides = new Map()
  let volume = 0
  for (let index = 0; index < triangles; index += 1) {
    const [a, b, c] = [0, 1, 2].map((corner) => [0, 1, 2].map((axis) => view.getFloat32(84 + 50 * index + 12 + 12 * corner + 4 * axis, true) + 0))
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    const names = [a, b, c].map(String)
    names.forEach((from, at) => {
      const to = names[(at + 1) % 3]
      const side = from < to ? `${from}|${to}` : `${to}|${from}`
      sides.set(side, [...(sides.get(side) ?? []), from < to ? 1 : -1])
    })
  }
  const badSides = [...sides.values()].filter((walks) => walks.length !== 2 || walks[0] + walks[1] !== 0).length
  return { badSides, volume, triangles }
}

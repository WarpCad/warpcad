// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The area a set of flat outlines covers, as clean outlines (`TODO/core-213`): no side crosses or
 * lies on another, and no corner is used twice, so extruding the result gives a closed solid.
 *
 * JSCAD has no step that does this. `extrudeLinear` caps an outline that crosses itself as if it did
 * not, and its 2D union, which works through a 3D one, leaves gaps on the same shapes.
 *
 * Every corner is put on a whole-number grid at the STL writer's own snap, so which side of a line
 * a corner is on is decided exactly (the numbers stay under 2^53), and no two corners of the result
 * fuse in the file. The corners given are written back at the coordinates they came with.
 *
 * Framework-free. Everything is in mm.
 *
 * @module core/kernel/region
 */

/** @typedef {[number, number]} Point */
/** @typedef {[Point, Point]} Side Walked from the first to the second. */
/** @typedef {{ a: number, b: number, net: number }} Edge `net`: walks from `a` to `b`, less walks back. */

/** Corners closer than this are one corner, in grid steps: over √2, so two that stay apart never share a cell. */
const WELD_STEPS = 1.5
/** A corner this near a side is on it, in grid steps. */
const ON_SIDE_STEPS = 0.75
/**
 * How far a corner two parts of the outline share is cut back along its sides, mm: more than the
 * export's cleanup, which would close a narrower gap again (`flatFaces.js`, `SLIVER_RADIUS`, 0.035).
 */
const PINCH_MM = 0.1
/**
 * An outline smaller than this is a speck, mm² (0.035 mm square), and is left out if it is also under
 * a thousandth of the largest one. Where a stroke turns tighter than it is wide its edge folds back
 * and can poke through by a few micrometres; the export's cleanup tears a solid at such a corner.
 */
const SPECK_MM2 = 0.0012
/** Snapping a crossing moves both sides a little, which can make another; two or three rounds are usual. */
const MAX_ROUNDS = 50

/**
 * The area inside any of the shapes, as closed outlines walked with the area on their left (outer
 * outlines counter-clockwise, holes clockwise).
 *
 * A shape is one set of closed outlines, and a point is inside it when they wind round it, either
 * way. So where a shape crosses over itself it is solid, and one shape never cancels another.
 *
 * @param {Side[][]} shapes Each shape's sides; they need not be in order.
 * @param {number} grid The snap, mm: `measureEpsilon` of the solid to be made.
 * @returns {Point[][]} No outlines when nothing is covered.
 */
export function coveredOutlines(shapes, grid) {
  if (!(grid > 0)) throw new Error(`coveredOutlines: grid must be a positive number, got ${String(grid)}`)
  const corners = new Corners(grid)
  /** @type {Edge[]} */
  const together = []
  for (const shape of shapes) {
    together.push(...borderOf(shape.map(([from, to]) => ({ a: corners.idOf(from), b: corners.idOf(to), net: 1 })), corners))
  }
  return loopsOf(shapes.length > 1 ? borderOf(together, corners) : together, corners)
}

/** Corners by number: where each is on the grid, and the coordinates it is written at. */
class Corners {
  /** @param {number} grid */
  constructor(grid) {
    this.grid = grid
    /** @type {number[]} */
    this.x = []
    /** @type {number[]} */
    this.y = []
    /** @type {Point[]} */
    this.points = []
    /** @type {Map<number, number>} */
    this.byCell = new Map()
  }

  /**
   * The corner at a point: an earlier one within {@link WELD_STEPS}, or a new one.
   *
   * @param {Point} point
   * @returns {number}
   */
  idOf(point) {
    const x = Math.round(point[0] / this.grid)
    const y = Math.round(point[1] / this.grid)
    let found = -1
    let nearest = WELD_STEPS * this.grid
    for (let column = x - 2; column <= x + 2; column += 1) {
      for (let row = y - 2; row <= y + 2; row += 1) {
        const id = this.byCell.get(cellKey(column, row))
        if (id === undefined) continue
        const away = Math.hypot(this.points[id][0] - point[0], this.points[id][1] - point[1])
        if (away >= nearest) continue
        nearest = away
        found = id
      }
    }
    if (found !== -1) return found
    this.x.push(x)
    this.y.push(y)
    this.points.push([point[0], point[1]])
    this.byCell.set(cellKey(x, y), this.points.length - 1)
    return this.points.length - 1
  }

  /**
   * Twice the area of the triangle `a`, `b`, `c`, exactly: positive when `c` is left of `a` to `b`.
   *
   * @param {number} a @param {number} b @param {number} c
   */
  turn(a, b, c) {
    return (this.x[b] - this.x[a]) * (this.y[c] - this.y[a]) - (this.y[b] - this.y[a]) * (this.x[c] - this.x[a])
  }

  /**
   * Whether a corner that is not an end of the side `a` to `b` lies on it.
   *
   * @param {number} a @param {number} b @param {number} corner
   */
  onSide(a, b, corner) {
    const dx = this.x[b] - this.x[a]
    const dy = this.y[b] - this.y[a]
    const length = dx * dx + dy * dy
    const along = (this.x[corner] - this.x[a]) * dx + (this.y[corner] - this.y[a]) * dy
    if (along <= 0 || along >= length) return false
    const across = this.turn(a, b, corner)
    return across * across <= ON_SIDE_STEPS * ON_SIDE_STEPS * length
  }
}

/** One number for a grid cell. @param {number} x @param {number} y */
function cellKey(x, y) {
  return x * 2 ** 26 + y
}

/**
 * The sides with the area on one hand only, walked with it on their left.
 *
 * @param {Edge[]} sides
 * @param {Corners} corners
 * @returns {Edge[]}
 */
function borderOf(sides, corners) {
  const { x, y } = corners
  const edges = splitWhereTheyMeet(sides, corners)
  let widest = 0
  for (const { a, b } of edges) widest = Math.max(widest, x[b] - x[a])
  /** @type {Edge[]} */
  const border = []
  for (const edge of edges) {
    const { a, b, net } = edge
    const upright = x[a] === x[b]
    // Look straight up from the middle, everything doubled so that it is a whole number. An upright
    // side has no above: look up either side of it, where a side ending at its x is on the left only.
    const middleX = x[a] + x[b]
    const middleY = y[a] + y[b]
    let left = 0
    let right = 0
    for (let at = firstFrom(edges, x, middleX / 2 - widest); at < edges.length; at += 1) {
      const other = edges[at]
      const from = 2 * x[other.a]
      const to = 2 * x[other.b]
      if (from > middleX) break
      if (to < middleX || from === to || other === edge) continue
      const above = (to - from) * (middleY - 2 * y[other.a]) - (2 * y[other.b] - 2 * y[other.a]) * (middleX - from) < 0
      if (!above) continue
      if (from < middleX) left -= other.net
      if (to > middleX) right -= other.net
    }
    // The left of a side running to the right is above it, and there `right` has counted both hands.
    const inLeft = upright ? left : right
    const inRight = upright ? right : right - net
    if ((inLeft !== 0) === (inRight !== 0)) continue
    border.push(inLeft !== 0 ? { a, b, net: 1 } : { a: b, b: a, net: 1 })
  }
  return border
}

/**
 * The first edge that starts at `from` or later.
 *
 * @param {Edge[]} edges In order of the x they start at.
 * @param {number[]} x
 * @param {number} from
 */
function firstFrom(edges, x, from) {
  let low = 0
  let high = edges.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (x[edges[middle].a] < from) low = middle + 1
    else high = middle
  }
  return low
}

/**
 * The same sides cut at every corner on them and at every crossing, those between the same two
 * corners made one, and those walked as often back as forth left out.
 *
 * @param {Edge[]} sides
 * @param {Corners} corners
 * @returns {Edge[]} Each from its lower x (then lower y) to its higher, in order of the x they start at.
 */
function splitWhereTheyMeet(sides, corners) {
  const { x, y } = corners
  let edges = joinSame(sides, corners)
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    /** @type {number[][]} Per edge, the corners to cut it at. */
    const cuts = edges.map(() => [])
    for (let first = 0; first < edges.length; first += 1) {
      const { a, b } = edges[first]
      const lowY = Math.min(y[a], y[b]) - 1
      const highY = Math.max(y[a], y[b]) + 1
      for (let second = first + 1; second < edges.length; second += 1) {
        const { a: c, b: d } = edges[second]
        if (x[c] > x[b] + 1) break
        if (Math.max(y[c], y[d]) < lowY || Math.min(y[c], y[d]) > highY) continue
        let touching = false
        for (const corner of [c, d]) {
          if (corner === a || corner === b || !corners.onSide(a, b, corner)) continue
          cuts[first].push(corner)
          touching = true
        }
        for (const corner of [a, b]) {
          if (corner === c || corner === d || !corners.onSide(c, d, corner)) continue
          cuts[second].push(corner)
          touching = true
        }
        if (touching || a === c || a === d || b === c || b === d) continue
        if (corners.turn(a, b, c) > 0 === corners.turn(a, b, d) > 0 || corners.turn(c, d, a) > 0 === corners.turn(c, d, b) > 0) continue
        const crossing = corners.idOf(crossingOf(corners.points[a], corners.points[b], corners.points[c], corners.points[d]))
        if (crossing !== a && crossing !== b) cuts[first].push(crossing)
        if (crossing !== c && crossing !== d) cuts[second].push(crossing)
      }
    }
    if (cuts.every((found) => found.length === 0)) break
    /** @type {Edge[]} */
    const pieces = []
    edges.forEach(({ a, b, net }, at) => {
      const along = (/** @type {number} */ corner) => (x[corner] - x[a]) * (x[b] - x[a]) + (y[corner] - y[a]) * (y[b] - y[a])
      const stops = [a, ...cuts[at].sort((p, q) => along(p) - along(q)), b]
      for (let stop = 1; stop < stops.length; stop += 1) pieces.push({ a: stops[stop - 1], b: stops[stop], net })
    })
    edges = joinSame(pieces, corners)
  }
  return edges
}

/**
 * Where two sides cross, on the coordinates they came with: the grid says that they do, and is too
 * coarse to say where. A corner a snap off a wall's line stops a later Fillet finding its section.
 *
 * @param {Point} a @param {Point} b One side.
 * @param {Point} c @param {Point} d The other.
 * @returns {Point} On `c` to `d`.
 */
function crossingOf(a, b, c, d) {
  const off = (/** @type {Point} */ point) => (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])
  const [fromC, fromD] = [off(c), off(d)]
  // Sides that only cross once snapped are within a snap of each other all along: halfway will do.
  const part = fromC > 0 === fromD > 0 ? 0.5 : fromC / (fromC - fromD)
  return [c[0] + part * (d[0] - c[0]), c[1] + part * (d[1] - c[1])]
}

/**
 * @param {Edge[]} sides
 * @param {Corners} corners
 * @returns {Edge[]} As {@link splitWhereTheyMeet} returns them.
 */
function joinSame(sides, { x, y }) {
  /** @type {Map<number, Edge>} */
  const byEnds = new Map()
  const count = x.length
  for (const { a, b, net } of sides) {
    if (a === b) continue
    const forth = x[a] < x[b] || (x[a] === x[b] && y[a] < y[b])
    const [from, to] = forth ? [a, b] : [b, a]
    const found = byEnds.get(from * count + to)
    if (found === undefined) byEnds.set(from * count + to, { a: from, b: to, net: forth ? net : -net })
    else found.net += forth ? net : -net
  }
  return [...byEnds.values()].filter(({ net }) => net !== 0).sort((p, q) => x[p.a] - x[q.a])
}

/**
 * Join the border's sides into closed outlines. Where several meet at a corner, each outline keeps to
 * its own part of the area, and all but one are cut back by {@link PINCH_MM}, so that the parts do not
 * share an edge once extruded.
 *
 * @param {Edge[]} border
 * @param {Corners} corners
 * @returns {Point[][]}
 */
function loopsOf(border, corners) {
  const { x, y, points } = corners
  /** @type {Map<number, number[]>} Corner → the corners the border goes on to. */
  const onward = new Map()
  for (const { a, b } of border) onward.set(a, [...(onward.get(a) ?? []), b])
  /** The turn at `corner` from the way back to `from`, clockwise round to `to`, in radians. */
  const sweep = (/** @type {number} */ from, /** @type {number} */ corner, /** @type {number} */ to) => {
    const back = Math.atan2(y[from] - y[corner], x[from] - x[corner])
    const on = Math.atan2(y[to] - y[corner], x[to] - x[corner])
    return (back - on + 4 * Math.PI) % (2 * Math.PI)
  }
  /** @type {number[][]} */
  const loops = []
  for (const { a, b } of border) {
    if (!onward.get(a)?.includes(b)) continue
    const loop = [a]
    let from = a
    let at = b
    take(onward, a, b)
    for (;;) {
      const ways = onward.get(at) ?? []
      const open = at === a ? [b, ...ways] : ways
      // The area is on the left, so the next side is the first one met going clockwise from the last.
      let next = open[0]
      for (const way of open) if (sweep(from, at, way) < sweep(from, at, next)) next = way
      if (next === undefined || (at === a && next === b)) break
      loop.push(at)
      take(onward, at, next)
      from = at
      at = next
    }
    loops.push(loop)
  }
  const areas = loops.map((loop) => areaOf(loop, corners))
  const speck = Math.min(SPECK_MM2 / corners.grid ** 2, areas.reduce((largest, area) => Math.max(largest, area), 0) / 1000)
  const kept = loops.filter((_, at) => areas[at] > speck)

  /** @type {Map<number, number>} Corner → the widest angle any outline has there. */
  const widest = new Map()
  /** @type {Map<number, number>} */
  const uses = new Map()
  const angleAt = (/** @type {number[]} */ loop, /** @type {number} */ at) =>
    sweep(loop[(at - 1 + loop.length) % loop.length], loop[at], loop[(at + 1) % loop.length])
  for (const loop of kept) {
    loop.forEach((corner, at) => {
      uses.set(corner, (uses.get(corner) ?? 0) + 1)
      widest.set(corner, Math.max(widest.get(corner) ?? 0, angleAt(loop, at)))
    })
  }
  return kept.map((loop) =>
    withoutStraightCorners(loop, corners, uses).flatMap((corner, at, slim) => {
      const angle = angleAt(slim, at)
      if (uses.get(corner) === 1) return [points[corner]]
      if (angle >= (widest.get(corner) ?? 0) - 1e-9) {
        widest.set(corner, Infinity) // One outline keeps the corner.
        return [points[corner]]
      }
      const ends = [slim[(at - 1 + slim.length) % slim.length], slim[(at + 1) % slim.length]]
      return ends.map((end) => stepTowards(points[corner], points[end], PINCH_MM))
    })
  )
}

/** Take the side `from` to `to` out of the map. @param {Map<number, number[]>} onward @param {number} from @param {number} to */
function take(onward, from, to) {
  const ways = onward.get(from) ?? []
  ways.splice(ways.indexOf(to), 1)
}

/**
 * A point `distance` from `from` on the way to `to`, or a third of the way if that is nearer.
 *
 * @param {Point} from @param {Point} to @param {number} distance
 * @returns {Point}
 */
function stepTowards(from, to, distance) {
  const part = Math.min(1 / 3, distance / Math.hypot(to[0] - from[0], to[1] - from[1]))
  return [from[0] + part * (to[0] - from[0]), from[1] + part * (to[1] - from[1])]
}

/**
 * The outline without the corners it runs straight through, but for those another part of the
 * outline touches.
 *
 * @param {number[]} loop
 * @param {Corners} corners
 * @param {Map<number, number>} uses Corner → how many times the outlines pass it.
 * @returns {number[]}
 */
function withoutStraightCorners(loop, corners, uses) {
  const kept = [...loop]
  for (let at = 0; at < kept.length && kept.length > 2; ) {
    const before = kept[(at - 1 + kept.length) % kept.length]
    if (uses.get(kept[at]) === 1 && corners.onSide(before, kept[(at + 1) % kept.length], kept[at])) kept.splice(at, 1)
    else at += 1
  }
  return kept
}

/**
 * The area inside an outline, in grid cells; 0 for one no thicker than the snap on average, which
 * closes up in the file.
 *
 * @param {number[]} loop
 * @param {Corners} corners
 */
function areaOf(loop, corners) {
  const { x, y } = corners
  let doubled = 0
  let around = 0
  loop.forEach((corner, at) => {
    const next = loop[(at + 1) % loop.length]
    doubled += corners.turn(loop[0], corner, next)
    around += Math.hypot(x[next] - x[corner], y[next] - y[corner])
  })
  return Math.abs(doubled) > around ? Math.abs(doubled) / 2 : 0
}

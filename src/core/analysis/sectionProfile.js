// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How a body's section changes along a member (`TODO/core-215`): what `sectionOf` gives for one cut, without the loops,
 * for thousands of parallel cuts in one pass over the triangles.
 *
 * A closed body's section only changes character at its corners. So the cuts are read between each two neighbouring
 * corner positions along the cut normal: in the middle of the gap and just inside each end of it, since a groove's wall
 * is a sudden change and a cross hole is widest at a corner. A section's area and second moments are sums over its
 * boundary (Green's theorem), and each triangle gives its own share to the cuts that cross it, so nothing is chained
 * into loops and the cost is the number of crossings. It is a search, not an answer: a place it finds is cut again
 * with `sectionOf`.
 *
 * **What it can miss.** Corners nearer together than {@link MIN_GAP_MM}, or a {@link MAX_GAPS}th of the length if that
 * is more, count as one, so a place narrower than that may be passed over.
 *
 * Millimetres. Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/sectionProfile
 */

/** @typedef {import('../kernel/meshQuery.js').TriangleSoup} TriangleSoup */
/** @typedef {import('./sectionProperties.js').SectionFrame} SectionFrame */

/** Narrower than any printed groove, mm. */
export const MIN_GAP_MM = 0.05
/** The most gaps read along a member. */
export const MAX_GAPS = 2000
/** How far inside a gap its ends are read, mm: clear of the weld radius `sectionOf` reads a corner within. */
const INSIDE_MM = 0.01

/**
 * One cut, about its own centroid in the frame's axes.
 *
 * @typedef {object} ProfileCut
 * @property {number} hMm Along the frame's normal from its origin.
 * @property {number} areaMm2
 * @property {number} secondMomentMm4 About the frame's u axis: ∫(v − v̄)² dA.
 * @property {number} weakestMm4 The smaller principal second moment.
 * @property {number} depthMm Its extent along v.
 * @property {number} extremeFibreMm The farther of the two extreme fibres along v.
 */

/**
 * The cuts across a body between two places along a frame's normal, in order.
 *
 * @param {TriangleSoup[]} soups The body's closed shells, facing outward.
 * @param {SectionFrame} frame
 * @param {number} fromMm Along the normal from the frame's origin.
 * @param {number} toMm
 * @returns {ProfileCut[]} Cuts that miss the body are left out.
 */
export function sectionProfileOf(soups, frame, fromMm, toMm) {
  const { originMm: o, normal: n, uAxis: a, vAxis: b } = frame
  const corners = soups.reduce((sum, soup) => sum + soup.count * 3, 0)
  const h = new Float64Array(corners)
  let next = 0
  for (const { count, positions: p } of soups) {
    for (let i = 0; i < count * 9; i += 3) {
      h[next] = (p[i] - o[0]) * n[0] + (p[i + 1] - o[1]) * n[1] + (p[i + 2] - o[2]) * n[2]
      next += 1
    }
  }
  const at = placesOf(h, fromMm, toMm)
  const total = at.length
  // Per cut: area, ∫u, ∫v, ∫u², ∫v², ∫uv; and the lowest and highest v.
  const sums = new Float64Array(total * 6)
  const extent = new Float64Array(total * 2)
  for (let i = 0; i < total; i += 1) extent.set([Infinity, -Infinity], i * 2)

  const u = [0, 0, 0]
  const v = [0, 0, 0]
  let base = 0
  for (const { count, positions: p } of soups) {
    for (let t = 0; t < count; t += 1, base += 3) {
      const low = Math.min(h[base], h[base + 1], h[base + 2])
      const high = Math.max(h[base], h[base + 1], h[base + 2])
      let i = firstAbove(at, low)
      if (i === total || at[i] > high) continue
      for (let k = 0; k < 3; k += 1) {
        const x = p[9 * t + 3 * k] - o[0]
        const y = p[9 * t + 3 * k + 1] - o[1]
        const z = p[9 * t + 3 * k + 2] - o[2]
        u[k] = x * a[0] + y * a[1] + z * a[2]
        v[k] = x * b[0] + y * b[1] + z * b[2]
      }
      for (; i < total && at[i] <= high; i += 1) {
        // The edge going down through the cut starts the segment, the one coming up ends it: solid on its left.
        let u0 = 0
        let v0 = 0
        let u1 = 0
        let v1 = 0
        for (let k = 0; k < 3; k += 1) {
          const m = k === 2 ? 0 : k + 1
          const from = h[base + k] - at[i]
          const to = h[base + m] - at[i]
          if (from >= 0 === to >= 0) continue
          const share = from / (from - to)
          const x = u[k] + share * (u[m] - u[k])
          const y = v[k] + share * (v[m] - v[k])
          if (from >= 0) {
            u0 = x
            v0 = y
          } else {
            u1 = x
            v1 = y
          }
        }
        const turn = u0 * v1 - u1 * v0
        const s = i * 6
        sums[s] += turn / 2
        sums[s + 1] += (turn * (u0 + u1)) / 6
        sums[s + 2] += (turn * (v0 + v1)) / 6
        sums[s + 3] += (turn * (u0 * u0 + u0 * u1 + u1 * u1)) / 12
        sums[s + 4] += (turn * (v0 * v0 + v0 * v1 + v1 * v1)) / 12
        sums[s + 5] += (turn * (2 * u0 * v0 + u0 * v1 + u1 * v0 + 2 * u1 * v1)) / 24
        extent[i * 2] = Math.min(extent[i * 2], v0, v1)
        extent[i * 2 + 1] = Math.max(extent[i * 2 + 1], v0, v1)
      }
    }
  }

  /** @type {ProfileCut[]} */
  const cuts = []
  for (let i = 0; i < total; i += 1) {
    const [area, su, sv, suu, svv, suv] = sums.subarray(i * 6, i * 6 + 6)
    if (!(area > 1e-9)) continue
    const [v0, v1] = extent.subarray(i * 2, i * 2 + 2)
    const iu = svv - (sv * sv) / area
    const iv = suu - (su * su) / area
    const iuv = suv - (su * sv) / area
    cuts.push({
      hMm: at[i],
      areaMm2: area,
      secondMomentMm4: iu,
      weakestMm4: (iu + iv) / 2 - Math.hypot((iu - iv) / 2, iuv),
      depthMm: v1 - v0,
      extremeFibreMm: Math.max(v1 - sv / area, sv / area - v0),
    })
  }
  return cuts
}

/**
 * Where to cut: three places in each gap between neighbouring corners.
 *
 * @param {Float64Array} heights Every corner's, in any order.
 * @param {number} fromMm
 * @param {number} toMm
 * @returns {Float64Array} Ascending.
 */
function placesOf(heights, fromMm, toMm) {
  const least = Math.max(MIN_GAP_MM, (toMm - fromMm) / MAX_GAPS)
  const inside = heights.filter((value) => value > fromMm && value < toMm).sort()
  /** @type {number[]} */
  const places = []
  let last = fromMm
  /** @param {number} to */
  const gap = (to) => {
    const step = Math.min(INSIDE_MM, (to - last) / 4)
    places.push(last + step, (last + to) / 2, to - step)
    last = to
  }
  for (const value of inside) if (value - last >= least) gap(value)
  if (toMm > last) gap(toMm)
  return Float64Array.from(places)
}

/**
 * @param {Float64Array} sorted
 * @param {number} value
 * @returns {number} The first index whose entry is over `value`.
 */
function firstAbove(sorted, value) {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] > value) hi = mid
    else lo = mid + 1
  }
  return lo
}

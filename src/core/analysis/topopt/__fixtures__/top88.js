// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reference the topology optimiser's textbook cases are judged against (`TODO/FIND-core-143`):
 * `top88.m` from Andreassen, Clausen, Schevenels, Lazarov & Sigmund, "Efficient topology
 * optimization in MATLAB using 88 lines of code", Struct. Multidisc. Optim. 43 (2011) 1–16,
 * DOI 10.1007/s00158-010-0594-7, ported line for line with the density filter (`ft = 2`).
 *
 * It is independent of `../simp.js` on purpose: 2D bilinear quadrilaterals in plane stress (the
 * paper's closed-form KE), MATLAB's `\` replaced by a banded Cholesky factorisation, and nothing
 * imported from the code under test. Its one check against the published paper is its MBB beam:
 * 60 × 20 elements, volume fraction 0.5, p = 3, rmin = 2.4 gives c = 233.71 in the paper's Fig. 3
 * (bottom left), and this port gives 233.715. The paper prints no compliance for its short
 * cantilever (§5.1, Fig. 5), so the cantilever reference is this port's answer on the same load
 * and support change, once the MBB figure has shown the port is faithful.
 *
 * A test fixture: only specs import it.
 *
 * @module core/analysis/topopt/__fixtures__/top88
 */

/**
 * @typedef {object} Top88Input
 * @property {number} nelx Elements along x.
 * @property {number} nely Elements along y.
 * @property {number} volfrac
 * @property {number} rmin Filter radius, elements.
 * @property {number} [penal] Default 3.
 * @property {'mbb' | 'cantilever'} problem `mbb`: half an MBB beam, unit load down at the top
 *   left, the left edge held in x (symmetry), the bottom right corner held in y. `cantilever`
 *   (§5.1): the left edge clamped, unit load down at the bottom right corner.
 * @property {number} [maxLoop] Default 1000.
 * @property {boolean} [projected] Also sharpen the filtered field (Wang, Lazarov & Sigmund, Struct.
 *   Multidisc. Optim. 43 (2011) 767–784, eq. 9, η = 0.5) on `../cuts.js`'s schedule: `maxLoop`
 *   iterations, moves of 0.05, the penalty climbing from 1 and the sharpness doubling to 32. Written
 *   out again here, so the reference stays independent of the code under test. Default off: the paper's.
 */

/**
 * @typedef {object} Top88Result
 * @property {number} c The last iteration's compliance, as top88 prints it.
 * @property {number} loop Iterations.
 * @property {Float64Array} xPhys Physical densities, element (ex, ey) at ex·nely + ey, ey counted from the top.
 */

/**
 * Run top88 (density filter).
 *
 * @param {Top88Input} input
 * @returns {Top88Result}
 */
export function top88(input) {
  const { nelx, nely, volfrac, rmin, problem } = input
  const lastPenal = input.penal ?? 3
  let penal = lastPenal
  let beta = 1
  const maxLoop = input.maxLoop ?? 1000
  const projected = input.projected === true
  const move = projected ? 0.05 : 0.2
  const E0 = 1
  const Emin = 1e-9
  const nu = 0.3
  const A11 = [[12, 3, -6, -3], [3, 12, 3, 0], [-6, 3, 12, -3], [-3, 0, -3, 12]]
  const A12 = [[-6, -3, 0, 3], [-3, -6, -3, -6], [0, -3, -6, 3], [3, -6, 3, -6]]
  const B11 = [[-4, 3, -2, 9], [3, -4, -9, 4], [-2, -9, -4, -3], [9, 4, -3, -4]]
  const B12 = [[2, -3, 4, -9], [-3, 2, 9, -2], [4, 9, 2, 3], [-9, -2, 3, 2]]
  const KE = new Float64Array(64)
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const bi = i >> 2
      const bj = j >> 2
      const ii = i & 3
      const jj = j & 3
      const a = bi === bj ? A11[ii][jj] : bi === 0 ? A12[ii][jj] : A12[jj][ii]
      const b = bi === bj ? B11[ii][jj] : bi === 0 ? B12[ii][jj] : B12[jj][ii]
      KE[i * 8 + j] = (a + nu * b) / (1 - nu * nu) / 24
    }
  }
  const nel = nelx * nely
  const ndof = 2 * (nelx + 1) * (nely + 1)
  const edof = new Int32Array(nel * 8)
  const offsets = [0, 1, 2 * nely + 2, 2 * nely + 3, 2 * nely, 2 * nely + 1, -2, -1]
  for (let ex = 0; ex < nelx; ex++) {
    for (let ey = 0; ey < nely; ey++) {
      const e = ex * nely + ey
      const n1 = ex * (nely + 1) + ey + 1
      for (let a = 0; a < 8; a++) edof[e * 8 + a] = 2 * n1 + offsets[a]
    }
  }
  const F = new Float64Array(ndof)
  const fixed = new Uint8Array(ndof)
  if (problem === 'mbb') {
    F[1] = -1
    for (let d = 0; d < 2 * (nely + 1); d += 2) fixed[d] = 1
    fixed[ndof - 1] = 1
  } else {
    F[ndof - 1] = -1
    for (let d = 0; d < 2 * nely + 2; d++) fixed[d] = 1
  }
  const eq = new Int32Array(ndof).fill(-1)
  let n = 0
  for (let d = 0; d < ndof; d++) if (fixed[d] === 0) eq[d] = n++
  let bw = 0
  for (let e = 0; e < nel; e++) {
    for (let a = 0; a < 8; a++) {
      for (let b = 0; b < 8; b++) {
        const r = eq[edof[e * 8 + a]]
        const c = eq[edof[e * 8 + b]]
        if (r >= 0 && c >= 0) bw = Math.max(bw, Math.abs(r - c))
      }
    }
  }
  const w1 = bw + 1
  /** @type {[number, number][][]} */
  const neighbours = []
  const Hs = new Float64Array(nel)
  const reach = Math.ceil(rmin) - 1
  for (let i1 = 0; i1 < nelx; i1++) {
    for (let j1 = 0; j1 < nely; j1++) {
      /** @type {[number, number][]} */
      const list = []
      for (let i2 = Math.max(i1 - reach, 0); i2 <= Math.min(i1 + reach, nelx - 1); i2++) {
        for (let j2 = Math.max(j1 - reach, 0); j2 <= Math.min(j1 + reach, nely - 1); j2++) {
          const w = Math.max(0, rmin - Math.hypot(i1 - i2, j1 - j2))
          if (w > 0) {
            list.push([i2 * nely + j2, w])
            Hs[i1 * nely + j1] += w
          }
        }
      }
      neighbours.push(list)
    }
  }
  /** @param {Float64Array} x @param {Float64Array} out */
  const filter = (x, out) => {
    for (let e = 0; e < nel; e++) {
      let s = 0
      for (const [j, w] of neighbours[e]) s += w * x[j]
      out[e] = s / Hs[e]
    }
  }
  const slope = new Float64Array(nel).fill(1)
  /** Sharpen the filtered densities in place, keeping the slope for the chain rule. @param {Float64Array} field */
  const project = (field) => {
    if (!projected) return
    const half = Math.tanh(beta / 2)
    for (let e = 0; e < nel; e++) {
      const t = Math.tanh(beta * (field[e] - 0.5))
      field[e] = (half + t) / (2 * half)
      slope[e] = (beta * (1 - t * t)) / (2 * half)
    }
  }
  let x = new Float64Array(nel).fill(volfrac)
  const xPhys = Float64Array.from(x)
  const U = new Float64Array(ndof)
  const band = new Float64Array(n * w1)
  const y = new Float64Array(n)
  const dc = new Float64Array(nel)
  const dv = new Float64Array(nel)
  const scaled = new Float64Array(nel)
  let change = 1
  let loop = 0
  let c = 0
  while ((projected || change > 0.01) && loop < maxLoop) {
    if (projected) {
      const done = loop / maxLoop
      penal = Math.min(lastPenal, 1 + ((lastPenal - 1) * done) / 0.4)
      beta = done < 0.5 ? 1 : Math.min(32, 2 ** (1 + Math.floor((done - 0.5) * 10 + 1e-9)))
      filter(x, xPhys)
      project(xPhys)
    }
    loop += 1
    band.fill(0)
    for (let e = 0; e < nel; e++) {
      const s = Emin + xPhys[e] ** penal * (E0 - Emin)
      for (let a = 0; a < 8; a++) {
        const r = eq[edof[e * 8 + a]]
        if (r < 0) continue
        for (let b = 0; b < 8; b++) {
          const cc = eq[edof[e * 8 + b]]
          if (cc < 0 || cc > r) continue
          band[r * w1 + (r - cc)] += s * KE[a * 8 + b]
        }
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = Math.max(0, i - bw); j <= i; j++) {
        let sum = band[i * w1 + (i - j)]
        for (let k = Math.max(0, i - bw); k < j; k++) sum -= band[i * w1 + (i - k)] * band[j * w1 + (j - k)]
        band[i * w1 + (i - j)] = i === j ? Math.sqrt(sum) : sum / band[j * w1]
      }
    }
    y.fill(0)
    for (let d = 0; d < ndof; d++) if (eq[d] >= 0) y[eq[d]] = F[d]
    for (let i = 0; i < n; i++) {
      let s = y[i]
      for (let k = Math.max(0, i - bw); k < i; k++) s -= band[i * w1 + (i - k)] * y[k]
      y[i] = s / band[i * w1]
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i]
      for (let k = i + 1; k <= Math.min(n - 1, i + bw); k++) s -= band[k * w1 + (k - i)] * y[k]
      y[i] = s / band[i * w1]
    }
    for (let d = 0; d < ndof; d++) U[d] = eq[d] >= 0 ? y[eq[d]] : 0
    c = 0
    for (let e = 0; e < nel; e++) {
      let ce = 0
      for (let a = 0; a < 8; a++) {
        let r = 0
        for (let b = 0; b < 8; b++) r += KE[a * 8 + b] * U[edof[e * 8 + b]]
        ce += U[edof[e * 8 + a]] * r
      }
      c += (Emin + xPhys[e] ** penal * (E0 - Emin)) * ce
      scaled[e] = (slope[e] * (-penal * (E0 - Emin) * xPhys[e] ** (penal - 1) * ce)) / Hs[e]
    }
    for (let e = 0; e < nel; e++) {
      let s = 0
      let t = 0
      for (const [j, w] of neighbours[e]) {
        s += w * scaled[j]
        t += (w * slope[j]) / Hs[j]
      }
      dc[e] = s
      dv[e] = t
    }
    let l1 = 0
    let l2 = 1e9
    const xnew = new Float64Array(nel)
    while ((l2 - l1) / (l1 + l2) > 1e-3) {
      const lmid = 0.5 * (l2 + l1)
      for (let e = 0; e < nel; e++) {
        xnew[e] = Math.max(0, Math.max(x[e] - move, Math.min(1, Math.min(x[e] + move, x[e] * Math.sqrt(-dc[e] / dv[e] / lmid)))))
      }
      filter(xnew, xPhys)
      project(xPhys)
      let sum = 0
      for (let e = 0; e < nel; e++) sum += xPhys[e]
      if (sum > volfrac * nel) l1 = lmid
      else l2 = lmid
    }
    change = 0
    for (let e = 0; e < nel; e++) change = Math.max(change, Math.abs(xnew[e] - x[e]))
    x = xnew
  }
  return { c, loop, xPhys }
}

/**
 * The holes in a 2D density field: face-connected regions below `iso` that touch no edge of the
 * field. A frame's hole count is its topology class (a truss with more members encloses more
 * holes), the measure the textbook cases compare rather than a pixel match.
 *
 * @param {(ex: number, ey: number) => number} densityAt
 * @param {number} nelx
 * @param {number} nely
 * @param {number} [iso] Default 0.5.
 * @returns {number}
 */
export function enclosedHoles(densityAt, nelx, nely, iso = 0.5) {
  const seen = new Uint8Array(nelx * nely)
  let count = 0
  for (let seed = 0; seed < nelx * nely; seed++) {
    if (seen[seed] === 1 || densityAt(Math.floor(seed / nely), seed % nely) >= iso) continue
    let touchesEdge = false
    const stack = [seed]
    seen[seed] = 1
    while (stack.length > 0) {
      const e = /** @type {number} */ (stack.pop())
      const ex = Math.floor(e / nely)
      const ey = e % nely
      if (ex === 0 || ey === 0 || ex === nelx - 1 || ey === nely - 1) touchesEdge = true
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x2 = ex + dx
        const y2 = ey + dy
        if (x2 < 0 || y2 < 0 || x2 >= nelx || y2 >= nely) continue
        const f = x2 * nely + y2
        if (seen[f] === 0 && densityAt(x2, y2) < iso) {
          seen[f] = 1
          stack.push(f)
        }
      }
    }
    if (!touchesEdge) count += 1
  }
  return count
}

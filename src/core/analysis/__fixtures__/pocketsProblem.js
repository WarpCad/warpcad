// SPDX-License-Identifier: AGPL-3.0-or-later
import { createDocument } from '../../document.js'
import { packGeometry } from '../../kernel/transport.js'

/**
 * The smallest lightening as pockets that passes its checks (`TODO/FIND-ai-086`): a 50 × 10 × 20 mm block held at −x
 * and loaded down at +x, beside a mesh that is a plain bar of half its depth.
 *
 * @returns {import('../topopt/asPockets.js').AsPocketsProblem}
 */
export function pocketsProblem() {
  const document = createDocument()
  document.append({ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size: [50, 10, 20], center: [0, 0, 10] } }, { origin: 'local' })
  const positions = new Float32Array(24)
  for (let v = 0; v < 8; v++) positions.set([v & 1 ? 25 : -25, v & 2 ? 5 : -5, v & 4 ? 10 : 0], 3 * v)
  const quads = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]
  return {
    original: packGeometry(document.bodies()[0].geometry, { planes: true }),
    mesh: { positions, indices: Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) },
    targetVolumeMm3: 5000,
    volumeFraction: 0.5,
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: [0, 0, -50] }],
    keep: [{ side: 'minusX' }],
    keptFaces: [{ axis: 0, sign: -1, atMm: -25 }],
    material: { id: 'pla' },
    buildDirection: [0, 1, 0],
    maxOverhangDeg: 45,
  }
}

/** Coarse and short: what is tested is what is done with the answer. */
export const QUICK_POCKETS = Object.freeze({ designCellMm: 1.25, iterations: 40, checkCells: 6000 })

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Projects an earlier build saved and this one cannot build a step of (`TODO/core-204`).
 *
 * The step is a 3 mm Chamfer on a Loft whose top is shifted 3 mm sideways: built (wrongly) up to
 * v1.9.0, refused since `core-187`. {@link earlierRegistry} stands in for the earlier kernel, so
 * the project is written by the real command layer, merge section and all.
 *
 * @module core/__fixtures__/unbuildable
 */

import { createDocument } from '../document.js'
import { registry } from '../kernel/index.js'
import { serializeProject } from '../project.js'

const local = { origin: 'local' }

/** The real ops, except that a Chamfer always builds (it leaves the shape as it was). */
export const earlierRegistry = Object.freeze({
  ...registry,
  'modify.chamferRim': { ...registry['modify.chamferRim'], build: (/** @type {any} */ { inputs }) => inputs[0] },
})

/** @param {string} id @param {number} zMm @param {number} x */
const slice = (id, zMm, x) => ({
  id,
  zMm,
  profiles: [{ id: `${id}-r`, kind: 'rect', role: 'solid', centerMm: [x, 0], widthMm: 20, heightMm: 20 }],
})

/** A Loft whose top is shifted 3 mm sideways, so its walls lean. */
export const leaningLoft = {
  id: 'loft-1',
  op: 'primitive.sketch',
  name: 'Loft 1',
  params: { slices: [slice('s1', 0, 0), slice('s2', 10, 3)], extrusion: { method: 'loft', resolution: 0 } },
}

/** The step only an earlier build could make. */
export const chamferOnLoft = {
  id: 'loft-1-chamfer',
  op: 'modify.chamferRim',
  target: 'loft-1',
  supersedes: 'loft-1',
  params: { radius: 3, orientation: 'z+' },
}

/** @param {string} id @param {number[]} center @param {number} [size] */
export const cubeRecord = (id, center, size = 10) => ({
  id,
  op: 'primitive.cuboid',
  name: id,
  params: { size: [size, size, size], center },
})

/**
 * Four steps: the Loft, its Chamfer, a Move of the result, and a Cube of its own.
 *
 * @param {(document: import('../document.js').WarpDocument) => void} [more] Extra edits, by the earlier build.
 * @returns {string} The project text the earlier build saved.
 */
export function unbuildableProjectText(more = () => {}) {
  const document = createDocument({ registry: earlierRegistry })
  document.append(leaningLoft, { ...local, intent: 'a leaning post' })
  document.append(chamferOnLoft, { origin: 'ai', intent: 'soften the top edge' })
  document.append({ id: 'loft-1-move', op: 'transform.translate', target: 'loft-1-chamfer', supersedes: 'loft-1-chamfer', params: { vector: [0, 40, 0] } }, local)
  document.append(cubeRecord('cube-1', [60, 0, 5]), local)
  more(document)
  return serializeProject(document)
}

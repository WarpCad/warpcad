// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a moving body runs into (`TODO/FIND-ui-178`, **Show collisions**).
 *
 * The question comes in two parts, so a drag stays smooth:
 *
 * - **Boxes, on this thread.** {@link posedBoxInto} and {@link nearbyBodies} say which bodies are
 *   even near. Nothing near, nothing asked.
 * - **Parts, in the kernel worker.** {@link createCollisionChannel} runs `./kernel/overlap.js`'s
 *   `hitsBetween` on those, by `core-113`'s part and noise rules. The worker keeps each body's
 *   geometry under its key, so while a body is dragged only its pose crosses.
 *
 * A newer request on a channel replaces an older one that has not started
 * ({@link OverlapCancelledError}).
 *
 * Framework-free: no Vue, no DOM, no three.js. Reaches the kernel only through `./kernel/`.
 *
 * @module core/collision
 */

import { createEvaluationChannel, workerGeometryKey } from './kernel/evaluationClient.js'
import { packGeometry, unpackGeometry } from './kernel/transport.js'
import { OverlapCancelledError } from './overlap.js'

/** @typedef {import('./kernel/overlap.js').Hit} Hit */
/** @typedef {import('./kernel/evaluationJob.js').CollisionJob} CollisionJob */

/** How many names the chip gives before it counts the rest. */
const LABEL_NAMES = 2

/**
 * One body to check, as the page holds it.
 *
 * @typedef {object} CollisionBody
 * @property {string} id
 * @property {string} name
 * @property {any} geometry A kernel solid or group.
 * @property {string} [pieces] The drawn parts, when some are hidden.
 */

/**
 * The box around a box moved by a rigid 4×4 (column-major), written into `out` as
 * `[minX, minY, minZ, maxX, maxY, maxZ]`. Allocates nothing.
 *
 * @template {number[] | Float64Array} B
 * @param {ArrayLike<number>} box The same six numbers.
 * @param {ArrayLike<number>} m
 * @param {B} out
 * @returns {B} `out`.
 */
export function posedBoxInto(box, m, out) {
  // A rigid motion's extent on each axis: each term takes whichever end of the box it grows with.
  for (let axis = 0; axis < 3; axis += 1) {
    let min = m[12 + axis]
    let max = m[12 + axis]
    for (let column = 0; column < 3; column += 1) {
      const factor = m[column * 4 + axis]
      const low = factor * box[column]
      const high = factor * box[column + 3]
      min += low < high ? low : high
      max += low < high ? high : low
    }
    out[axis] = min
    out[axis + 3] = max
  }
  return out
}

/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b Whether two boxes share volume. */
function meet(a, b) {
  for (let axis = 0; axis < 3; axis += 1) {
    if (a[axis] >= b[axis + 3] || b[axis] >= a[axis + 3]) return false
  }
  return true
}

/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b The squared distance between centres, ×4. */
function apartSquared(a, b) {
  let sum = 0
  for (let axis = 0; axis < 3; axis += 1) {
    const d = a[axis] + a[axis + 3] - b[axis] - b[axis + 3]
    sum += d * d
  }
  return sum
}

/**
 * The bodies whose box meets a moving body's box (a flush face does not count), nearest first when
 * there are more than `cap`.
 *
 * @template {{ box: ArrayLike<number> }} T
 * @param {readonly ArrayLike<number>[]} movingBoxes
 * @param {readonly T[]} others
 * @param {number} cap
 * @returns {T[]}
 */
export function nearbyBodies(movingBoxes, others, cap) {
  const near = others.filter((other) => movingBoxes.some((box) => meet(box, other.box)))
  if (near.length <= cap) return near
  const distance = (/** @type {T} */ other) => Math.min(...movingBoxes.map((box) => apartSquared(box, other.box)))
  return near.sort((one, two) => distance(one) - distance(two)).slice(0, cap)
}

/**
 * The chip's sentence: `Hits Pi › ethernet`, largest overlap first, each thing once. `''` for none.
 *
 * @param {readonly Pick<Hit, 'b' | 'volumeMm3'>[]} hits
 * @returns {string}
 */
export function collisionLabel(hits) {
  const names = [...new Set([...hits].sort((one, two) => two.volumeMm3 - one.volumeMm3).map(({ b }) => (b.part === undefined ? b.name : `${b.name} › ${b.part}`)))]
  if (names.length === 0) return ''
  if (names.length === 1) return `Hits ${names[0]}`
  if (names.length === LABEL_NAMES) return `Hits ${names[0]} and ${names[1]}`
  return `Hits ${names.slice(0, LABEL_NAMES).join(', ')} and ${names.length - LABEL_NAMES} more`
}

/**
 * @typedef {object} CollisionQuestion
 * @property {readonly CollisionBody[]} moving
 * @property {readonly CollisionBody[]} others
 * @property {Record<string, ArrayLike<number>>} [poses] Body id → a rigid 4×4, column-major.
 * @property {boolean} [geometry] Return each shared solid.
 */

/**
 * A stream of collision requests, answered in the kernel worker (or here, when there is none).
 *
 * @returns {{ request: (question: CollisionQuestion) => Promise<Hit[]> }} Rejects with
 *   {@link OverlapCancelledError} when a newer request overtook this one.
 */
export function createCollisionChannel() {
  const channel = createEvaluationChannel('collision')
  /** @type {Set<string>} Keys sent with their geometry. */
  const sent = new Set()
  let latest = 0

  return {
    async request(question) {
      const mine = (latest += 1)
      const poses = question.poses === undefined ? undefined : Object.fromEntries(Object.entries(question.poses).map(([id, pose]) => [id, Array.from(pose)]))
      /** @param {boolean} whole Send every body's geometry. */
      const pack = (whole) => {
        /** @param {CollisionBody} body */
        const side = ({ id, name, geometry, pieces }) => {
          const key = workerGeometryKey(geometry)
          const held = !whole && sent.has(key)
          return { id, name, key, ...(pieces === undefined ? {} : { pieces }), ...(held ? {} : { geometry: packGeometry(geometry) }) }
        }
        const job = /** @type {CollisionJob} */ ({
          kind: 'collision',
          moving: question.moving.map(side),
          others: question.others.map(side),
          ...(poses === undefined ? {} : { poses }),
          ...(question.geometry === true ? { geometry: true } : {}),
        })
        for (const body of [...job.moving, ...job.others]) sent.add(body.key)
        return job
      }
      const ask = async (/** @type {boolean} */ whole) => {
        const outcome = await channel.request(pack(whole), { transfer: true, repack: () => pack(true) })
        if (outcome.superseded) throw new OverlapCancelledError()
        const result = /** @type {any} */ (outcome.result)
        if (result.kind !== 'collision') throw new Error(`collision: the worker answered a "${result.kind}" job`)
        if (result.error !== undefined) throw new Error(result.error)
        return result
      }
      let result = await ask(false)
      if (result.missing !== undefined) {
        // The worker no longer holds these: send everything whole, unless a newer question has been asked.
        sent.clear()
        if (mine !== latest) throw new OverlapCancelledError()
        result = await ask(true)
      }
      return result.hits.map((/** @type {any} */ hit) => (hit.geometry === undefined ? hit : { ...hit, geometry: unpackGeometry(hit.geometry) }))
    },
  }
}

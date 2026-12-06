// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where bodies hit each other, and which parts hit (`TODO/FIND-core-113`).
 *
 * The owner's case: the `picam-touch` Pi case overlaps the Pi 5's `ethernet` part. Before this,
 * `check_clearance` returned one volume for two whole bodies, to an agent only. Now one function
 * answers for the agent and the person alike: {@link overlapsOf} returns, for every pair among two
 * to eight bodies, the overlap solids themselves (so the viewport can draw them), each one's volume,
 * box and the parts involved, and the closest gap of every pair that does not overlap. With
 * `includeHidden`, a group's hidden `clearance-*` parts are compared too, which answers the case
 * designer's real question: does the case block the plug?
 *
 * Two entry points, one engine (`./kernel/overlap.js`'s `overlapsAmong`):
 *
 * - {@link overlapsOf}: synchronous, here. `check_clearance` calls it, because the tool registry
 *   runs synchronously (`src/core/kernel/measure.js`'s header says why).
 * - {@link createOverlapChannel}: the same question in the kernel evaluation worker. Each request
 *   carries the channel's next generation; one a newer request overtakes rejects with
 *   {@link OverlapCancelledError} (the rule rebuilds follow, `./kernel/evaluationClient.js`), and
 *   the overlap solids come back as transferred typed arrays. A caller keeps the report it gets in
 *   a plain, non-reactive variable (CLAUDE.md, Performance).
 *
 * `options.poses` turns a body before comparing without touching the document; `core-114`'s tilt
 * check asks "do they hit with the case turned 12° about this edge?" that way.
 *
 * Framework-free: no Vue, no DOM, no three.js. Reaches the kernel only through `./kernel/`.
 *
 * @module core/overlap
 */

import { createEvaluationChannel } from './kernel/evaluationClient.js'
import { MAX_OVERLAP_BODIES, overlapRequestProblem, overlapsAmong, unpackOverlapReport } from './kernel/overlap.js'
import { packGeometry } from './kernel/transport.js'
import { UserFacingError } from './userError.js'

export { MAX_OVERLAP_BODIES }

/** @typedef {import('./document.js').WarpDocument} WarpDocument */
/** @typedef {import('./kernel/overlap.js').OverlapOptions} OverlapOptions */
/** @typedef {import('./kernel/overlap.js').OverlapReport} OverlapReport */
/** @typedef {import('./kernel/overlap.js').OverlapSide} OverlapSide */

/**
 * A body to compare: its id, or its id and the parts of it to compare (`pieces`, comma-separated),
 * so two parts of one group can be compared with each other (`TODO/FIND-ai-041` gap 4).
 *
 * @typedef {string | { id: string, pieces?: string }} OverlapTarget
 */

/**
 * A request a newer one on the same channel replaced. Not a failure: the caller asked again.
 */
export class OverlapCancelledError extends Error {
  constructor() {
    super('A newer overlap request replaced this one.')
    this.name = 'OverlapCancelledError'
    /** @type {true} */
    this.cancelled = true
  }
}

/**
 * Resolve and check the bodies a request names, refusing what the engine would refuse, here,
 * before anything is packed or posted.
 *
 * @param {WarpDocument} document
 * @param {readonly OverlapTarget[]} targets
 * @param {OverlapOptions} options
 * @returns {OverlapSide[]}
 * @throws {UserFacingError}
 */
function sidesOf(document, targets, options) {
  const named = targets.map((target) => (typeof target === 'string' ? { id: target } : target))
  const problem = overlapRequestProblem(named, options)
  if (problem !== undefined) throw new UserFacingError(problem.code, problem.message)
  const bodies = document.bodies()
  return named.map((target) => {
    const body = bodies.find((candidate) => candidate.id === target.id)
    if (body === undefined) throw new UserFacingError('overlaps/unknown-body', `There is no body "${target.id}" on screen to compare.`)
    return { id: body.id, name: body.name, geometry: body.geometry, ...(target.pieces === undefined ? {} : { pieces: target.pieces }) }
  })
}

/**
 * Where these bodies overlap, part by part, on this thread. See the module comment, and
 * `./kernel/overlap.js` for the rules (pairing, pruning, the 1e-6 mm³ and 0.01 mm noise floors,
 * material against clearance zones, poses).
 *
 * @param {WarpDocument} document
 * @param {readonly OverlapTarget[]} ids Two to {@link MAX_OVERLAP_BODIES} bodies on screen.
 * @param {OverlapOptions} [options]
 * @returns {OverlapReport}
 * @throws {UserFacingError} For a body named twice, fewer than two or more than eight, an unknown
 *   id or part, or a pose that is not rigid or names a body not compared.
 */
export function overlapsOf(document, ids, options = {}) {
  return overlapsAmong(sidesOf(document, ids, options), options)
}

/**
 * @typedef {object} OverlapChannel
 * @property {(document: WarpDocument, ids: readonly OverlapTarget[], options?: OverlapOptions) => Promise<OverlapReport>} request
 *   {@link overlapsOf}'s answer, computed in the kernel worker (or here, when there is none).
 *   Rejects with {@link OverlapCancelledError} when a newer request on this channel overtook it,
 *   and with a `UserFacingError` for a request {@link overlapsOf} would refuse; nothing is posted then.
 */

/**
 * An independent stream of overlap requests: one per caller (the overlap view, a tilt sweep), so
 * one never cancels the other's work.
 *
 * @param {string} [name] For diagnostics only.
 * @returns {OverlapChannel}
 */
export function createOverlapChannel(name = 'overlaps') {
  const channel = createEvaluationChannel(name)
  return {
    async request(document, ids, options = {}) {
      const sides = sidesOf(document, ids, options)
      /** @type {OverlapOptions} */
      const plain = {
        ...(options.includeHidden === undefined ? {} : { includeHidden: options.includeHidden }),
        ...(options.poses === undefined ? {} : { poses: Object.fromEntries(Object.entries(options.poses).map(([id, pose]) => [id, Array.from(pose)])) }),
      }
      // Packed afresh for this one request, so its buffers can be handed over, not copied.
      const pack = () =>
        /** @type {import('./kernel/evaluationJob.js').OverlapsJob} */ ({
          kind: 'overlaps',
          sides: sides.map((side) => ({ id: side.id, name: side.name, ...(side.pieces === undefined ? {} : { pieces: side.pieces }), geometry: packGeometry(side.geometry) })),
          options: plain,
        })
      const outcome = await channel.request(pack(), { transfer: true, repack: pack })
      if (outcome.superseded) throw new OverlapCancelledError()
      const result = outcome.result
      if (result.kind !== 'overlaps') throw new Error(`overlaps: the worker answered a "${result.kind}" job`)
      if (result.report === undefined) throw new UserFacingError('overlaps/failed', result.error ?? 'The overlap check failed.')
      return unpackOverlapReport(result.report)
    },
  }
}

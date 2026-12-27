// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The evaluation worker's job, as pure functions (`TODO/core-029`).
 *
 * This is everything that runs inside `./evaluation.worker.js`, kept out of the worker
 * file so it can be unit-tested — and run as the fallback — with no `Worker` involved.
 * The worker file itself only owns the message protocol, exactly as
 * `src/core/export.worker.js` does for `src/core/exportJob.js`.
 *
 * ## One RPC, several job kinds
 *
 * `core-029`'s decision (`docs/decisions/kernel-evaluation-worker.md`) is **one**
 * evaluation RPC that kernel work goes through, not a separate worker per feature. So a
 * request carries a `kind`, and this module dispatches on it. The first kind is
 * `measure` — the per-body volume the UI reads after every mutation, which needs a
 * kernel union for any composite body and was the largest measured block of kernel
 * work on the main thread. Moving the document fold itself is the next kind, filed as
 * its own task with the numbers that justify it.
 *
 * ## Same function on both sides
 *
 * A `measure` job calls {@link measureGeometry} — the very function the main thread's
 * fallback calls — on geometry that crossed `./transport.js`. There is no second
 * implementation to drift (the failure `io-004`/`io-005` were both about), and
 * `evaluationJob.spec.js` asserts the answers are identical, not merely close.
 *
 * @module core/kernel/evaluationJob
 */

import { cachedCombinedOf, combine, createGroup, isGroup, toGeom3 } from './group.js'
import { evaluate, evaluateOp, policyFor, PREBUILT_BOOLEAN_OPS } from './index.js'
import { measureGeometry } from './measure.js'
import { hitsBetween, overlapsAmong, packOverlapReport } from './overlap.js'
import { unfollowedTwistsOf } from './registry.js'
import { thinSkinMm } from './skin.js'
import { previewSplitFace } from './split.js'
import { exactTiltCheck, prepareTiltIn, quickTiltHits, releaseTiltPreparation, sampleTiltHits } from './tilt.js'
import { packGeometry, transferablesOf, unpackGeometry } from './transport.js'

/** @typedef {import('./transport.js').PackedGeometry} PackedGeometry */
/** @typedef {import('./group.js').BoundsMm} BoundsMm */

/**
 * @typedef {object} MeasureJob
 * @property {'measure'} kind
 * @property {PackedGeometry[]} bodies One entry per body, in the caller's order.
 * @property {(string | undefined)[]} [keys] Index-aligned with `bodies` (`TODO/core-086`): the key the
 *   page gave each, under which the worker keeps what it unpacked, so a later cut names the body
 *   instead of being sent it again. Keys are minted by the page for geometry the page produced.
 */

/**
 * One body's answer: its measurement, or why it could not be measured. Reported per
 * body, so one unmeasurable body never costs the others their numbers.
 *
 * @typedef {object} MeasureOutcome
 * @property {BoundsMm} [bounds]
 * @property {number} [volumeMm3]
 * @property {PackedGeometry} [combined] The composite's union the volume was measured on
 *   (`TODO/core-079`), planes included so it unpacks bit-identical; absent for a bare solid or
 *   a one-part group, whose union is itself.
 * @property {string} [error]
 */

/**
 * @typedef {object} MeasureResult
 * @property {'measure'} kind
 * @property {MeasureOutcome[]} measurements Index-aligned with the job's `bodies`.
 */

/**
 * Build one op from params, off the main thread (`TODO/sketch-001`): the sketch editor's
 * live extrusion preview. Nothing is appended — the answer is drawn and thrown away, and a
 * newer request on the same channel supersedes an older one rather than queueing behind it.
 *
 * @typedef {object} BuildJob
 * @property {'build'} kind
 * @property {string} op
 * @property {Record<string, any>} params Plain JSON.
 * @property {string} resolution The design resolution to facet curves at.
 */

/**
 * @typedef {object} BuildResult
 * @property {'build'} kind
 * @property {PackedGeometry} [geometry] Present when the op built.
 * @property {string} [error] The kernel's reason when it did not.
 * @property {import('./registry.js').UnfollowedTwist[]} [unfollowedTwists] A Loft's pairs of slices
 *   whose Twist was too large to follow (`TODO/ui-230`).
 */

/**
 * The Split sheet's Place connectors overlay (`TODO/ui-067`): the cut face's clearance
 * field, the joint the search would place, and a verdict per hand placement — see
 * `previewSplitFace`. Its own channel, so a drag's live validation supersedes itself.
 *
 * @typedef {object} SplitFaceJob
 * @property {'splitFace'} kind
 * @property {PackedGeometry} body The uncut body.
 * @property {Record<string, any>} params `previewSplitFace`'s params, plain JSON.
 */

/**
 * @typedef {object} SplitFaceResult
 * @property {'splitFace'} kind
 * @property {import('./split.js').FacePreview} [face] Present when the cut could be previewed.
 * @property {string} [error] The kernel's reason when it could not.
 */

/**
 * A Union, Subtract or Intersect over operands that crossed the boundary (`TODO/core-079`): a
 * whole multi-part model as the cutter took 624 ms on the main thread, most of it the union of
 * its 29 parts. The worker runs **the fold itself** on a one-record document, so `pieces`
 * addressing, the union and the boolean are the very code the main thread would run.
 * @typedef {object} BooleanJob
 * @property {'boolean'} kind
 * @property {string} op One of `PREBUILT_BOOLEAN_OPS`.
 * @property {(PackedGeometry | CachedOperand)[]} operands Target first, packed with planes, or named
 *   when the worker already holds it (`TODO/core-086`).
 * @property {(string | undefined)[]} pieces Each operand's `pieces` address.
 * @property {(string | undefined)[]} [keys] Index-aligned with `operands`: the key to keep each packed
 *   operand under. Ignored for a named operand, which is already kept.
 */

/**
 * An operand the worker is asked to take from its own cache (`TODO/core-086`).
 * @typedef {object} CachedOperand
 * @property {string} cached The key a measure or boolean job stored it under.
 */

/**
 * @typedef {object} BooleanResult
 * @property {'boolean'} kind
 * @property {PackedGeometry} [geometry] The result, packed with planes, when it built.
 * @property {string[]} [missing] The keys of named operands the worker no longer holds (evicted, or
 *   never sent); nothing was built, and the caller sends those operands whole (`TODO/core-086`).
 * @property {string} [error] The kernel's reason when it did not.
 */

/**
 * Where two or more bodies overlap, part by part (`TODO/FIND-core-113`): `./overlap.js`'s
 * `overlapsAmong` on bodies that crossed the boundary. Its own channel per caller, so a newer
 * question (a new selection, the next tilt angle) supersedes an older one rather than queueing.
 *
 * @typedef {object} OverlapsJob
 * @property {'overlaps'} kind
 * @property {{ id: string, name: string, pieces?: string, geometry: PackedGeometry }[]} sides
 * @property {import('./overlap.js').OverlapOptions} options Plain JSON: `includeHidden`, `poses`.
 */

/**
 * @typedef {object} OverlapsResult
 * @property {'overlaps'} kind
 * @property {import('./overlap.js').PackedOverlapReport} [report] Each overlap's solid packed, its
 *   buffers transferred.
 * @property {string} [error] Why the request was refused or the kernel failed.
 */

/**
 * One body of a {@link CollisionJob}: its geometry only when the worker may not hold it under `key`.
 *
 * @typedef {object} CollisionSide
 * @property {string} id
 * @property {string} name
 * @property {string} [pieces]
 * @property {string} key What the page calls this geometry.
 * @property {PackedGeometry} [geometry]
 */

/**
 * What a moving body runs into (`TODO/FIND-ui-178`): `./overlap.js`'s `hitsBetween`. The worker
 * keeps each body under its key, so a drag sends a pose and no geometry.
 *
 * @typedef {object} CollisionJob
 * @property {'collision'} kind
 * @property {CollisionSide[]} moving
 * @property {CollisionSide[]} others
 * @property {Record<string, number[]>} [poses]
 * @property {boolean} [geometry] Return the shared solids.
 */

/**
 * @typedef {object} CollisionResult
 * @property {'collision'} kind
 * @property {string[]} [missing] Keys sent without geometry that are not held: send them again.
 * @property {{ a: import('./overlap.js').PartRef, b: import('./overlap.js').PartRef, volumeMm3: number, geometry?: PackedGeometry }[]} [hits]
 * @property {string} [error]
 */

/**
 * Prepare a tilt (`TODO/FIND-core-114`): `./tilt.js`'s `prepareTiltIn` on bodies that crossed the
 * boundary. The worker keeps the preparation under `id`, which later `tiltCheck` and `tiltSample`
 * jobs name instead of sending the bodies again.
 *
 * @typedef {object} TiltPrepareJob
 * @property {'tiltPrepare'} kind
 * @property {string} id Minted by the page.
 * @property {{ id: string, name: string, geometry: PackedGeometry }} moving
 * @property {{ id: string, name: string, geometry: PackedGeometry }[]} fixed
 * @property {import('./tilt.js').TiltEdge} edge Plain arrays.
 * @property {[number, number]} rangeDeg
 * @property {boolean} includeHidden
 */

/**
 * @typedef {object} TiltPrepareResult
 * @property {'tiltPrepare'} kind
 * @property {import('./tilt.js').TiltSummary} [summary]
 * @property {string} [error]
 * @property {string} [code] The `UserFacingError` code, when the refusal had one.
 */

/**
 * One angle of a prepared tilt: `quick` (which parts are hit) or `exact` (`core-113`'s report).
 *
 * @typedef {object} TiltCheckJob
 * @property {'tiltCheck'} kind
 * @property {string} id
 * @property {number} angleDeg
 * @property {'quick' | 'exact'} mode
 */

/**
 * @typedef {object} TiltCheckResult
 * @property {'tiltCheck'} kind
 * @property {number[]} [hits] Indices into the preparation's parts.
 * @property {import('./overlap.js').PackedOverlapReport} [report] `exact` only; buffers transferred.
 * @property {string} [error]
 * @property {string} [code]
 */

/**
 * Quick checks at a batch of angles, for a sweep.
 *
 * @typedef {object} TiltSampleJob
 * @property {'tiltSample'} kind
 * @property {string} id
 * @property {number[]} anglesDeg
 */

/**
 * @typedef {object} TiltSampleResult
 * @property {'tiltSample'} kind
 * @property {number[][]} [hits] Per angle, indices into the preparation's parts.
 * @property {string} [error]
 * @property {string} [code]
 */

/**
 * @typedef {object} TiltReleaseJob
 * @property {'tiltRelease'} kind
 * @property {string} id
 */

/**
 * @typedef {object} TiltReleaseResult
 * @property {'tiltRelease'} kind
 */

/**
 * @typedef {object} SkinJob The thin skin a Subtract left (`TODO/FIND-ui-172`, `./skin.js`).
 * @property {'skin'} kind
 * @property {(PackedGeometry | CachedOperand)[]} operands The Subtract's operands, base first; one
 *   the worker already holds is named, as a {@link BooleanJob}'s is.
 * @property {(string | undefined)[]} [pieces] Index-aligned: the named parts an operand cuts with.
 * @property {PackedGeometry} result What the Subtract made.
 */

/**
 * @typedef {object} SkinResult
 * @property {'skin'} kind
 * @property {number | null} [skinMm] `null` when there is no skin to say.
 * @property {string[]} [missing] Named operands the worker no longer holds; send them whole.
 * @property {string} [error]
 */

/** @typedef {TiltPrepareJob | TiltCheckJob | TiltSampleJob | TiltReleaseJob} TiltJob */
/** @typedef {TiltPrepareResult | TiltCheckResult | TiltSampleResult | TiltReleaseResult} TiltResult */

/** @typedef {MeasureJob | BuildJob | SplitFaceJob | BooleanJob | SkinJob | OverlapsJob | CollisionJob | TiltJob} EvaluationJob */
/** @typedef {MeasureResult | BuildResult | SplitFaceResult | BooleanResult | SkinResult | OverlapsResult | CollisionResult | TiltResult} EvaluationResult */

/**
 * The geometry the worker keeps between jobs (`TODO/core-086`): what it unpacked for a measure or a
 * boolean job, under the key the page named it by, least recently used out first.
 *
 * It holds **geometry the page produced and nothing from a loaded file's text** (the trust rule of
 * `docs/decisions/ai-partner.md`): a key is minted on the main thread for a value it built, and the
 * entry is a solid or group unpacked from typed arrays. Keeping the unpacked group, not just its
 * triangles, is the point: the union a measure job built to find the volume hangs off that very
 * object (`cachedCombinedOf`), so the cut that follows does not build it again.
 *
 * A bounded count, not a size, because a body is one entry whether it is a bolt or a 25-part model;
 * the dense case the cache is for is two or three entries.
 *
 * @param {number} [limit] Most entries held.
 * @returns {GeometryCache}
 */
export function createGeometryCache(limit = 8) {
  /** @type {Map<string, any>} */
  const entries = new Map()
  return {
    get(key) {
      const found = entries.get(key)
      if (found === undefined) return undefined
      entries.delete(key)
      entries.set(key, found)
      return found
    },
    set(key, geometry) {
      entries.delete(key)
      entries.set(key, geometry)
      while (entries.size > limit) entries.delete(/** @type {string} */ (entries.keys().next().value))
    },
    clear() {
      entries.clear()
    },
  }
}

/**
 * @typedef {object} GeometryCache
 * @property {(key: string) => any} get The geometry held under `key` (counting as a use), or `undefined`.
 * @property {(key: string, geometry: any) => void} set
 * @property {() => void} clear
 */

/**
 * Run one evaluation job.
 *
 * @param {EvaluationJob} job
 * @param {GeometryCache} [cache] What the worker keeps between jobs. The main-thread fallback passes
 *   none: it runs only jobs packed whole, and a named operand then comes back `missing`.
 * @param {GeometryCache} [bodies] The bodies kept for `collision` jobs, apart from `cache` so a drag
 *   never pushes a boolean's operands out. The main-thread fallback passes none.
 * @returns {EvaluationResult}
 * @throws {Error} For a job kind this build does not know — a programming error, so loud.
 */
export function runEvaluationJob(job, cache, bodies) {
  if (job?.kind === 'measure') {
    return {
      kind: 'measure',
      measurements: job.bodies.map((packed, index) => {
        try {
          const geometry = unpackGeometry(packed)
          const key = job.keys?.[index]
          if (cache !== undefined && key !== undefined) cache.set(key, geometry)
          const measured = measureGeometry(geometry)
          // TODO/core-079: the volume needed the composite's union, so hand it back — the main
          // thread then cuts with it rather than union a 29-part model again. A group whose
          // union is just its one part has nothing worth the trip.
          if (!isGroup(geometry) || (geometry.names.length < 2 && geometry.holes.length === 0)) return measured
          const combined = cachedCombinedOf(geometry)
          return combined === undefined ? measured : { ...measured, combined: packGeometry(combined, { planes: true }) }
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) }
        }
      }),
    }
  }
  if (job?.kind === 'build') {
    try {
      const geometry = evaluateOp(job.op, job.params, { policy: policyFor(job.resolution) })
      const unfollowedTwists = unfollowedTwistsOf(geometry)
      return { kind: 'build', geometry: packGeometry(/** @type {any} */ (geometry)), ...(unfollowedTwists ? { unfollowedTwists } : {}) }
    } catch (error) {
      return { kind: 'build', error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (job?.kind === 'splitFace') {
    try {
      return { kind: 'splitFace', face: previewSplitFace(unpackGeometry(job.body), /** @type {any} */ (job.params)) }
    } catch (error) {
      return { kind: 'splitFace', error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (job?.kind === 'boolean') {
    try {
      if (!PREBUILT_BOOLEAN_OPS.includes(job.op)) throw new Error(`"${job.op}" is not a boolean op`)
      const missing = job.operands.flatMap((operand) => ('cached' in operand && cache?.get(operand.cached) === undefined ? [operand.cached] : []))
      if (missing.length > 0) return { kind: 'boolean', missing }
      /** @type {Map<string, any>} */
      const byId = new Map(
        job.operands.map((operand, index) => {
          if ('cached' in operand) return [`operand${index}`, cache?.get(operand.cached)]
          const geometry = unpackGeometry(operand)
          const key = job.keys?.[index]
          if (cache !== undefined && key !== undefined) cache.set(key, geometry)
          return [`operand${index}`, geometry]
        })
      )
      const refs = job.operands.map((_, index) => {
        const pieces = job.pieces?.[index]
        return pieces === undefined ? `operand${index}` : { id: `operand${index}`, pieces }
      })
      const folded = evaluate([{ id: 'result', op: job.op, target: refs[0], operands: refs.slice(1) }], {
        initial: { byId, group: createGroup('') },
      })
      return { kind: 'boolean', geometry: packGeometry(/** @type {any} */ (folded.byId.get('result')), { planes: true }) }
    } catch (error) {
      return { kind: 'boolean', error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (job?.kind === 'skin') {
    try {
      const missing = job.operands.flatMap((operand) => ('cached' in operand && cache?.get(operand.cached) === undefined ? [operand.cached] : []))
      if (missing.length > 0) return { kind: 'skin', missing }
      const [base, ...tools] = job.operands.map((operand, index) => {
        const geometry = 'cached' in operand ? /** @type {any} */ (cache?.get(operand.cached)) : unpackGeometry(operand)
        const pieces = job.pieces?.[index]
        return pieces !== undefined && isGroup(geometry) ? combine(geometry, pieces) : toGeom3(geometry)
      })
      if (base === undefined) throw new Error('a skin job needs a base')
      return { kind: 'skin', skinMm: thinSkinMm(base, tools, toGeom3(unpackGeometry(job.result))) }
    } catch (error) {
      return { kind: 'skin', error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (job?.kind === 'overlaps') {
    try {
      const sides = job.sides.map((side) => ({ ...side, geometry: unpackGeometry(side.geometry) }))
      return { kind: 'overlaps', report: packOverlapReport(overlapsAmong(sides, job.options)) }
    } catch (error) {
      return { kind: 'overlaps', error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (job?.kind === 'collision') return runCollisionJob(job, bodies)
  if (job?.kind === 'tiltPrepare' || job?.kind === 'tiltCheck' || job?.kind === 'tiltSample' || job?.kind === 'tiltRelease') return runTiltJob(job)
  throw new Error(`evaluation job: unknown kind "${/** @type {any} */ (job)?.kind}"`)
}

/**
 * @param {CollisionJob} job
 * @param {GeometryCache} [bodies]
 * @returns {CollisionResult}
 */
function runCollisionJob(job, bodies) {
  try {
    const sides = [...job.moving, ...job.others]
    const missing = sides.filter((side) => side.geometry === undefined && bodies?.get(side.key) === undefined).map((side) => side.key)
    // Keep what did come, so the resend is only of what did not.
    const resolved = sides.map(({ geometry, key, ...side }) => {
      if (geometry === undefined) return { ...side, geometry: bodies?.get(key) }
      const unpacked = unpackGeometry(geometry)
      bodies?.set(key, unpacked)
      return { ...side, geometry: unpacked }
    })
    if (missing.length > 0) return { kind: 'collision', missing }
    const hits = hitsBetween(resolved.slice(0, job.moving.length), resolved.slice(job.moving.length), { poses: job.poses, geometry: job.geometry })
    return { kind: 'collision', hits: hits.map(({ geometry, ...hit }) => (geometry === undefined ? hit : { ...hit, geometry: packGeometry(geometry) })) }
  } catch (error) {
    return { kind: 'collision', error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * A tilt job (`TODO/FIND-core-114`). A refusal comes back as `error` with the `UserFacingError`
 * code, so the page can refuse in the same words.
 *
 * @param {TiltJob} job
 * @returns {TiltResult}
 */
function runTiltJob(job) {
  /** @param {unknown} error */
  const refusal = (error) => ({
    error: error instanceof Error ? error.message : String(error),
    ...(typeof (/** @type {any} */ (error)?.code) === 'string' ? { code: /** @type {string} */ (/** @type {any} */ (error).code) } : {}),
  })
  if (job.kind === 'tiltRelease') {
    releaseTiltPreparation(job.id)
    return { kind: 'tiltRelease' }
  }
  if (job.kind === 'tiltPrepare') {
    try {
      const unpack = (/** @type {{ id: string, name: string, geometry: PackedGeometry }} */ side) => ({ id: side.id, name: side.name, geometry: unpackGeometry(side.geometry) })
      return {
        kind: 'tiltPrepare',
        summary: prepareTiltIn({ id: job.id, moving: unpack(job.moving), fixed: job.fixed.map(unpack), edge: job.edge, rangeDeg: job.rangeDeg, includeHidden: job.includeHidden }),
      }
    } catch (error) {
      return { kind: 'tiltPrepare', ...refusal(error) }
    }
  }
  if (job.kind === 'tiltSample') {
    try {
      return { kind: 'tiltSample', hits: sampleTiltHits(job.id, job.anglesDeg) }
    } catch (error) {
      return { kind: 'tiltSample', ...refusal(error) }
    }
  }
  try {
    if (job.mode === 'exact') {
      const { hits, report } = exactTiltCheck(job.id, job.angleDeg)
      return { kind: 'tiltCheck', hits, report: packOverlapReport(report) }
    }
    return { kind: 'tiltCheck', hits: quickTiltHits(job.id, job.angleDeg) }
  } catch (error) {
    return { kind: 'tiltCheck', ...refusal(error) }
  }
}

/**
 * The buffers a result can hand back instead of copying (`TODO/core-085`): the packed geometry
 * it carries — a boolean's result, a build's solid, a measure job's composite unions. The worker
 * builds each result for the one message that carries it, so it can always transfer them. A
 * split preview's answer is plain numbers and has none.
 *
 * @param {EvaluationResult} result
 * @returns {ArrayBuffer[]}
 */
export function resultTransferables(result) {
  if (result?.kind === 'boolean' || result?.kind === 'build') return transferablesOf(result.geometry)
  if (result?.kind === 'measure') return transferablesOf(result.measurements.map((entry) => entry.combined))
  if (result?.kind === 'overlaps') return transferablesOf(result.report?.overlaps.map((overlap) => overlap.geometry))
  if (result?.kind === 'collision') return transferablesOf(result.hits?.map((hit) => hit.geometry))
  if (result?.kind === 'tiltCheck') return transferablesOf(result.report?.overlaps.map((overlap) => overlap.geometry))
  return []
}

/**
 * @typedef {object} QueuedRequest
 * @property {number} id
 * @property {string} channel
 * @property {number} generation
 */

/**
 * The worker's queue: at most one waiting request per channel, always the newest.
 *
 * `CLAUDE.md`'s Performance rule is "a superseded rebuild is cancelled rather than
 * awaited". A worker cannot interrupt a job it is already running, but it can refuse to
 * *start* one that has been overtaken: requests that arrive while a job runs wait in the
 * event loop, and by the time the worker gets to them only the newest per channel is
 * still worth doing. Channels are independent, so a timeline preview never cancels the
 * live scene's work or the other way round.
 *
 * @template {QueuedRequest} T
 * @returns {{ enqueue: (request: T) => T | null, take: () => T | undefined }}
 *   `enqueue` returns whichever request it dropped (to be answered "superseded"), or
 *   `null`; `take` removes and returns the next request to run.
 */
export function createLatestOnlyQueue() {
  /** @type {Map<string, T>} */
  const waiting = new Map()
  return {
    enqueue(request) {
      const queued = waiting.get(request.channel)
      if (!queued) {
        waiting.set(request.channel, request)
        return null
      }
      if (request.generation >= queued.generation) {
        waiting.set(request.channel, request)
        return queued
      }
      return request
    },
    take() {
      const next = waiting.entries().next()
      if (next.done) return undefined
      waiting.delete(next.value[0])
      return next.value[1]
    },
  }
}

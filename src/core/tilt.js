// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Tilt a body about one of its edges, check it fast at any angle, and find the angles where it
 * hits (`TODO/FIND-core-114`): the engine under the Tilt test (`ui-177`) and the agent's use of it
 * (`ai-057`).
 *
 * The owner's case: a Pi case has to be rotated in, because it reaches below the board, and on the
 * way in its screw mount hits the Pi 5's Ethernet jack. Seated it overlaps nothing; the hit only
 * happens part-way through the tilt. So: one tilt about one edge, not a multi-step path.
 *
 * - {@link tiltPose}: the rigid 4×4 for an angle, written into a caller-owned matrix.
 * - {@link prepareTilt}: picks the bodies the tilt could reach and has the kernel worker clip the
 *   moving body once to where they are, so each angle afterwards is cheap. Keeps it there under an
 *   id; {@link releaseTilt} lets it go.
 * - {@link checkTiltAngle}: the parts hit at one angle, `quick` (names, while a slider drags) or
 *   `exact` (`core-113`'s overlap solids and volumes, when it is released).
 * - {@link sweepTilt}: the angle intervals where each part is hit, ends bisected to 0.01°, for the
 *   slider's tick marks. Cancellable, with progress.
 *
 * ## Which bodies
 *
 * Every body shown, other than the moving one (`includeHidden` adds hidden **parts**, such as a
 * `clearance-*` zone, not hidden bodies). A body whose box misses the box the moving body sweeps
 * over the range never reaches the kernel. Of those left, the {@link MAX_TILT_FIXED_BODIES}
 * nearest are checked and the rest reported as `notChecked`.
 *
 * ## Seated
 *
 * A part the moving body overlaps at 0° is reported in `seated`, and its hits and the interval
 * holding 0° are marked `seated`, so a clash where the body sits is never mistaken for a tilt hit.
 *
 * ## Sampling
 *
 * The sweep samples at steps no larger than the preparation's `stepDeg`, chosen so no point of the
 * clipped body moves more than 0.2 mm between samples: a feature thicker than that cannot pass
 * through another unseen. A thinner one can, which `ui-177`'s documentation says in plain words.
 *
 * Nothing here touches the document. Framework-free: no Vue, no DOM, no three.js. Reaches the kernel
 * only through `./kernel/`.
 *
 * @module core/tilt
 */

import { createEvaluationChannel } from './kernel/evaluationClient.js'
import { unpackOverlapReport } from './kernel/overlap.js'
import {
  MAX_TILT_FIXED_BODIES,
  TILT_ANGLE_TOLERANCE_DEG,
  TILT_DEFAULT_RANGE_DEG,
  boxesApart,
  exactTiltCheck,
  prepareTiltIn,
  releaseTiltPreparation,
  sampleTiltHits,
  sweptBoxMm,
  tiltPartsOf,
  tiltPose,
  tiltRangeProblem,
  widenBox,
} from './kernel/tilt.js'
import { packGeometry } from './kernel/transport.js'
import { UserFacingError } from './userError.js'

export { MAX_TILT_FIXED_BODIES, TILT_ANGLE_TOLERANCE_DEG, TILT_DEFAULT_RANGE_DEG, tiltPose }

/** @typedef {import('./document.js').WarpDocument} WarpDocument */
/** @typedef {import('./kernel/group.js').BoundsMm} BoundsMm */
/** @typedef {import('./kernel/tilt.js').TiltEdge} TiltEdge */
/** @typedef {import('./kernel/overlap.js').PartRef} PartRef */
/** @typedef {import('./kernel/overlap.js').Overlap} Overlap */
/** @typedef {import('./kernel/overlap.js').OverlapPair} OverlapPair */
/** @typedef {import('./kernel/evaluationJob.js').EvaluationJob} EvaluationJob */
/** @typedef {import('./kernel/evaluationJob.js').EvaluationResult} EvaluationResult */
/** @typedef {import('./kernel/evaluationClient.js').EvaluationChannel} EvaluationChannel */
/** @typedef {import('./hinge/edges.js').FeatureEdge} FeatureEdge */

/** Angles per sweep request at most: small enough that progress moves and a cancel lands soon. */
const SWEEP_BATCH = 24
/** Angles in a sweep's first request, before anything is known about how long one takes. */
const SWEEP_FIRST_CHUNK = 4
/**
 * How long one sweep request should hold the worker, ms (`TODO/ui-177`): a check the slider asks
 * for waits behind at most one of them, so on a detailed model the sweep goes an angle at a time.
 */
const SWEEP_CHUNK_MS = 60

/**
 * A tilt request a newer one replaced, or that its caller aborted. Not a failure.
 */
export class TiltCancelledError extends Error {
  constructor() {
    super('The tilt check was cancelled.')
    this.name = 'TiltCancelledError'
    /** @type {true} */
    this.cancelled = true
  }
}

/**
 * @typedef {object} BodyRef
 * @property {string} id
 * @property {string} name
 */

/**
 * @typedef {object} TiltPreparation
 * @property {string} id The worker keeps the clipped geometry under this.
 * @property {BodyRef} moving
 * @property {TiltEdge} edge
 * @property {[number, number]} rangeDeg
 * @property {boolean} includeHidden
 * @property {BodyRef[]} checked The fixed bodies the tilt is checked against, nearest first.
 * @property {BodyRef[]} notChecked Within reach, but past the nearest {@link MAX_TILT_FIXED_BODIES}.
 * @property {PartRef[]} parts Every fixed part checked.
 * @property {PartRef[]} seated The parts the moving body overlaps where it sits (0°).
 * @property {number} reachMm The clipped moving body's farthest point from the edge, mm.
 * @property {number} stepDeg The sweep's largest sample step, degrees.
 */

/** @typedef {PartRef & { seated?: true }} TiltHit */

/**
 * @typedef {object} TiltCheck
 * @property {number} angleDeg
 * @property {'quick' | 'exact'} mode
 * @property {TiltHit[]} hits The fixed parts the moving body overlaps at this angle.
 * @property {Overlap[]} [overlaps] `exact` only: each overlap's solid, volume and box, the moving
 *   body as `a`.
 * @property {OverlapPair[]} [pairs] `exact` only: `core-113`'s pair per fixed body within reach.
 */

/**
 * @typedef {object} TiltInterval
 * @property {number} fromDeg
 * @property {number} toDeg
 * @property {true} [seated] Holds 0° for a part that overlaps where the body sits.
 */

/** @typedef {PartRef & { intervals: TiltInterval[] }} TiltSweepPart */

/**
 * @typedef {object} TiltSweep
 * @property {[number, number]} rangeDeg
 * @property {number} stepDeg The step actually sampled at, degrees.
 * @property {number} samples
 * @property {TiltSweepPart[]} parts Only the parts hit somewhere in the range, in part order.
 * @property {PartRef[]} seated
 * @property {BodyRef[]} notChecked
 */

/**
 * The edge to tilt about, from one of `./hinge/edges.js`'s feature edges.
 *
 * @param {FeatureEdge} edge
 * @param {boolean} [reversed] Run it end to start, which turns the other way.
 * @returns {TiltEdge}
 */
export function tiltEdgeOf(edge, reversed = false) {
  return reversed ? { fromMm: [...edge.endMm], toMm: [...edge.startMm] } : { fromMm: [...edge.startMm], toMm: [...edge.endMm] }
}

/** The streams each preparation's checks run on. */
/** @type {WeakMap<object, { quick: EvaluationChannel, exact: EvaluationChannel }>} */
const checkChannels = new WeakMap()
/** @type {EvaluationChannel | null} */
let prepareChannel = null
/** Its own stream, so letting one preparation go never supersedes a newer one being made. */
/** @type {EvaluationChannel | null} */
let releaseChannel = null
let nextPreparation = 0

/** @param {TiltPreparation} preparation */
function channelsOf(preparation) {
  let channels = checkChannels.get(preparation)
  if (channels === undefined) {
    channels = { quick: createEvaluationChannel('tilt-quick'), exact: createEvaluationChannel('tilt-exact') }
    checkChannels.set(preparation, channels)
  }
  return channels
}

/** @param {AbortSignal | undefined} signal */
function throwIfAborted(signal) {
  if (signal?.aborted === true) throw new TiltCancelledError()
}

/**
 * Post a tilt job and read its answer, refusing in the kernel's own words.
 *
 * @template {EvaluationResult['kind']} K
 * @param {EvaluationChannel} channel
 * @param {EvaluationJob} job
 * @param {K} kind
 * @param {{ signal?: AbortSignal, transfer?: boolean, repack?: () => EvaluationJob }} [options]
 * @returns {Promise<Extract<EvaluationResult, { kind: K }>>}
 */
async function ask(channel, job, kind, options = {}) {
  throwIfAborted(options.signal)
  const outcome = await channel.request(job, options.transfer === true ? { transfer: true, ...(options.repack === undefined ? {} : { repack: options.repack }) } : {})
  if (outcome.superseded) throw new TiltCancelledError()
  throwIfAborted(options.signal)
  const result = /** @type {any} */ (outcome.result)
  if (result.kind !== kind) throw new Error(`tilt: the worker answered a "${result.kind}" job`)
  if (typeof result.error === 'string') throw new UserFacingError(result.code ?? 'tilt/failed', result.error)
  return result
}

/**
 * The box around a body's parts that hold material: drawn parts, plus hidden ones with
 * `includeHidden`. `null` when it has none.
 *
 * @param {any} geometry
 * @param {boolean} includeHidden
 * @returns {BoundsMm | null}
 */
function materialBoxOf(geometry, includeHidden) {
  /** @type {BoundsMm | null} */
  let box = null
  for (const part of tiltPartsOf(geometry, includeHidden)) box = box === null ? part.box : widenBox(box, part.box)
  return box
}

/** @param {BoundsMm} a @param {BoundsMm} b @returns {number} How far apart two boxes are, mm. */
function boxGapMm(a, b) {
  let squared = 0
  for (let axis = 0; axis < 3; axis += 1) {
    const gap = Math.max(0, a[0][axis] - b[1][axis], b[0][axis] - a[1][axis])
    squared += gap * gap
  }
  return Math.sqrt(squared)
}

/**
 * Prepare a tilt of one body about an edge over an angle range: pick the bodies it could reach,
 * and have the kernel worker clip it to them once and check where it sits. See the module comment.
 *
 * @param {WarpDocument} document
 * @param {string} movingId The body to tilt.
 * @param {TiltEdge} edge World mm; usually one of the body's own edges ({@link tiltEdgeOf}).
 * @param {{ rangeDeg?: readonly [number, number], includeHidden?: boolean, signal?: AbortSignal }} [options]
 *   `rangeDeg` defaults to ±45°.
 * @returns {Promise<TiltPreparation>}
 * @throws {UserFacingError} `tilt/unknown-body`, `tilt/empty-body`, `tilt/zero-length-edge`,
 *   `tilt/bad-range`. Rejects with {@link TiltCancelledError} when aborted or overtaken by a newer
 *   preparation.
 */
export async function prepareTilt(document, movingId, edge, options = {}) {
  const plan = planTilt(document, movingId, edge, options)
  const { id, moving, checked, includeHidden, rangeDeg, plainEdge } = plan
  // Packed afresh for this one request, so its buffers can be handed over, not copied.
  const pack = () =>
    /** @type {EvaluationJob} */ ({
      kind: 'tiltPrepare',
      id,
      moving: { id: moving.id, name: moving.name, geometry: packGeometry(moving.geometry) },
      fixed: checked.map((body) => ({ id: body.id, name: body.name, geometry: packGeometry(body.geometry) })),
      edge: plainEdge,
      rangeDeg,
      includeHidden,
    })
  prepareChannel ??= createEvaluationChannel('tilt-prepare')
  /** @type {import('./kernel/evaluationJob.js').TiltPrepareResult} */
  let result
  try {
    result = await ask(prepareChannel, pack(), 'tiltPrepare', { signal: options.signal, transfer: true, repack: pack })
  } catch (error) {
    if (error instanceof TiltCancelledError) releaseTilt({ id })
    throw error
  }
  return preparationOf(plan, /** @type {import('./kernel/tilt.js').TiltSummary} */ (result.summary))
}

/**
 * Prepare a tilt in this thread, with no worker (`TODO/FIND-ai-057`): the agent's tools are
 * synchronous and read the turn's fork, as `check_clearance` does. Same bodies picked and same
 * answers as {@link prepareTilt}; blocks until the clip is done. Pair it with {@link releaseTiltSync}.
 *
 * @param {WarpDocument} document
 * @param {string} movingId
 * @param {TiltEdge} edge
 * @param {{ rangeDeg?: readonly [number, number], includeHidden?: boolean }} [options]
 * @returns {TiltPreparation}
 * @throws {UserFacingError} As {@link prepareTilt}.
 */
export function prepareTiltSync(document, movingId, edge, options = {}) {
  const plan = planTilt(document, movingId, edge, options)
  const side = (/** @type {{ id: string, name: string, geometry: any }} */ body) => ({ id: body.id, name: body.name, geometry: body.geometry })
  const summary = prepareTiltIn({
    id: plan.id,
    moving: side(plan.moving),
    fixed: plan.checked.map(side),
    edge: plan.plainEdge,
    rangeDeg: plan.rangeDeg,
    includeHidden: plan.includeHidden,
  })
  return preparationOf(plan, summary)
}

/**
 * Everything {@link prepareTilt} decides before the kernel is asked: the checks on the request,
 * the moving body, and which fixed bodies the tilt could reach.
 *
 * @param {WarpDocument} document
 * @param {string} movingId
 * @param {TiltEdge} edge
 * @param {{ rangeDeg?: readonly [number, number], includeHidden?: boolean, signal?: AbortSignal }} options
 */
function planTilt(document, movingId, edge, options) {
  throwIfAborted(options.signal)
  tiltPose(edge, 0, new Float64Array(16))
  const rangeDeg = /** @type {[number, number]} */ ([...(options.rangeDeg ?? TILT_DEFAULT_RANGE_DEG)])
  const rangeProblem = tiltRangeProblem(rangeDeg)
  if (rangeProblem !== undefined) throw new UserFacingError('tilt/bad-range', `${rangeProblem}.`)
  const includeHidden = options.includeHidden === true
  const bodies = document.bodies()
  const moving = bodies.find((body) => body.id === movingId)
  if (moving === undefined) throw new UserFacingError('tilt/unknown-body', `There is no body "${movingId}" on screen to tilt.`)
  const movingBox = materialBoxOf(moving.geometry, false)
  if (movingBox === null) throw new UserFacingError('tilt/empty-body', `${moving.name} has nothing solid to tilt.`)
  const reach = sweptBoxMm(movingBox, edge, rangeDeg[0], rangeDeg[1])

  const inReach = bodies
    .filter((body) => body.id !== movingId && body.viewHidden !== true)
    .map((body, order) => ({ body, order, box: materialBoxOf(body.geometry, includeHidden) }))
    .filter((entry) => entry.box !== null && !boxesApart(entry.box, reach))
    .map((entry) => ({ ...entry, gapMm: boxGapMm(/** @type {BoundsMm} */ (entry.box), movingBox) }))
    .sort((p, q) => p.gapMm - q.gapMm || p.order - q.order)
  const checked = inReach.slice(0, MAX_TILT_FIXED_BODIES).map((entry) => entry.body)
  const notChecked = inReach.slice(MAX_TILT_FIXED_BODIES).map((entry) => ({ id: entry.body.id, name: entry.body.name }))

  const id = `tilt-${(nextPreparation += 1)}`
  const plainEdge = { fromMm: [edge.fromMm[0], edge.fromMm[1], edge.fromMm[2]], toMm: [edge.toMm[0], edge.toMm[1], edge.toMm[2]] }
  return { id, moving, checked, notChecked, includeHidden, rangeDeg, plainEdge }
}

/**
 * @param {ReturnType<typeof planTilt>} plan
 * @param {import('./kernel/tilt.js').TiltSummary} summary
 * @returns {TiltPreparation}
 */
function preparationOf(plan, summary) {
  return {
    id: plan.id,
    moving: { id: plan.moving.id, name: plan.moving.name },
    edge: plan.plainEdge,
    rangeDeg: plan.rangeDeg,
    includeHidden: plan.includeHidden,
    checked: plan.checked.map((body) => ({ id: body.id, name: body.name })),
    notChecked: plan.notChecked,
    parts: summary.parts,
    seated: summary.seated.map((index) => summary.parts[index]),
    reachMm: summary.reachMm,
    stepDeg: summary.stepDeg,
  }
}

/**
 * @param {TiltPreparation} preparation
 * @param {number} angleDeg
 */
function assertAngle(preparation, angleDeg) {
  const [fromDeg, toDeg] = preparation.rangeDeg
  if (!Number.isFinite(angleDeg) || angleDeg < fromDeg - 1e-9 || angleDeg > toDeg + 1e-9) {
    throw new UserFacingError('tilt/out-of-range', `${angleDeg}° is outside the prepared range, ${fromDeg}° to ${toDeg}°.`)
  }
}

/** @param {PartRef} part @returns {string} */
function partKey(part) {
  return `${part.id}\u0000${part.part ?? ''}`
}

/** @param {TiltPreparation} preparation @returns {Set<string>} */
function seatedKeysOf(preparation) {
  return new Set(preparation.seated.map(partKey))
}

/**
 * @param {TiltPreparation} preparation
 * @param {readonly number[]} indices
 * @returns {TiltHit[]}
 */
function hitsOf(preparation, indices) {
  const seated = seatedKeysOf(preparation)
  return indices.map((index) => {
    const part = preparation.parts[index]
    return seated.has(partKey(part)) ? { ...part, seated: /** @type {true} */ (true) } : { ...part }
  })
}

/**
 * The parts the moving body overlaps at one angle. A `quick` check is meant for every slider
 * event: a newer one on the same preparation supersedes an older one still waiting, which then
 * rejects with {@link TiltCancelledError}. Exact checks have their own stream.
 *
 * @param {TiltPreparation} preparation From {@link prepareTilt}.
 * @param {number} angleDeg Within the prepared range.
 * @param {{ mode?: 'quick' | 'exact', signal?: AbortSignal }} [options]
 * @returns {Promise<TiltCheck>}
 * @throws {UserFacingError} `tilt/out-of-range`, `tilt/unknown-preparation`.
 */
export async function checkTiltAngle(preparation, angleDeg, options = {}) {
  const mode = options.mode ?? 'quick'
  assertAngle(preparation, angleDeg)
  const channels = channelsOf(preparation)
  const result = await ask(mode === 'exact' ? channels.exact : channels.quick, { kind: 'tiltCheck', id: preparation.id, angleDeg, mode }, 'tiltCheck', {
    signal: options.signal,
  })
  const hits = hitsOf(preparation, result.hits ?? [])
  if (mode === 'quick') return { angleDeg, mode, hits }
  const report = unpackOverlapReport(/** @type {import('./kernel/overlap.js').PackedOverlapReport} */ (result.report))
  return { angleDeg, mode, hits, overlaps: report.overlaps, pairs: report.pairs }
}

/**
 * @typedef {object} Transition A part changing between two neighbouring samples.
 * @property {number} part
 * @property {number} lo The angle on the `loHit` side.
 * @property {number} hi
 * @property {boolean} loHit
 */

/**
 * The angle intervals over the prepared range where each part is hit: sampled at steps of no
 * more than the preparation's `stepDeg`, each change between two samples bisected to
 * {@link TILT_ANGLE_TOLERANCE_DEG} and reported at the midpoint of what is left.
 *
 * @param {TiltPreparation} preparation From {@link prepareTilt}.
 * The samples go to the worker in requests sized to hold it about {@link SWEEP_CHUNK_MS}, so checks
 * on the same preparation are answered while the sweep runs.
 *
 * @param {{ signal?: AbortSignal, onProgress?: (fraction: number) => void, now?: () => number }} [options]
 *   `onProgress` hears a fraction from 0 to 1 after each request to the kernel. `now` is the clock
 *   the requests are sized by, in ms.
 * @returns {Promise<TiltSweep>}
 * @throws {UserFacingError} `tilt/unknown-preparation`. Rejects with {@link TiltCancelledError}
 *   when aborted; no request is posted after that.
 */
export async function sweepTilt(preparation, options = {}) {
  const { signal, onProgress } = options
  const now = options.now ?? (() => performance.now())
  throwIfAborted(signal)
  const channel = createEvaluationChannel('tilt-sweep')
  const plan = sweepPlan(preparation)
  let step = plan.next()
  let chunk = SWEEP_FIRST_CHUNK
  while (!step.done) {
    const { anglesDeg, progress } = step.value
    /** @type {Set<number>[]} */
    const answers = []
    while (answers.length < anglesDeg.length) {
      const part = anglesDeg.slice(answers.length, answers.length + chunk)
      const started = now()
      const result = await ask(channel, { kind: 'tiltSample', id: preparation.id, anglesDeg: part }, 'tiltSample', { signal })
      const perAngleMs = (now() - started) / part.length
      for (const hits of result.hits ?? []) answers.push(new Set(hits))
      chunk = Math.max(1, Math.min(SWEEP_BATCH, Math.floor(SWEEP_CHUNK_MS / Math.max(perAngleMs, 0.01))))
      onProgress?.(progress)
      throwIfAborted(signal)
    }
    step = plan.next(answers)
  }
  onProgress?.(1)
  return step.value
}

/**
 * {@link sweepTilt} in this thread, with no worker (`TODO/FIND-ai-057`). Same samples, same
 * bisection, same answer; blocks until done.
 *
 * @param {TiltPreparation} preparation From {@link prepareTiltSync}.
 * @returns {TiltSweep}
 */
export function sweepTiltSync(preparation) {
  const plan = sweepPlan(preparation)
  let step = plan.next()
  while (!step.done) step = plan.next(sampleTiltHits(preparation.id, step.value.anglesDeg).map((hits) => new Set(hits)))
  return step.value
}

/**
 * One angle checked in this thread (`TODO/FIND-ai-057`), as {@link checkTiltAngle}.
 *
 * @param {TiltPreparation} preparation From {@link prepareTiltSync}.
 * @param {number} angleDeg Within the prepared range.
 * @returns {TiltCheck} Always `exact`: the overlap solids come with it.
 * @throws {UserFacingError} `tilt/out-of-range`.
 */
export function checkTiltAngleSync(preparation, angleDeg) {
  assertAngle(preparation, angleDeg)
  const { hits, report } = exactTiltCheck(preparation.id, angleDeg)
  return { angleDeg, mode: 'exact', hits: hitsOf(preparation, hits), overlaps: report.overlaps, pairs: report.pairs }
}

/** @param {{ id: string }} preparation */
export function releaseTiltSync(preparation) {
  releaseTiltPreparation(preparation.id)
}

/**
 * The sweep's algorithm, driver-agnostic: yields each batch of angles to sample and is sent back
 * the parts hit at each, then returns the sweep. {@link sweepTilt} drives it through the kernel
 * worker, {@link sweepTiltSync} in this thread.
 *
 * @param {TiltPreparation} preparation
 * @returns {Generator<{ anglesDeg: number[], progress: number }, TiltSweep, Set<number>[]>}
 */
function* sweepPlan(preparation) {
  const [fromDeg, toDeg] = preparation.rangeDeg
  const count = Math.max(1, Math.ceil((toDeg - fromDeg) / preparation.stepDeg - 1e-9))
  const stepDeg = (toDeg - fromDeg) / count
  const angles = Array.from({ length: count + 1 }, (_, i) => (i === count ? toDeg : fromDeg + i * stepDeg))
  const rounds = Math.max(0, Math.ceil(Math.log2(stepDeg / TILT_ANGLE_TOLERANCE_DEG)))
  const total = angles.length + rounds * SWEEP_BATCH
  let done = 0

  /** @type {Set<number>[]} */
  const states = []
  for (let start = 0; start < angles.length; start += SWEEP_BATCH) {
    const batch = angles.slice(start, start + SWEEP_BATCH)
    done += batch.length
    states.push(...(yield { anglesDeg: batch, progress: Math.min(done / total, 0.99) }))
  }

  // Every change between neighbours, per part, then bisected round by round in batches.
  /** @type {Transition[]} */
  const transitions = []
  const partCount = preparation.parts.length
  for (let part = 0; part < partCount; part += 1) {
    for (let i = 0; i + 1 < angles.length; i += 1) {
      const loHit = states[i].has(part)
      if (loHit !== states[i + 1].has(part)) transitions.push({ part, lo: angles[i], hi: angles[i + 1], loHit })
    }
  }
  for (let round = 0; ; round += 1) {
    const open = transitions.filter((transition) => transition.hi - transition.lo > TILT_ANGLE_TOLERANCE_DEG)
    if (open.length === 0) break
    for (let start = 0; start < open.length; start += SWEEP_BATCH) {
      const batch = open.slice(start, start + SWEEP_BATCH)
      const mids = batch.map((transition) => (transition.lo + transition.hi) / 2)
      done += Math.min(batch.length, SWEEP_BATCH)
      const answers = yield { anglesDeg: mids, progress: Math.min(done / total, 0.99) }
      batch.forEach((transition, k) => {
        if (answers[k].has(transition.part) === transition.loHit) transition.lo = mids[k]
        else transition.hi = mids[k]
      })
    }
    if (round > 64) break
  }

  const seated = seatedKeysOf(preparation)
  /** @type {TiltSweepPart[]} */
  const parts = []
  for (let part = 0; part < partCount; part += 1) {
    const changes = transitions.filter((transition) => transition.part === part)
    /** @type {TiltInterval[]} */
    const intervals = []
    let open = states[0].has(part) ? fromDeg : null
    for (const change of changes) {
      const at = (change.lo + change.hi) / 2
      if (!change.loHit) open = at
      else if (open !== null) {
        intervals.push({ fromDeg: open, toDeg: at })
        open = null
      }
    }
    if (open !== null) intervals.push({ fromDeg: open, toDeg })
    if (intervals.length === 0) continue
    const ref = preparation.parts[part]
    const isSeated = seated.has(partKey(ref))
    parts.push({
      ...ref,
      intervals: intervals.map((interval) => (isSeated && interval.fromDeg <= 0 && interval.toDeg >= 0 ? { ...interval, seated: /** @type {true} */ (true) } : interval)),
    })
  }
  return { rangeDeg: [fromDeg, toDeg], stepDeg, samples: angles.length, parts, seated: preparation.seated, notChecked: preparation.notChecked }
}

/**
 * Let the worker drop a preparation it no longer needs. Checking it afterwards is refused.
 *
 * @param {{ id: string }} preparation
 */
export function releaseTilt(preparation) {
  releaseChannel ??= createEvaluationChannel('tilt-release')
  void releaseChannel.request({ kind: 'tiltRelease', id: preparation.id }).catch(() => {})
}

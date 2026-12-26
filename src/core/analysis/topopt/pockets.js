// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A layout of straight cuts as features a person can edit (`TODO/FIND-core-155`,
 * `docs/decisions/3d-print-analysis.md`, "A lightened part as editable features"): the empty part of
 * `./cuts.js`'s outline is traced into pockets in **one sketch**, and the sketch is taken from the original by
 * one Subtract. The original keeps its history, and its kept faces, because nothing touches them.
 *
 * ## Two halves
 *
 * - {@link fitPockets} finds the outlines. It is `async`, takes a signal, yields between slices and needs no
 *   document, so it can run in a worker. Its `cut` is plain JSON.
 * - {@link pocketRecords} turns a `cut` into the records to append, with ids from the document they go to. The
 *   fit evaluates these very records, so what is measured is what lands.
 *
 * Neither writes to a document.
 *
 * A layout cut along two axes (`./columns.js`, `TODO/FIND-core-156`) has two outlines: a sketch and a Subtract each, the
 * second taken from what the first leaves.
 *
 * ## The fit
 *
 * The densities are smoothed over one cell and sampled eight to the cell. Where they are under a level is
 * empty. The level is bisected until the **evaluated body** has the volume asked for, because that is what the
 * layout was solved for and what a comparison at equal mass needs. The kept cells are solid at every level.
 *
 * A pocket comes in at {@link MIN_POCKET_MM2}, all at once, so the volume can step past the target (`TODO/FIND-core-170`):
 * by 0.6 % on a 60 mm block, by 2 % on a 30 mm one. Then the level goes on up from the last one that left too much, with
 * only the pockets there were at that one, which widen a little to make up the difference. The volume is not let further
 * off instead: a heavier part looks stronger than the mesh it is held to.
 *
 * ## It refuses, it does not repair
 *
 * A body that is not one closed solid, is in pieces, misses the volume or lost some of a kept face is refused
 * with a sentence. What it does **not** know is whether the part holds: simplifying an outline moves it by up to
 * {@link SIMPLIFY_CELLS} of a cell, and a thin rib feels that. Whoever lands the records must solve that body.
 *
 * Framework-free and worker-safe. World millimetres, and `plane` millimetres: the world's own coordinates along
 * the outline's two axes.
 *
 * @module core/analysis/topopt/pockets
 */

import modeling from '@jscad/modeling'

import { selfIntersects, signedAreaMm2 } from '../../../sketch/profile.js'
import { simplifyPoints } from '../../../sketch/simplify.js'
import { contoursOf } from '../../../sketch/trace.js'
import { createGroup, evaluate as evaluateRecords, toGeom3 } from '../../kernel/index.js'
import { triangleSoup } from '../../kernel/meshQuery.js'
import { CornerIdentity } from '../../kernel/watertight.js'
import { booleanRecord } from '../../operationRecords.js'
import { closedShellsOf, massPropertiesOf } from '../massProperties.js'
import { MIN_MEMBER_MM } from './filters.js'

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../../kernel/group.js').Group} Group */
/** @typedef {import('../../kernel/registry.js').OpRecord} OpRecord */
/** @typedef {import('../../document.js').WarpDocument} WarpDocument */
/** @typedef {import('../../operationRecords.js').RecordOperand} RecordOperand */
/** @typedef {import('./cuts.js').CutOutline} CutOutline */
/** @typedef {import('./cuts.js').CutAxis} CutAxis */
/** @typedef {[number, number]} Vec2Mm */

const AXES = /** @type {const} */ (['x', 'y', 'z'])
/** Samples a cell is split into, each way, before the outline is traced. */
const SAMPLES_PER_CELL = 8
/** The smoothing kernel's radius, in cells. */
const SMOOTH_CELLS = 1
/** Cells the field is carried past the body, so a cut that reaches a side runs out through it. */
const PAD_CELLS = 2
/** What a kept sample holds: over every level. */
const KEPT = 2
/** How far a simplified outline may be from the traced one, in cells. */
const SIMPLIFY_CELLS = 0.15
/** Outline points are rounded to this many a millimetre. */
const POINTS_PER_MM = 100
/** How far a cut runs past an open face, mm: no coplanar faces for the boolean. */
const OVERSHOOT_MM = 1
/** The smallest pocket worth a feature, mm²: two printable walls each way. */
const MIN_POCKET_MM2 = (2 * MIN_MEMBER_MM) ** 2
/** Samples a second cut stays further from what is kept, so that no two pockets end in one plane inside the body: the
 * boolean left open edges there (`core-152`). */
const SECOND_CUT_MARGIN = 1
/** The volume is met within this share of the target. */
const VOLUME_TOLERANCE = 0.002
/** Trials after the first at 0.5: the bracket is then 0.0002 wide. */
const MAX_BISECTIONS = 12
/** The levels searched, and the step to a nearby one when the boolean leaves a body open. */
const LEVELS = /** @type {const} */ ([0.02, 0.98])
const NEARBY_LEVEL = 0.004
const NEARBY_TRIES = 4
/** A triangle this near a plane lies on it, mm. */
const ON_PLANE_MM = 1e-4
/** A kept face's area may differ by this much: rounding, and no more, mm². */
const KEPT_AREA_MM2 = 1e-6

/**
 * An outline of the cut, in plane millimetres.
 *
 * @typedef {object} Pocket
 * @property {'solid' | 'hole'} role `solid` is cut away, as the sketch is the cutter; `hole` is material left inside one.
 * @property {Vec2Mm[]} pointsMm
 */

/**
 * What {@link pocketRecords} needs to write the features. Plain JSON.
 *
 * @typedef {object} PocketCut
 * @property {CutAxis} axis
 * @property {number} fromMm Where the cutter starts along the axis, world.
 * @property {number} toMm Where it ends.
 * @property {Pocket[]} pockets
 * @property {PocketCut} [then] The cut along a second axis, taken from what the first leaves (`TODO/FIND-core-156`).
 */

/**
 * A flat face that must come through whole: `keptFaces.js`'s `KeptPlane` is one. The **whole** plane is
 * measured, so do not name one that is kept only under a load's patch.
 *
 * @typedef {object} FlatFace
 * @property {0 | 1 | 2} axis
 * @property {1 | -1} sign The way it looks along the axis.
 * @property {number} atMm
 */

/**
 * @typedef {object} PocketProblem
 * @property {CutOutline} outline
 * @property {CutOutline} [thenOutline] The same layout's along a second axis (`./columns.js`): both are cut at one level.
 * @property {Geom3 | Group} original The body as drawn, in world millimetres.
 * @property {number} targetVolumeMm3 What is to be left of it.
 * @property {readonly FlatFace[]} keptFaces Compared with the original's; `[]` for none.
 * @property {readonly [number, number]} [keptLayersMm] How much stays under the pockets at the low and the high end of the
 *   axis: 0, the default, for an open end. The optimiser refuses a kept end today (`slabOfCut`), so its outlines go through.
 */

/**
 * @callback EvaluatePockets
 * @param {Geom3 | Group} original The body `target` names.
 * @param {readonly OpRecord[]} records From {@link pocketRecords}, for a body with the id {@link ORIGINAL_ID}.
 * @returns {Geom3 | Group} The last record's body.
 */

/**
 * @typedef {object} PocketOptions
 * @property {AbortSignal} [signal]
 * @property {number} [sliceMs] How often it yields to the event loop, default 100 ms. One boolean is not split.
 * @property {(progress: number) => void} [onProgress] 0 to 1.
 * @property {EvaluatePockets} [evaluate] Default: the kernel.
 */

/**
 * @typedef {object} PocketFit
 * @property {true} ok
 * @property {PocketCut} cut
 * @property {Geom3 | Group} geometry The evaluated body.
 * @property {number} volumeMm3 Its volume.
 * @property {number} level The density under which a column counts as empty.
 * @property {number} ownVolumeMm3 The volume at a level of about 0.5, the optimiser's own answer: far from
 *   `volumeMm3`, the outlines are not the layout that was solved.
 * @property {number} openTrials Trials whose boolean came out open, and were tried again at a level nearby.
 */

/**
 * - `empty`: there is nothing to cut, or no body under the outline.
 * - `cavity`: both ends are kept, so the pocket would be closed in.
 * - `open`: no closed solid at a level nor at the four nearest.
 * - `volume`: no level leaves the volume asked for.
 * - `pieces`: the part falls apart.
 * - `keptFace`: some of a kept face would go.
 * - `cancelled`: stopped by the signal.
 *
 * @typedef {'empty' | 'cavity' | 'open' | 'volume' | 'pieces' | 'keptFace' | 'cancelled'} PocketRefusalCode
 */

/** @typedef {{ ok: false, code: PocketRefusalCode, reason: string, cancelled?: true }} PocketRefusal */

/** The id a trial's records know the original by. */
const ORIGINAL_ID = 'original'
/** @type {RecordOperand} */
const ORIGINAL = { id: ORIGINAL_ID, terminal: ORIGINAL_ID, name: ORIGINAL_ID, ref: ORIGINAL_ID }
/**
 * What the record builders ask of a document, for a trial that has none: ids that differ, and names as they are. A Subtract
 * of whole bodies asks it nothing else (`consumesOf`).
 */
const trialDocument = () => {
  let count = 0
  return /** @type {WarpDocument} */ (/** @type {unknown} */ ({ nextId: (/** @type {string} */ prefix) => `${prefix}-${++count}`, nextName: (/** @type {string} */ label) => label }))
}

/** @param {PocketRefusalCode} code @param {string} reason @returns {PocketRefusal} */
const refuse = (code, reason) => ({ ok: false, code, reason })
/** @returns {PocketRefusal} */
const cancelled = () => ({ ok: false, code: 'cancelled', cancelled: true, reason: 'The fit was cancelled before it finished.' })
/** @returns {Promise<void>} */
const yieldToEventLoop = () => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * Fit pockets to a layout of straight cuts.
 *
 * @param {PocketProblem} problem
 * @param {PocketOptions} [options]
 * @returns {Promise<PocketFit | PocketRefusal>}
 * @throws {Error} When a kept face is not on the original: the caller's mistake, which would otherwise pass every check.
 */
export async function fitPockets(problem, options = {}) {
  const { outline, original, targetVolumeMm3, keptFaces, keptLayersMm = [0, 0] } = problem
  const { signal, sliceMs = 100, onProgress, evaluate = evaluateInKernel } = options
  if (signal?.aborted === true) return cancelled()
  let sliceStart = performance.now()
  /** Lets a cancel in when a slice is over; true when there was one. */
  const stopped = async () => {
    if (signal !== undefined && performance.now() - sliceStart >= sliceMs) {
      await yieldToEventLoop()
      sliceStart = performance.now()
    }
    return signal?.aborted === true
  }

  const { thenOutline } = problem
  const { axis } = outline
  if (keptLayersMm[0] > 0 && keptLayersMm[1] > 0) return refuse('cavity', `Both ends of a cut along ${axis} are kept, so it would be a closed cavity. Cut along another axis, or keep fewer faces.`)
  if (!outline.inside.includes(1)) return refuse('empty', 'The layout has no body under it, so there is nothing to cut.')
  if (!(targetVolumeMm3 > 0)) return refuse('volume', `The volume to leave must be more than 0 mm³; got ${targetVolumeMm3}.`)
  const whole = massPropertiesOf(original)
  if (!whole.ok) return refuse('open', `The original is not a closed solid, so nothing can be cut from it: ${whole.reason}`)
  const facesBefore = keptFaces.map((face) => {
    const areaMm2 = flatAreaMm2(original, face)
    if (!(areaMm2 > 0)) throw new Error(`fitPockets: the original has no flat face at ${AXES[face.axis]} = ${face.atMm}`)
    return areaMm2
  })

  const field = await smoothField(outline, stopped)
  if (field === null) return cancelled()
  const thenField = thenOutline === undefined ? undefined : await smoothField(thenOutline, stopped, SECOND_CUT_MARGIN)
  if (thenField === null) return cancelled()
  const [lowMm, highMm] = extentMm(original, /** @type {0 | 1 | 2} */ (AXES.indexOf(axis)))
  const fromMm = keptLayersMm[0] > 0 ? lowMm + keptLayersMm[0] : lowMm - OVERSHOOT_MM
  const toMm = keptLayersMm[1] > 0 ? highMm - keptLayersMm[1] : highMm + OVERSHOOT_MM
  const thenExtentMm = thenOutline === undefined ? [0, 0] : extentMm(original, /** @type {0 | 1 | 2} */ (AXES.indexOf(thenOutline.axis)))
  const goesThrough = keptLayersMm[0] <= 0 && keptLayersMm[1] <= 0

  /**
   * The body at one level, or why it is not a closed solid.
   * @param {number} level
   * @param {number} [thenLevel] The second outline's, when it is another.
   * @param {number} [since] Only the pockets there are at this level.
   * @returns {{ level: number, cut: PocketCut, geometry: Geom3 | Group, volumeMm3: number } | { open: string }}
   */
  const bodyAt = (level, thenLevel = level, since = undefined) => {
    const traced = pocketsAt(field, level, since)
    /** @type {PocketCut} */
    const cut = { axis, fromMm, toMm, pockets: goesThrough ? withoutCrumbs(outline, traced) : traced }
    if (thenOutline !== undefined && thenField !== undefined) {
      const second = withoutCrumbs(thenOutline, pocketsAt(thenField, thenLevel, since))
      if (second.length > 0) {
        const [thenLowMm, thenHighMm] = thenExtentMm
        const then = { axis: thenOutline.axis, fromMm: thenLowMm - OVERSHOOT_MM, toMm: thenHighMm + OVERSHOOT_MM, pockets: second }
        if (cut.pockets.length > 0) cut.then = then
        else Object.assign(cut, then)
      }
    }
    if (cut.pockets.length === 0) return { level, cut, geometry: original, volumeMm3: whole.volumeMm3 }
    let geometry
    try {
      geometry = evaluate(original, pocketRecords(trialDocument(), ORIGINAL, cut))
    } catch (error) {
      return { open: error instanceof Error ? error.message : String(error) }
    }
    // Nothing left is a volume like any other: the level was too high.
    if (geometries.geom3.toPolygons(toGeom3(geometry)).length === 0) return { level, cut, geometry, volumeMm3: 0 }
    const mass = massPropertiesOf(geometry)
    return mass.ok ? { level, cut, geometry, volumeMm3: mass.volumeMm3 } : { open: mass.reason }
  }

  let openTrials = 0
  let trials = 0
  // A higher level counts more of the field as empty, and leaves less.
  /** @type {[number, number]} */
  let [low, high] = [...LEVELS]
  let level = 0.5
  let ownVolumeMm3 = 0
  let cutAnything = false
  let nearestMm3 = Infinity
  // A small pocket that comes or goes makes the volume step, perhaps over the target. With two outlines there is a way
  // round it: one stays at the level that leaves a little too much, and the other is cut deeper; then the other way about.
  // Last, and at once with one outline, no more pockets are let in after that level.
  /** @type {(0 | 1 | 'pockets')[]} What is still to be held. */
  const toHold = thenOutline === undefined ? ['pockets'] : [0, 1, 'pockets']
  /** @type {0 | 1 | 'pockets' | undefined} */
  let holding
  let heldLevel = 0
  /** The body with the level at `at`, for what is still being searched. @param {number} at */
  const tryAt = (at) => {
    const found = bodyAt(holding === 0 ? heldLevel : at, holding === 1 ? heldLevel : at, holding === 'pockets' ? heldLevel : undefined)
    return 'open' in found ? found : { ...found, level: at }
  }
  for (;;) {
    let found = tryAt(level)
    for (let nearby = 1; 'open' in found; nearby++) {
      openTrials += 1
      if (nearby > NEARBY_TRIES) return refuse('open', `The pockets do not leave one closed solid: ${found.open}`)
      if (await stopped()) return cancelled()
      found = tryAt(level + NEARBY_LEVEL * nearby)
    }
    if (trials === 0 && holding === undefined) ownVolumeMm3 = found.volumeMm3
    cutAnything ||= found.cut.pockets.length > 0
    if (Math.abs(found.volumeMm3 - targetVolumeMm3) < Math.abs(nearestMm3 - targetVolumeMm3)) nearestMm3 = found.volumeMm3
    if (cutAnything && Math.abs(found.volumeMm3 / targetVolumeMm3 - 1) <= VOLUME_TOLERANCE) {
      const pieces = piecesOf(found.geometry)
      if (pieces !== 1) return refuse('pieces', `Cut to the volume asked for, the part falls into ${pieces} separate pieces. Leave more of it, or cut along another axis.`)
      for (const [i, face] of keptFaces.entries()) {
        const areaMm2 = flatAreaMm2(found.geometry, face)
        if (Math.abs(areaMm2 - facesBefore[i]) > KEPT_AREA_MM2) {
          return refuse('keptFace', `The kept face at ${AXES[face.axis]} = ${face.atMm.toFixed(2)} mm would not come through whole: ${facesBefore[i].toFixed(3)} mm² as drawn, ${areaMm2.toFixed(3)} mm² with the pockets.`)
        }
      }
      onProgress?.(1)
      return { ok: true, cut: found.cut, geometry: found.geometry, volumeMm3: found.volumeMm3, level: found.level, ownVolumeMm3, openTrials }
    }
    if (trials === MAX_BISECTIONS) {
      if (toHold.length === 0) break
      if (holding === undefined) heldLevel = low
      holding = toHold.shift()
      low = heldLevel
      high = LEVELS[1]
      level = (low + high) / 2
      trials = 1
      if (await stopped()) return cancelled()
      continue
    }
    trials += 1
    if (holding === undefined) onProgress?.(trials / (MAX_BISECTIONS + 1))
    if (found.volumeMm3 > targetVolumeMm3) low = found.level
    else high = found.level
    level = (low + high) / 2
    if (await stopped()) return cancelled()
  }
  if (!cutAnything) return refuse('empty', 'The layout has nothing to cut: no part of it is empty over an area worth a pocket.')
  return refuse('volume', `No outline of this layout leaves ${targetVolumeMm3.toFixed(0)} mm³ of material: the nearest leaves ${nearestMm3.toFixed(0)} mm³.`)
}

/**
 * The features of a fitted cut: a sketch of the pockets, its turn when the cut is not along Z, and a Subtract.
 *
 * @param {WarpDocument} document Gives the ids and the Subtract's name. Nothing is written to it.
 * @param {RecordOperand} operand The original.
 * @param {PocketCut} cut
 * @param {boolean} [second] It is the second of two, so its sketch says which way it cuts.
 * @returns {OpRecord[]} In order; append them as one transaction.
 */
export function pocketRecords(document, operand, cut, second = false) {
  const { axis, fromMm, toMm, pockets, then } = cut
  const sketchId = document.nextId('sketch')
  // A sketch is drawn on local (x, y) and extruded along +z. Its points are the plane's own coordinates, so the turn is about
  // the world's origin: about x for a cut along y, (x, y, z) → (x, −z, y); then about z too for one along x, (x, y, z) → (z, x, y).
  const startMm = axis === 'y' ? -toMm : fromMm
  const name = second || then !== undefined ? `Pockets along ${axis.toUpperCase()}` : 'Pockets'
  /** @type {OpRecord[]} */
  const records = [
    {
      id: sketchId,
      op: 'primitive.sketch',
      name,
      params: {
        center: [0, 0, startMm],
        slices: [{ id: 's1', zMm: 0, profiles: pockets.map(({ role, pointsMm }, i) => ({ id: `p${i + 1}`, kind: 'polyline', role, closed: true, pointsMm })) }],
        extrusion: { method: 'linear', heightMm: toMm - fromMm, twistDeg: 0, twistSteps: 1 },
      },
    },
  ]
  let cutterId = sketchId
  if (axis !== 'z') {
    cutterId = document.nextId(`${sketchId}-turn`)
    const angles = axis === 'y' ? [90, 0, 0] : [90, 0, 90]
    records.push({ id: cutterId, op: 'transform.rotate', target: sketchId, supersedes: sketchId, params: { angles, center: [0, 0, 0], rotation: angles } })
  }
  records.push(booleanRecord(document, 'boolean.subtract', [operand, { id: sketchId, terminal: cutterId, name, ref: cutterId }]))
  if (then === undefined) return records
  const cutOnce = /** @type {string} */ (records[records.length - 1].id)
  return [...records, ...pocketRecords(document, { id: cutOnce, terminal: cutOnce, name: operand.name, ref: cutOnce }, then, true)]
}

/** @type {EvaluatePockets} */
function evaluateInKernel(original, records) {
  const { byId } = evaluateRecords(/** @type {OpRecord[]} */ (records), { initial: { byId: new Map([[ORIGINAL_ID, original]]), group: createGroup('') } })
  return /** @type {Geom3 | Group} */ (byId.get(/** @type {string} */ (records[records.length - 1].id)))
}

// ---- the field ---------------------------------------------------------------------------------

/**
 * @typedef {object} SmoothField
 * @property {Float64Array} value Row by row, the plane's first axis fastest; {@link KEPT} where the layout is kept.
 * @property {number} width
 * @property {number} height
 * @property {number} stepMm
 * @property {Vec2Mm} originMm The low corner of the first sample.
 * @property {number} cellSizeMm
 */

/**
 * The densities smoothed and finely sampled, on the plane padded by {@link PAD_CELLS} whose cells repeat the
 * nearest one inside: a cut that reaches a side runs out through it, and a kept side stays solid to the edge.
 *
 * @param {CutOutline} outline
 * @param {() => Promise<boolean>} stopped
 * @param {number} [margin] Samples kept solid beside a kept cell, as well as the cell.
 * @returns {Promise<SmoothField | null>} `null` when stopped.
 */
async function smoothField(outline, stopped, margin = 0) {
  const { dims, density, kept, inside, cellSizeMm } = outline
  /** @type {number[]} */
  const known = []
  for (let c = 0; c < inside.length; c++) if (inside[c] === 1) known.push(c % dims[0], Math.floor(c / dims[0]))
  const across = dims[0] + 2 * PAD_CELLS
  const up = dims[1] + 2 * PAD_CELLS
  const cellValue = new Float64Array(across * up)
  const cellKept = new Uint8Array(across * up)
  for (let j = 0; j < up; j++) {
    if (await stopped()) return null
    for (let i = 0; i < across; i++) {
      const u = i - PAD_CELLS
      const v = j - PAD_CELLS
      let from = u >= 0 && v >= 0 && u < dims[0] && v < dims[1] ? u + dims[0] * v : -1
      if (from < 0 || inside[from] === 0) {
        let nearest = Infinity
        for (let k = 0; k < known.length; k += 2) {
          const d = (known[k] - u) ** 2 + (known[k + 1] - v) ** 2
          if (d < nearest) {
            nearest = d
            from = known[k] + dims[0] * known[k + 1]
          }
        }
      }
      cellValue[i + across * j] = density[from]
      cellKept[i + across * j] = kept[from]
    }
  }

  // A cone-weighted mean over the radius, of the cells as they are.
  const reach = Math.round(SMOOTH_CELLS * SAMPLES_PER_CELL)
  /** @type {number[]} */
  const cone = []
  let total = 0
  for (let dj = -reach; dj <= reach; dj++) {
    for (let di = -reach; di <= reach; di++) {
      const weight = reach + 0.5 - Math.hypot(di, dj)
      if (weight <= 0) continue
      cone.push(di, dj, weight)
      total += weight
    }
  }
  const width = across * SAMPLES_PER_CELL
  const height = up * SAMPLES_PER_CELL
  const cellAt = (/** @type {number} */ x, /** @type {number} */ y) => {
    const i = Math.min(across - 1, Math.max(0, Math.floor(x / SAMPLES_PER_CELL)))
    const j = Math.min(up - 1, Math.max(0, Math.floor(y / SAMPLES_PER_CELL)))
    return i + across * j
  }
  const nearKept = (/** @type {number} */ x, /** @type {number} */ y) => cellKept[cellAt(x - margin, y)] === 1 || cellKept[cellAt(x + margin, y)] === 1 || cellKept[cellAt(x, y - margin)] === 1 || cellKept[cellAt(x, y + margin)] === 1
  const value = new Float64Array(width * height)
  for (let y = 0; y < height; y++) {
    if (await stopped()) return null
    for (let x = 0; x < width; x++) {
      if (cellKept[cellAt(x, y)] === 1 || (margin > 0 && nearKept(x, y))) {
        value[x + width * y] = KEPT
        continue
      }
      let sum = 0
      for (let k = 0; k < cone.length; k += 3) sum += cone[k + 2] * cellValue[cellAt(x + cone[k], y + cone[k + 1])]
      value[x + width * y] = sum / total
    }
  }
  const padMm = PAD_CELLS * cellSizeMm
  return { value, width, height, stepMm: cellSizeMm / SAMPLES_PER_CELL, originMm: [outline.originMm[0] - padMm, outline.originMm[1] - padMm], cellSizeMm }
}

// ---- the outlines ------------------------------------------------------------------------------

/**
 * @typedef {object} Ring
 * @property {Vec2Mm[]} ring In samples, not mm.
 * @property {number} areaMm2 Under 0 for a pocket, over 0 for the material standing inside one.
 * @property {Vec2Mm} within The centre of an empty sample beside the ring: inside it, when it is a pocket's.
 */

/**
 * The rings round the field where it is under a level, those worth a pocket.
 *
 * @param {SmoothField} field
 * @param {number} level
 * @returns {Ring[]}
 */
function ringsAt(field, level) {
  const { value, width, height, stepMm } = field
  const empty = Uint8Array.from(value, (density) => (density < level ? 1 : 0))
  // Each point is half way between a sample that is in and one that is out. Slid to where the level is between them, the
  // volume follows the level smoothly; left there, a straight side moves an eighth of a cell at once, and steps over the target.
  // Beside a kept cell it stays: half way is that cell's own edge.
  const at = (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= width || y >= height ? NaN : value[x + width * y])
  const slid = (/** @type {number} */ before, /** @type {number} */ after) => {
    if (before === KEPT || after === KEPT) return 0
    const share = (level - before) / (after - before)
    return Number.isFinite(share) ? share - 0.5 : 0
  }
  const onLevel = (/** @type {Vec2Mm} */ [x, y]) =>
    /** @type {Vec2Mm} */ (Number.isInteger(x) ? [x + slid(at(x - 1, y - 0.5), at(x, y - 0.5)), y] : [x, y + slid(at(x - 0.5, y - 1), at(x - 0.5, y))])
  const emptyBeside = (/** @type {Vec2Mm} */ [x, y]) =>
    /** @type {Vec2Mm} */ (Number.isInteger(x) ? [at(x - 1, y - 0.5) < level ? x - 0.5 : x + 0.5, y] : [x, at(x - 0.5, y - 1) < level ? y - 0.5 : y + 0.5])
  /** @type {Ring[]} */
  const rings = []
  for (const traced of contoursOf(empty, width, height)) {
    const ring = traced.map(onLevel)
    // `contoursOf` walks round what is set one way, and round a gap in it the other.
    const areaMm2 = signedAreaMm2(ring) * stepMm ** 2
    if (Math.abs(areaMm2) >= MIN_POCKET_MM2) rings.push({ ring, areaMm2, within: emptyBeside(traced[0]) })
  }
  return rings
}

/**
 * The outlines of the field where it is under a level: a pocket, or the material standing inside one.
 *
 * @param {SmoothField} field
 * @param {number} level
 * @param {number} [since] A lower level: a pocket there was none of at that one is left out, with what is in it.
 * @returns {Pocket[]}
 */
function pocketsAt(field, level, since) {
  const { stepMm, originMm, cellSizeMm } = field
  const rings = ringsAt(field, level)
  // What is empty at a level is empty at a higher one, so a pocket that was there holds all of what it was.
  const before = since === undefined ? undefined : ringsAt(field, since).filter(({ areaMm2 }) => areaMm2 < 0)
  const fresh = before === undefined ? [] : rings.filter(({ ring, areaMm2 }) => areaMm2 < 0 && !before.some(({ within }) => holds(ring, within)))
  /** @type {Pocket[]} */
  const pockets = []
  for (const one of rings) {
    if (fresh.includes(one) || fresh.some(({ ring }) => holds(ring, one.ring[0]))) continue
    const pointsMm = simplified(one.ring.map(([x, y]) => [originMm[0] + x * stepMm, originMm[1] + y * stepMm]), SIMPLIFY_CELLS * cellSizeMm)
    if (pointsMm !== null) pockets.push({ role: one.areaMm2 < 0 ? 'solid' : 'hole', pointsMm })
  }
  return pockets
}

/**
 * A ring with few enough points to edit, on the rounding grid, that does not cross itself: a tolerance that makes it
 * cross is halved. The traced ring never crosses, so this ends. One that rounding alone makes cross is left to the
 * kernel, which refuses it.
 *
 * @param {Vec2Mm[]} ringMm
 * @param {number} toleranceMm
 * @returns {Vec2Mm[] | null} `null` when nothing with an area is left.
 */
function simplified(ringMm, toleranceMm) {
  for (let tolerance = toleranceMm; ; tolerance /= 2) {
    const points = simplifyPoints(ringMm, tolerance, true)
    if (points === null) return null
    const pointsMm = points.map(([x, y]) => /** @type {Vec2Mm} */ ([Math.round(x * POINTS_PER_MM) / POINTS_PER_MM, Math.round(y * POINTS_PER_MM) / POINTS_PER_MM]))
    if (tolerance < 1e-3 || !selfIntersects({ id: 'ring', kind: 'polyline', role: 'solid', closed: true, pointsMm })) return pointsMm
  }
}

/**
 * The pockets without the material that would stand free in one: joined to nothing, it carries nothing. An island
 * holding a kept column stays, and the body is then refused for being in pieces. A pocket inside a dropped island goes
 * with it. Only for a cut that goes right through: an island in a blind pocket stands on its floor.
 *
 * @param {CutOutline} outline
 * @param {Pocket[]} pockets
 * @returns {Pocket[]}
 */
function withoutCrumbs(outline, pockets) {
  const { kept, dims, originMm, cellSizeMm } = outline
  const crumbs = pockets.filter(({ role, pointsMm }) => {
    if (role === 'solid') return false
    for (let c = 0; c < kept.length; c++) {
      if (kept[c] === 1 && holds(pointsMm, [originMm[0] + ((c % dims[0]) + 0.5) * cellSizeMm, originMm[1] + (Math.floor(c / dims[0]) + 0.5) * cellSizeMm])) return false
    }
    return true
  })
  return pockets.filter((pocket) => !crumbs.includes(pocket) && !crumbs.some((crumb) => holds(crumb.pointsMm, pocket.pointsMm[0])))
}

/** Whether a ring goes round a point. @param {Vec2Mm[]} ring @param {Vec2Mm} point */
function holds(ring, [x, y]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

// ---- the body ----------------------------------------------------------------------------------

/** The closed shells of a body already known to have them. @param {Geom3 | Group} geometry @returns {Geom3[]} */
function shellsOf(geometry) {
  const closed = closedShellsOf(geometry)
  if (!closed.ok) throw new Error(closed.reason)
  return closed.shells
}

/** Where a body starts and ends along an axis. @param {Geom3 | Group} geometry @param {0 | 1 | 2} axis @returns {[number, number]} */
function extentMm(geometry, axis) {
  let low = Infinity
  let high = -Infinity
  for (const shell of shellsOf(geometry)) {
    const [min, max] = measurements.measureBoundingBox(shell)
    low = Math.min(low, min[axis])
    high = Math.max(high, max[axis])
  }
  return [low, high]
}

/** The area of a body's surface on a plane, looking one way. @param {Geom3 | Group} geometry @param {FlatFace} face */
function flatAreaMm2(geometry, { axis, sign, atMm }) {
  let areaMm2 = 0
  for (const shell of shellsOf(geometry)) {
    const { count, positions, normals, areas } = triangleSoup(shell)
    for (let t = 0; t < count; t++) {
      if (normals[3 * t + axis] * sign <= 0) continue
      const o = 9 * t + axis
      if (Math.abs(positions[o] - atMm) < ON_PLANE_MM && Math.abs(positions[o + 3] - atMm) < ON_PLANE_MM && Math.abs(positions[o + 6] - atMm) < ON_PLANE_MM) areaMm2 += areas[t]
    }
  }
  return areaMm2
}

/**
 * How many separate solids a closed body is. Joined means sharing an edge: two that touch at a corner are two. The wall of
 * a hollow inside a solid is a surface of its own, but encloses nothing, so it is not counted.
 *
 * @param {Geom3 | Group} geometry
 * @returns {number}
 */
function piecesOf(geometry) {
  let pieces = 0
  for (const shell of shellsOf(geometry)) {
    const polygons = geometries.geom3.toPolygons(shell)
    const identity = new CornerIdentity(measurements.measureEpsilon(shell))
    const ids = polygons.map((polygon) => polygon.vertices.map((vertex) => identity.idOf(vertex)))
    const parent = Int32Array.from(polygons, (_, i) => i)
    /** @param {number} i */
    const rootOf = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]]
      return i
    }
    /** @type {Map<number, number>} An edge to the first polygon on it. */
    const first = new Map()
    for (const [i, corners] of ids.entries()) {
      for (const [k, a] of corners.entries()) {
        const b = corners[(k + 1) % corners.length]
        if (a === b) continue
        const edge = Math.min(a, b) * identity.size + Math.max(a, b)
        const other = first.get(edge)
        if (other === undefined) first.set(edge, i)
        else parent[rootOf(i)] = rootOf(other)
      }
    }
    // Six times each surface's volume, from one corner of the body so that the sums stay small.
    const [ox, oy, oz] = polygons[0].vertices[0]
    const volumes = new Map()
    for (const [i, { vertices }] of polygons.entries()) {
      const [ax, ay, az] = [vertices[0][0] - ox, vertices[0][1] - oy, vertices[0][2] - oz]
      let sum = 0
      for (let k = 1; k + 1 < vertices.length; k++) {
        const [bx, by, bz] = [vertices[k][0] - ox, vertices[k][1] - oy, vertices[k][2] - oz]
        const [cx, cy, cz] = [vertices[k + 1][0] - ox, vertices[k + 1][1] - oy, vertices[k + 1][2] - oz]
        sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
      }
      volumes.set(rootOf(i), (volumes.get(rootOf(i)) ?? 0) + sum)
    }
    for (const volume of volumes.values()) if (volume > 0) pieces += 1
  }
  return pieces
}

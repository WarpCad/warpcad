// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The interactive **Mesh** operation's command record (TODO/ui-058): two gears the user placed
 * wherever they landed, and the one record that moves the second onto the first's mesh
 * position — centre distance, tooth phase and all — built from the two gears' **records**,
 * never from their meshes.
 *
 * `./mesh.js` (core-044, -046, -047) does the gear arithmetic and is called, not changed. This
 * module is the bridge from a document to it: where each gear is ({@link readMeshGear}), what
 * the pair would do ({@link planMesh}), and the record that does it ({@link meshRecord}).
 * Framework-free: no Vue, no DOM, no three.js, no `@jscad/modeling`.
 *
 * ## Where a gear is, from its records
 *
 * A gear's {@link import('./mesh.js').MeshFrame} is read by walking records, the way the fold
 * builds the solid, and never by measuring it:
 *
 * 1. **The gear's own layout.** A lone `gear.spur` / `gear.ring` / `gear.rack` is built axis
 *    +Z, centred on the origin, mid-thickness at Z = 0, tooth 0 on +X (a rack: running +X,
 *    teeth +Y, the middle of its pitch line on the origin) — the layout `./mesh.js`'s phase 0
 *    names. A **named part of a gear set** (`gear.pair`'s `drive`/`pinion`, `gear.planetary`'s
 *    `sun`/`planet-N`/`ring`) is found by expanding the set's recipe and walking back from the
 *    part's record along `target` to its `gear.*` record, through the recipe's own turns and
 *    moves.
 * 2. **The body's lineage.** Every record after the creation record must be a rigid move the
 *    walk knows (`transform.translate`, `transform.rotate` — the Library drop, the gizmo, a
 *    typed field, an earlier Mesh) or touch nothing about where it is (`style.*`, a part's
 *    hidden flag or name). Anything else — a Snap or Align link, a resize, a mirror — makes the
 *    position something only the kernel knows, and the gear is refused by name rather than
 *    guessed at.
 * 3. **The pitch plane.** The gear's axis must lie along X, Y or Z (one of
 *    {@link PITCH_PLANE_BASIS}'s normals, either way up); a gear tilted off them is refused.
 *    The phase is the bearing of its tooth 0 in that plane's `u, v` basis.
 *
 * **Upside down.** A gear whose axis points down its plane's normal is the same gear seen from
 * the other face. A straight gear, ring or rack is symmetric under that turn, so it is the
 * upright gear at the same phase (a rack: half a turn round, since its teeth now point the other
 * way). A helical gear turned over keeps its hand, but its bottom face is now what was its top,
 * so its phase there is the bearing **less its whole twist**; a herringbone turned over is the
 * opposite-hand herringbone. That is what {@link readMeshGear} hands to `./mesh.js`.
 *
 * ## One record
 *
 * The move is rigid and in the pitch plane: a turn of `rotateDeg` about the moving gear's axis
 * and a slide to the new centre. Both are **one `transform.rotate`** about the single point
 * that turn-then-slide pivots on (any plane rotation followed by a translation is a rotation
 * about some point), or one `transform.translate` when there is no turn. So Mesh is one record,
 * one undo step, read by every existing consumer of a transform record unchanged — the gizmo,
 * the Inspector's carried `rotation`, a later Mesh. `params.meshedTo` (the anchor's lineage root,
 * and `meshedToPart` / `meshedPart` when a part is addressed) is the one flag that makes the
 * History row read `Mesh <moving> to <anchor>`; nothing evaluates it, as with `alignedTo`.
 *
 * There is no lock: the record is a baked move, so dragging the gear afterwards un-meshes it.
 *
 * @module core/gear/meshOperation
 */

import { pair } from '../kernel/recipes/gear.pair.js'
import { planetary } from '../kernel/recipes/gear.planetary.js'
import { RACK_PARAMS } from '../kernel/recipes/gear.rack.js'
import { RING_PARAMS } from '../kernel/recipes/gear.ring.js'
import { SPUR_PARAMS } from '../kernel/recipes/gear.spur.js'
import { currentParamsRecordOf } from '../paramEdit.js'
import { composeDeg, matrixFromDeg } from '../rotation.js'
import { resolveGearAliases } from './aliases.js'
import { gearDimensions } from './dimensions.js'
import { helixTwistRad } from './helix.js'
import { ringGearDimensions } from './internal.js'
import { PITCH_PLANE_BASIS, centerDistanceMm, compatibility, gearRatio, meshPlacement } from './mesh.js'

/** @typedef {import('../document.js').WarpDocument} WarpDocument */
/** @typedef {import('../kernel/registry.js').OpRecord} OpRecord */
/** @typedef {import('./mesh.js').MeshGear} MeshGear */
/** @typedef {import('./mesh.js').MeshReason} MeshReason */
/** @typedef {import('./mesh.js').PitchPlane} PitchPlane */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {number[]} Mat3 Row-major, nine numbers (`../rotation.js`'s). */

/** What a disabled Mesh button says when hovered or long-pressed. */
export const MESH_DISABLED_HINT = 'Select two gears'

const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI
/** An axis this close to a plane's normal (cosine) lies along it. */
const AXIS_TOLERANCE = 1e-6
/** A turn smaller than this (degrees) is no turn: it moves a tooth tip by well under a micron. */
const TURN_EPSILON_DEG = 1e-6
/** A move shorter than this (mm) is no move. */
const MOVE_EPSILON_MM = 1e-6

/**
 * The gears Mesh places on their own: the op, the `./mesh.js` kind, and the params of its record
 * that meshing reads (a bore, a hub or a groove never moves a centre or a phase).
 */
const SINGLE_GEARS = Object.freeze({
  'gear.spur': Object.freeze({
    kind: /** @type {const} */ ('external'),
    canonical: SPUR_PARAMS,
    meshParams: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'profileShift', 'clearanceMm', 'backlashMm', 'helixAngleDeg', 'handedness', 'herringbone', 'thicknessMm']),
  }),
  'gear.ring': Object.freeze({
    kind: /** @type {const} */ ('internal'),
    canonical: RING_PARAMS,
    meshParams: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'helixAngleDeg', 'handedness', 'herringbone', 'thicknessMm', 'rimThicknessMm']),
  }),
  'gear.rack': Object.freeze({
    kind: /** @type {const} */ ('rack'),
    canonical: RACK_PARAMS,
    meshParams: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'heightMm', 'thicknessMm']),
  }),
})

/** Gear sets whose named parts are gears Mesh can place: their recipes, expanded here. */
const GEAR_SETS = Object.freeze({ 'gear.pair': pair, 'gear.planetary': planetary })

/** Gears Mesh does not place yet, and what to use instead (`ui-058`'s report lists why). */
const NOT_YET = Object.freeze({
  'gear.bevel': 'a bevel gear — Mesh places spur, helical, ring and rack gears; for two meshed bevel gears use the Library’s Bevel pair',
  'gear.bevelPair': 'a bevel pair — its two gears are meshed already; Mesh places spur, helical, ring and rack gears',
  'gear.worm': 'a worm — Mesh places gears on parallel shafts; for a worm and its wheel use the Library’s Worm pair',
  'gear.wormWheel': 'a worm wheel — Mesh places gears on parallel shafts; for a worm and its wheel use the Library’s Worm pair',
  'gear.wormPair': 'a worm pair — its worm and wheel are meshed already; Mesh places gears on parallel shafts',
})

/** Records in a lineage that change nothing about where the body is. */
const POSE_NEUTRAL = new Set(['group.setPartHidden', 'group.renamePart'])

/**
 * Is this a gear's op — the cheap test the toolbar gates on (a `gear.*` composite)?
 *
 * @param {unknown} op
 * @returns {boolean}
 */
export function isGearOp(op) {
  return typeof op === 'string' && op.startsWith('gear.')
}

/**
 * One selected gear, as the toolbar hands it over.
 *
 * @typedef {object} MeshOperand
 * @property {string} rootId The body's lineage root.
 * @property {string | null} [partName] The addressed part, or none for the whole body.
 * @property {string} [label] What the UI calls it (`Gear pair 1 › pinion`); defaults to the id.
 */

/**
 * @typedef {object} MeshGearRead
 * @property {true} ok
 * @property {string} label
 * @property {string} rootId
 * @property {string | null} partName
 * @property {string} op The gear's own op (`gear.spur`, …), the part's inside a set.
 * @property {MeshGear & { frame: Required<import('./mesh.js').MeshFrame> }} gear What `./mesh.js` is given.
 * @property {Vec3} axis The pitch plane's normal, world.
 * @property {boolean} flipped The gear's own axis points down that normal.
 */

/**
 * @typedef {object} MeshGearRefusal
 * @property {false} ok
 * @property {string} label
 * @property {string} rootId
 * @property {string | null} partName
 * @property {string} message One sentence the popover shows as-is.
 */

/** @typedef {MeshGearRead | MeshGearRefusal} MeshGearReading */

/**
 * A rigid placement `p ↦ R·p + t`.
 *
 * @typedef {{ R: Mat3, t: Vec3 }} Pose
 */

/** @returns {Pose} */
const identity = () => ({ R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] })

/**
 * @param {Mat3} m
 * @param {readonly number[]} p
 * @returns {Vec3}
 */
const apply = (m, p) => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
  m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
  m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
]

/**
 * `left · right`.
 *
 * @param {Mat3} a
 * @param {Mat3} b
 * @returns {Mat3}
 */
function multiply(a, b) {
  /** @type {Mat3} */
  const out = []
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      out.push(a[row * 3] * b[col] + a[row * 3 + 1] * b[3 + col] + a[row * 3 + 2] * b[6 + col])
    }
  }
  return out
}

/** @param {readonly number[]} p @param {readonly number[]} q */
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]

/** @param {unknown} value @returns {value is Vec3} */
const isVec3 = (value) => Array.isArray(value) && value.length === 3 && value.every((x) => typeof x === 'number' && Number.isFinite(x))

/**
 * The pose after one record, or `null` when the record moves the body in a way only the kernel
 * knows (module doc, step 2). `transform.translate` adds its vector; `transform.rotate` turns
 * about its `center` by its X-then-Y-then-Z angles, as the kernel's op does.
 *
 * @param {Pose} pose
 * @param {OpRecord} record
 * @returns {Pose | null}
 */
function poseAfter(pose, record) {
  const params = record.params ?? {}
  if (record.op === 'transform.translate') {
    if (!isVec3(params.vector)) return null
    return { R: pose.R, t: [pose.t[0] + params.vector[0], pose.t[1] + params.vector[1], pose.t[2] + params.vector[2]] }
  }
  if (record.op === 'transform.rotate') {
    const angles = params.angles ?? [0, 0, 0]
    const center = params.center ?? [0, 0, 0]
    if (!isVec3(angles) || !isVec3(center)) return null
    const turn = /** @type {Mat3} */ (matrixFromDeg(angles))
    const turned = apply(turn, [pose.t[0] - center[0], pose.t[1] - center[1], pose.t[2] - center[2]])
    return { R: multiply(turn, pose.R), t: [turned[0] + center[0], turned[1] + center[1], turned[2] + center[2]] }
  }
  if (record.op.startsWith('style.') || POSE_NEUTRAL.has(record.op)) return pose
  return null
}

/**
 * `outer ∘ inner`: first `inner`, then `outer`.
 *
 * @param {Pose} outer
 * @param {Pose} inner
 * @returns {Pose}
 */
function compose(outer, inner) {
  const t = apply(outer.R, inner.t)
  return { R: multiply(outer.R, inner.R), t: [t[0] + outer.t[0], t[1] + outer.t[1], t[2] + outer.t[2]] }
}

/**
 * A part of a gear set: its gear record and where the recipe puts it, by walking back from the
 * named record along `target`.
 *
 * @param {OpRecord[]} expansion The set's recipe records.
 * @param {string} partName
 * @returns {{ gear: OpRecord, pose: Pose } | null}
 */
function partGear(expansion, partName) {
  const byId = new Map(expansion.map((record) => [record.id, record]))
  /** @type {OpRecord[]} */
  const chain = []
  let cursor = expansion.find((record) => record.name === partName)
  const seen = new Set()
  while (cursor !== undefined && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    if (Object.hasOwn(SINGLE_GEARS, cursor.op)) {
      let pose = identity()
      for (const step of chain.reverse()) {
        const next = poseAfter(pose, step)
        if (next === null) return null
        pose = next
      }
      return { gear: cursor, pose }
    }
    chain.push(cursor)
    cursor = typeof cursor.target === 'string' ? byId.get(cursor.target) : undefined
  }
  return null
}

/**
 * The params `./mesh.js` reads, canonically spelled, from a gear record's own.
 *
 * @param {string} op A {@link SINGLE_GEARS} key.
 * @param {Record<string, unknown>} params
 * @returns {Record<string, unknown>}
 */
function meshParamsOf(op, params) {
  const entry = SINGLE_GEARS[/** @type {keyof typeof SINGLE_GEARS} */ (op)]
  const canonical = resolveGearAliases(params, { op, canonical: entry.canonical, kind: entry.kind === 'rack' ? 'rack' : entry.kind }).params
  /** @type {Record<string, unknown>} */
  const out = { kind: entry.kind }
  for (const key of entry.meshParams) {
    if (canonical[key] !== undefined) out[key] = canonical[key]
  }
  return out
}

/**
 * The full twist of a helical gear over its face, degrees, as `gear.spur` / `gear.ring` build it.
 *
 * @param {Record<string, unknown>} gear Mesh params (`kind`, `thicknessMm`, the helix).
 * @returns {number}
 */
function fullTwistDeg(gear) {
  const pitchRadiusMm = gear.kind === 'internal' ? ringGearDimensions(/** @type {any} */ (gear)).pitchRadiusMm : gearDimensions(/** @type {any} */ (gear)).pitchRadiusMm
  return (
    helixTwistRad({
      thicknessMm: /** @type {number} */ (gear.thicknessMm),
      pitchRadiusMm,
      helixAngleDeg: /** @type {number} */ (gear.helixAngleDeg),
      handedness: /** @type {'right' | 'left'} */ (gear.handedness ?? 'right'),
    }) * RAD_TO_DEG
  )
}

/**
 * Where one selected gear is, as `./mesh.js` wants it — or, in one plain sentence, why Mesh
 * cannot say (module doc).
 *
 * @param {WarpDocument} document
 * @param {MeshOperand} operand
 * @returns {MeshGearReading}
 */
export function readMeshGear(document, operand) {
  const { rootId } = operand
  const partName = operand.partName ?? null
  const label = operand.label ?? rootId
  /** @param {string} message @returns {MeshGearRefusal} */
  const refuse = (message) => ({ ok: false, label, rootId, partName, message })

  const lineage = document.lineageOf(rootId)
  const root = lineage[0]
  if (root === undefined) return refuse(`${label} is not in this project.`)
  const bodyName = label.split(' › ')[0]
  if (!isGearOp(root.op)) return refuse(`${label} is not a gear.`)
  if (Object.hasOwn(NOT_YET, root.op)) return refuse(`${bodyName} is ${NOT_YET[/** @type {keyof typeof NOT_YET} */ (root.op)]}.`)

  const paramsRecord = currentParamsRecordOf(lineage) ?? root
  const params = /** @type {Record<string, unknown>} */ (paramsRecord.params ?? {})

  // 1. The gear's own layout: a lone gear is its own; a set's part is where its recipe puts it.
  /** @type {string} */
  let gearOp
  /** @type {Record<string, unknown>} */
  let gearParams
  let local = identity()
  if (Object.hasOwn(SINGLE_GEARS, root.op)) {
    gearOp = root.op
    gearParams = params
  } else if (Object.hasOwn(GEAR_SETS, root.op)) {
    if (partName === null) return refuse(`${bodyName} is a set of gears — pick one of its gears (drill into it) to mesh it.`)
    /** @type {OpRecord[]} */
    let expansion
    try {
      expansion = GEAR_SETS[/** @type {keyof typeof GEAR_SETS} */ (root.op)](params, undefined)
    } catch (error) {
      return refuse(`${bodyName} could not be read: ${error instanceof Error ? error.message : String(error)}`)
    }
    const found = partGear(expansion, partName)
    if (found === null) return refuse(`${label} is not a gear.`)
    gearOp = found.gear.op
    gearParams = /** @type {Record<string, unknown>} */ (found.gear.params ?? {})
    local = found.pose
  } else {
    return refuse(`${bodyName} is a gear Mesh does not place yet.`)
  }

  // 2. The body's lineage, from its creation record on.
  let placed = identity()
  // As the kernel built each step (`TODO/core-118`): a bound turn's angle resolved, a turn
  // about the body's own centre given that centre — never a binding the pose cannot read.
  for (const record of document.builtLineageOf(rootId).slice(1)) {
    // An old-style param edit (`TODO/ui-029`) appended a fresh creation record: it builds anew.
    if (record.op === root.op) {
      placed = identity()
      continue
    }
    const next = poseAfter(placed, record)
    if (next === null) {
      return refuse(`Mesh can’t tell where ${bodyName} is: it has been snapped, aligned or reshaped since it was placed. Undo that step, or move it with the gizmo.`)
    }
    placed = next
  }
  const pose = compose(placed, local)

  // 3. The pitch plane its axis lies along, either way up.
  const axis = apply(pose.R, [0, 0, 1])
  /** @type {PitchPlane | undefined} */
  let plane
  let flipped = false
  for (const candidate of /** @type {PitchPlane[]} */ (['xy', 'xz', 'yz'])) {
    const along = dot(axis, PITCH_PLANE_BASIS[candidate].n)
    if (Math.abs(along) > 1 - AXIS_TOLERANCE) {
      plane = candidate
      flipped = along < 0
      break
    }
  }
  if (plane === undefined) {
    return refuse(`${label} is tilted — Mesh needs each gear’s axis along X, Y or Z. Turn it square with the gizmo first.`)
  }
  const { u, v, n } = PITCH_PLANE_BASIS[plane]
  const toothZero = apply(pose.R, [1, 0, 0])
  let phaseDeg = Math.atan2(dot(toothZero, v), dot(toothZero, u)) * RAD_TO_DEG

  /** @type {Record<string, unknown>} */
  let gear
  try {
    gear = meshParamsOf(gearOp, gearParams)
  } catch (error) {
    return refuse(`${label} could not be read: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (flipped) {
    // Turned over (module doc): the same gear upright, re-phased — or re-handed.
    const helical = typeof gear.helixAngleDeg === 'number' && gear.helixAngleDeg !== 0
    if (gear.kind === 'rack') phaseDeg += 180
    else if (helical && gear.herringbone === true) gear.handedness = gear.handedness === 'left' ? 'right' : 'left'
    else if (helical) {
      try {
        phaseDeg -= fullTwistDeg(gear)
      } catch (error) {
        return refuse(`${label} could not be read: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  return {
    ok: true,
    label,
    rootId,
    partName,
    op: gearOp,
    gear: /** @type {MeshGearRead['gear']} */ ({
      ...gear,
      frame: { centerMm: /** @type {Vec3} */ ([...pose.t]), pitchPlane: plane, phaseDeg },
    }),
    axis: /** @type {Vec3} */ ([n[0], n[1], n[2]]),
    flipped,
  }
}

/**
 * @typedef {object} MeshSettings
 * @property {number | null} [backlashMm] The pair's total play wanted, mm. Omitted or `null`: what
 *   the gears are cut with ({@link MeshPlan}'s `cutBacklashMm`). Less than that is refused — the
 *   teeth are already that thin.
 * @property {boolean} [keepDirection=true] Slide the gear along the line between centres it was
 *   pushed in; off, put it on the anchor's `+u` side (V1's `GearSet` layout). A rack pair ignores it.
 * @property {boolean} [alignPhase=true] Turn the gear so the teeth interleave; off, it keeps its
 *   turn. A rack that moves slides along itself to mesh, so it ignores this.
 */

/**
 * @typedef {object} MeshMotion
 * @property {Vec3} fromMm The moving gear's centre now.
 * @property {Vec3} toMm Its centre once meshed.
 * @property {number} rotateDeg Its turn about `axis`, CCW, degrees.
 * @property {Vec3} axis
 */

/**
 * @typedef {object} MeshPlan
 * @property {MeshGearReading} anchor The first-picked gear: it does not move.
 * @property {MeshGearReading} moving The second-picked gear: it moves.
 * @property {Array<{ code: string, message: string, severity: 'error' | 'warning' }>} reasons Every
 *   reason not to mesh (`error`) or to check the fit (`warning`), `./mesh.js`'s messages verbatim.
 * @property {boolean} canMesh No error.
 * @property {'external' | 'internal' | 'rack' | null} pairType
 * @property {boolean} movingIsRack
 * @property {number | null} centerDistanceMm
 * @property {number | null} ratio Turns of the moving gear per turn of the anchor, signed
 *   (`gearRatio(moving, anchor)`); `null` for a rack pair.
 * @property {number} cutBacklashMm The play the two gears are cut with: half of each one's `backlashMm`.
 * @property {MeshMotion | null} motion
 * @property {boolean} alreadyMeshed Nothing would move.
 */

/**
 * @param {MeshGearReading} anchor
 * @param {MeshGearReading} moving
 * @param {MeshPlan['reasons']} reasons
 * @param {number} cutBacklashMm
 * @returns {MeshPlan}
 */
const refusedPlan = (anchor, moving, reasons, cutBacklashMm = 0) => ({
  anchor,
  moving,
  reasons,
  canMesh: false,
  pairType: null,
  movingIsRack: false,
  centerDistanceMm: null,
  ratio: null,
  cutBacklashMm,
  motion: null,
  alreadyMeshed: false,
})

/** @param {string} message */
const error = (message) => ({ code: 'mesh-operation', message, severity: /** @type {const} */ ('error') })

/**
 * What meshing `moving` onto `anchor` would do: the reasons it cannot (or may not run cleanly),
 * the centre distance and ratio, and the move. Pure — it reads the document and writes nothing,
 * so the popover can call it on every change.
 *
 * @param {WarpDocument} document
 * @param {MeshOperand} anchorOperand
 * @param {MeshOperand} movingOperand
 * @param {MeshSettings} [settings]
 * @returns {MeshPlan}
 */
export function planMesh(document, anchorOperand, movingOperand, settings = {}) {
  const anchor = readMeshGear(document, anchorOperand)
  const moving = readMeshGear(document, movingOperand)
  if (!anchor.ok || !moving.ok) {
    return refusedPlan(anchor, moving, [anchor, moving].filter((reading) => !reading.ok).map((reading) => error(/** @type {MeshGearRefusal} */ (reading).message)))
  }
  if (anchor.rootId === moving.rootId) {
    const name = anchor.label.split(' › ')[0]
    return refusedPlan(anchor, moving, [error(`${anchor.label} and ${moving.label} are both parts of ${name} — they move together, so Mesh can’t move one onto the other.`)])
  }

  const cutBacklashMm = (Number(anchor.gear.backlashMm ?? 0) + Number(moving.gear.backlashMm ?? 0)) / 2
  /** @type {MeshPlan['reasons']} */
  let reasons
  try {
    reasons = compatibility(anchor.gear, moving.gear).map(({ code, message, severity }) => ({ code, message, severity }))
  } catch (cause) {
    return refusedPlan(anchor, moving, [error(cause instanceof Error ? cause.message : String(cause))], cutBacklashMm)
  }
  const crossed = anchor.gear.frame.pitchPlane !== moving.gear.frame.pitchPlane
  if (crossed && !reasons.some((reason) => reason.severity === 'error')) {
    reasons.push(error(`${moving.label}’s axis is not parallel to ${anchor.label}’s — Mesh places gears on parallel shafts. Turn it to match first.`))
  }
  const wanted = settings.backlashMm ?? null
  if (wanted !== null && !(Number.isFinite(wanted) && wanted >= cutBacklashMm - 1e-9)) {
    reasons.push(error(`These gears are cut with ${round(cutBacklashMm)} mm of play — Backlash can add to it, not take it away.`))
  }
  if (reasons.some((reason) => reason.severity === 'error')) return refusedPlan(anchor, moving, reasons, cutBacklashMm)

  const extraBacklashMm = wanted === null ? 0 : Math.max(0, wanted - cutBacklashMm)
  const pairType = anchor.gear.kind === 'rack' || moving.gear.kind === 'rack' ? 'rack' : anchor.gear.kind === 'internal' || moving.gear.kind === 'internal' ? 'internal' : 'external'
  const movingIsRack = moving.gear.kind === 'rack'
  const { u, n } = PITCH_PLANE_BASIS[anchor.gear.frame.pitchPlane]
  const fromMm = moving.gear.frame.centerMm

  // Keep direction off: as if the gear sat on the anchor's +u side at its own height.
  let asPlaced = moving.gear
  if (settings.keepDirection === false && pairType !== 'rack') {
    const a = anchor.gear.frame.centerMm
    const height = dot(fromMm, n) - dot(a, n)
    asPlaced = { ...moving.gear, frame: { ...moving.gear.frame, centerMm: /** @type {Vec3} */ ([0, 1, 2].map((i) => a[i] + u[i] + n[i] * height)) } }
  }

  /** @type {import('./mesh.js').MeshPlacement} */
  let placement
  let distanceMm
  try {
    placement = meshPlacement(anchor.gear, asPlaced, { extraBacklashMm })
    distanceMm = centerDistanceMm(anchor.gear, moving.gear, { extraBacklashMm })
  } catch (cause) {
    return refusedPlan(anchor, moving, [...reasons, error(cause instanceof Error ? cause.message : String(cause))], cutBacklashMm)
  }
  const rotateDeg = settings.alignPhase === false && !movingIsRack ? 0 : Math.abs(placement.rotateDeg) < TURN_EPSILON_DEG ? 0 : placement.rotateDeg
  const toMm = placement.centerMm
  const moved = Math.hypot(toMm[0] - fromMm[0], toMm[1] - fromMm[1], toMm[2] - fromMm[2])
  return {
    anchor,
    moving,
    reasons,
    canMesh: true,
    pairType,
    movingIsRack,
    centerDistanceMm: distanceMm,
    ratio: pairType === 'rack' ? null : gearRatio(moving.gear, anchor.gear),
    cutBacklashMm,
    motion: { fromMm: /** @type {Vec3} */ ([...fromMm]), toMm: /** @type {Vec3} */ ([...toMm]), rotateDeg, axis: /** @type {Vec3} */ ([n[0], n[1], n[2]]) },
    alreadyMeshed: rotateDeg === 0 && moved < MOVE_EPSILON_MM,
  }
}

/**
 * At most three decimals, no trailing zeros.
 *
 * @param {number} x
 * @returns {string}
 */
function round(x) {
  const value = Number(x.toFixed(3))
  return String(value === 0 ? 0 : value)
}

/**
 * The History row and Undo label: `Mesh <moving> to <anchor>`.
 *
 * @param {MeshPlan} plan
 * @returns {string}
 */
export function meshLabel(plan) {
  return `Mesh ${plan.moving.label} to ${plan.anchor.label}`
}

/**
 * The ratio as the popover says it — moving-gear turns to anchor turns, signed, the larger side
 * written as `n : 1` or `1 : n`: `−3 : 1`, `−1 : 3`, `2 : 1`. A rack has none.
 *
 * @param {number | null} ratio {@link MeshPlan}'s.
 * @returns {string}
 */
export function meshRatioLabel(ratio) {
  if (ratio === null || !Number.isFinite(ratio) || ratio === 0) return 'none (rack)'
  const sign = ratio < 0 ? '−' : ''
  const size = Math.abs(ratio)
  return size >= 1 ? `${sign}${round(size)} : 1` : `${sign}1 : ${round(1 / size)}`
}

/**
 * The one record that meshes the pair (module doc, "One record"): a `transform.rotate` about the
 * pivot the turn-and-slide comes to, or a `transform.translate` when the gear does not turn.
 * Mints a record id, so call it on commit only — never from a render.
 *
 * @param {WarpDocument} document
 * @param {MeshPlan} plan From {@link planMesh} on this document as it is now.
 * @returns {OpRecord | null} `null` when the pair is meshed already. Append it through the
 *   command layer, origin `'local'`, labelled {@link meshLabel}.
 * @throws {Error} When the plan cannot mesh.
 */
export function meshRecord(document, plan) {
  if (!plan.canMesh || plan.motion === null || !plan.moving.ok || !plan.anchor.ok) {
    // No labels or reasons here: they carry document text, which a plain Error would report (core-082).
    throw new Error('meshOperation: this pair cannot mesh — planMesh’s reasons say why')
  }
  if (plan.alreadyMeshed) return null
  const { rootId } = plan.moving
  const terminalId = document.currentIdOf(rootId)
  if (terminalId === undefined) throw new Error(`meshOperation: no body "${rootId}" in this document`)
  const body = document.bodies().find((candidate) => candidate.id === rootId)
  const current = /** @type {Vec3} */ (body ? [...body.rotationDeg] : [0, 0, 0])

  /** @type {Record<string, unknown>} */
  const link = { meshedTo: plan.anchor.rootId }
  if (plan.anchor.partName !== null) link.meshedToPart = plan.anchor.partName
  if (plan.moving.partName !== null) link.meshedPart = plan.moving.partName

  const { fromMm, toMm, rotateDeg, axis } = plan.motion
  const base = { id: document.nextId(`${rootId}-mesh`), target: terminalId, supersedes: terminalId }
  if (rotateDeg === 0) {
    return {
      ...base,
      op: 'transform.translate',
      params: { vector: [toMm[0] - fromMm[0], toMm[1] - fromMm[1], toMm[2] - fromMm[2]], rotation: current, ...link },
    }
  }
  const angles = /** @type {Vec3} */ ([axis[0] * rotateDeg, axis[1] * rotateDeg, axis[2] * rotateDeg])
  return {
    ...base,
    op: 'transform.rotate',
    params: { angles, center: pivotMm(fromMm, toMm, rotateDeg, plan.anchor.gear.frame.pitchPlane), rotation: composeDeg(angles, current), ...link },
  }
}

/**
 * The point a turn of `rotateDeg` about the pitch plane's normal must be made about to carry
 * `fromMm` to `toMm`: `q` with `(I − R)·q = toMm − R·fromMm`, solved in the plane, at `fromMm`'s
 * height (the move keeps it).
 *
 * @param {Vec3} fromMm
 * @param {Vec3} toMm
 * @param {number} rotateDeg Not 0.
 * @param {PitchPlane} plane
 * @returns {Vec3}
 */
function pivotMm(fromMm, toMm, rotateDeg, plane) {
  const { u, v, n } = PITCH_PLANE_BASIS[plane]
  const c = Math.cos(rotateDeg * DEG_TO_RAD)
  const s = Math.sin(rotateDeg * DEG_TO_RAD)
  const [fu, fv] = [dot(fromMm, u), dot(fromMm, v)]
  // w = to − R·from, in the plane's (u, v) coordinates.
  const wu = dot(toMm, u) - (c * fu - s * fv)
  const wv = dot(toMm, v) - (s * fu + c * fv)
  const det = 2 - 2 * c
  const qu = ((1 - c) * wu - s * wv) / det
  const qv = (s * wu + (1 - c) * wv) / det
  const height = dot(fromMm, n)
  return /** @type {Vec3} */ ([0, 1, 2].map((i) => u[i] * qu + v[i] * qv + n[i] * height))
}

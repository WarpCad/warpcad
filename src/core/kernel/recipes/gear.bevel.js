// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `gear.bevel` composite recipe — a straight bevel gear with a real pitch cone and
 * Tredgold back-cone teeth (TODO/core-045, `docs/decisions/gears.md` Decision 3), replacing
 * V1 `drive-wheel`'s hard-wired 45° `Bevel()`.
 *
 * Like every composite it builds nothing: it expands `params` into op records the same fold
 * replays, and imports no `@jscad/modeling`. The geometry is `src/core/gear/bevel.js`'s.
 *
 * ## The expansion
 *
 * `profile.gear` with `kind: 'bevel'` (the large-end section: the virtual gear's tooth on
 * this gear's pitch circle, in the plane through it) → `profile.extrudeToApex`, which lofts
 * that section toward the cone apex at the origin, so every flank is a cone through the
 * apex. Named parts:
 *
 * - **`gear`** — the toothed body, with its bore, hub, set screw and nut trap. The only
 *   visible part.
 * - **`bore`** — the hole's negative, hidden, the full length of gear and hub (absent when
 *   `boreMm` is 0 or omitted), so a shaft can be snapped into it.
 * - **`d-flat`**, **`keyway`**, **`hub`**, **`set-screw`**, **`nut-trap`** — hidden, one per
 *   shaft feature given, as `gear.spur` names them (`./gear.shaft.js`); see below.
 * - **`pitchCone`** — a hidden frustum of the pitch cone over the face width: its large end
 *   is the pitch circle, `m·z/2`, on the large-end plane.
 * - **`apex`** — a hidden {@link APEX_MARKER_MM} cube centred on the cone apex: the point
 *   two meshing bevels share (`core-046` makes them coincide). A solid cannot be a point,
 *   so it is as small as a body can usefully be; its centre is what matters.
 *
 * ## The bore and hub are part of the loft — no 3D boolean
 *
 * The bore is a hole through the loft that keeps its size while the teeth taper, and the
 * hub a boss behind the large end, both built by `profile.extrudeToApex` itself. A 3D
 * subtract of a cylinder from a tapered gear, or a union of a hub onto its back, leaves open
 * edges on the re-tessellated caps (measured while building this: 12 to 122 at 20 to 80
 * teeth, the same failure `gear.spur.js` documents for its bore), and the bore cannot be cut
 * in 2D first as the spur gear does — the loft would taper it too. The bore must be smaller
 * than the root circle at the small end, since it runs the whole length.
 *
 * `boreFit`, `boreAngleDeg`, `dFlatMm` and `keywayMm` (TODO/core-048, `src/core/gear/hub.js`)
 * reshape that bore, and add hidden **`d-flat`** and **`keyway`** parts.
 *
 * ## Hub, set screw and nut trap (TODO/core-087)
 *
 * `hub: { diameterMm, lengthMm, side? }` stands behind the large end (`side` omitted or
 * `'top'`; the small end narrows to the apex, so `'bottom'` and `'both'` are refused). Its
 * diameter must leave a wall round the bore and fit inside the root circle **at the large
 * end**, the face it stands on. The older `hubLengthMm` is still taken, so saved documents
 * fold into exactly their old records: a hub as wide as the small end's root circle. Giving
 * both is refused by name; `hubLengthMm: 0` (the Library's default) counts as not given.
 *
 * `setScrew` goes through the hub (either kind) into the bore, as on `gear.spur`, and needs
 * one. `nutTrap` opens in the large end: in the hub's end when there is a hub, else in the
 * large-end face, and wherever its floor falls inside the toothed body it must still fit there
 * — the body narrows toward the apex. A set screw's hub leaves it no face, so the two are not
 * combined (the set screw's own `nutTrap: true` slot is). `lighteningHoles` is refused: a
 * straight hole through a conical web would cross the flanks. The rules are `hub.js`'s, with
 * its `cone` option; the faces are `src/core/kernel/shaft.js`'s, called from the loft.
 *
 * ## Axis and placement
 *
 * Axis local Z, **apex at the origin**, +Z toward the large end (`src/core/gear/bevel.js`):
 * the small end at `z = k·Z`, the large end at `z = Z`, the hub beyond it. Tooth 0 on +X.
 * No `center` param — the Library's trailing `transform.translate` places a composite.
 *
 * ## Params
 *
 * `teeth`, `mateTeeth`, `moduleMm` (required; the module at the large end), `shaftAngleDeg`
 * (default 90), `faceWidthMm` (default `min(L/3, 10·m)`; past `L/3` it still builds and
 * `bevelGearDimensions` warns), `pressureAngleDeg`, `clearanceMm`, `backlashMm`, `boreMm`,
 * `hubLengthMm`, and the shaft features above. **`moduleMm`, not the TODO's `module`**: Decision 2's canonical name; the
 * TODO's spelling and V1's (`toothCount`, `circularPitch`, `clearance`, `backlash`,
 * `centerHoleDiameter`) come through `src/core/gear/aliases.js`, as on `gear.spur`. A bevel
 * has no profile shift, so V1's `profileShift` is refused. Every value is capped
 * (`BEVEL_LIMITS`) and the pair checked by `bevelGearDimensions` **before** a record is
 * emitted, so a hostile record fails by name instead of reaching the kernel.
 *
 * @module core/kernel/recipes/gear.bevel
 */

import { resolveGearAliases } from '../../gear/aliases.js'
import { bevelGearDimensions } from '../../gear/bevel.js'
import { GearParameterError } from '../../gear/dimensions.js'
import { GearShaftError, hasShaftFeatures, shaftPlan } from '../../gear/hub.js'
import { BEVEL_LIMITS, GearBoreError, checkGearLimits } from '../../gear/limits.js'
import { shaftFeatureRecords, shaftRecordParams } from './gear.shaft.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'gear.bevel'

/**
 * The shaft features a bevel takes: the ones that reshape the bore (TODO/core-048), which the
 * loft builds straight through the taper, and the hub, set screw and nut trap behind the large
 * end (TODO/core-087). Not `lighteningHoles`: a straight hole through a conical web would cross
 * the flanks.
 */
const SHAFT_FEATURE_PARAMS = Object.freeze(['boreFit', 'boreAngleDeg', 'dFlatMm', 'keywayMm', 'hub', 'setScrew', 'nutTrap'])

/** The params `gear.bevel` takes, canonical spelling. */
export const BEVEL_PARAMS = Object.freeze([
  'teeth',
  'mateTeeth',
  'moduleMm',
  'shaftAngleDeg',
  'faceWidthMm',
  'pressureAngleDeg',
  'clearanceMm',
  'backlashMm',
  'boreMm',
  'hubLengthMm',
  ...SHAFT_FEATURE_PARAMS,
])

/** The subset that shapes the large-end section, passed on to `profile.gear`. */
const PROFILE_PARAMS = Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm'])

/** Edge of the hidden `apex` marker cube, mm. */
export const APEX_MARKER_MM = 0.01

/**
 * A gear-core error re-raised with this op in front, keeping its class, name and code.
 *
 * @param {unknown} error
 * @returns {unknown}
 */
function withOp(error) {
  if (error instanceof GearParameterError && !error.message.startsWith(`${OP}: `)) {
    const Named = /** @type {new (message: string, code?: unknown) => GearParameterError} */ (error.constructor)
    return new Named(`${OP}: ${error.message}`, /** @type {{ code?: unknown }} */ (error).code)
  }
  return error
}

/**
 * Expand a `gear.bevel` document line into the records that define it.
 *
 * @param {Record<string, unknown>} params See the module doc, or their aliases.
 * @param {unknown} [_tables] Unused — a gear has no size table.
 * @returns {OpRecord[]}
 * @throws {GearParameterError} Named: an alias, limit, bore, shaft-angle, face-width or
 *   crown-gear error.
 */
export function bevel(params, _tables) {
  if (params !== null && typeof params === 'object' && Object.hasOwn(params, 'lighteningHoles')) {
    throw new GearShaftError(
      `${OP}: lighteningHoles is not a bevel gear's — a straight hole through its conical web would cross the flanks`,
      'lighteningHoles'
    )
  }
  const canonical = resolveGearAliases(params, { op: OP, canonical: BEVEL_PARAMS }).params
  checkGearLimits(canonical, { op: OP, required: ['teeth', 'mateTeeth', 'moduleMm'], limits: BEVEL_LIMITS })

  /** @type {import('../../gear/bevel.js').BevelGearDimensions} */
  let dims
  try {
    dims = bevelGearDimensions(/** @type {any} */ (canonical))
  } catch (error) {
    throw withOp(error)
  }

  const boreMm = /** @type {number} */ (canonical.boreMm ?? 0)
  const hubLengthMm = /** @type {number} */ (canonical.hubLengthMm ?? 0)
  const smallRootDiameterMm = 2 * dims.smallEndRootRadiusMm
  if (boreMm >= smallRootDiameterMm) {
    throw new GearBoreError(
      `${OP}: boreMm ${boreMm} must be smaller than the root diameter at the small end ` +
        `(${smallRootDiameterMm.toFixed(3)} mm) — a larger bore would cut through the teeth there`
    )
  }

  // `hub` replaces `hubLengthMm`; a 0 (the Library's default) is "not given".
  if (canonical.hub !== undefined && hubLengthMm > 0) {
    throw new GearShaftError(
      `${OP}: hubLengthMm cannot be given with hub — hub.lengthMm replaces it (and hub.diameterMm sets the width); drop hubLengthMm`,
      'hubLengthMm'
    )
  }
  // A `hubLengthMm` hub is the small end's root circle wide. It joins the plan only when a set
  // screw or nut trap needs it, so a saved document with only that and a bore shape folds into
  // exactly its old records.
  const { hubLengthMm: _legacy, ...planParams } = canonical
  if (hubLengthMm > 0 && (canonical.setScrew !== undefined || canonical.nutTrap !== undefined)) {
    planParams.hub = { diameterMm: smallRootDiameterMm, lengthMm: hubLengthMm }
  }

  // The bore keeps one module of the small end inside that end's root circle; the hub and a
  // nut trap are bounded by the root circle widening toward the large end (`hub.js`, "A cone").
  const moduleMm = /** @type {number} */ (canonical.moduleMm)
  const plan = hasShaftFeatures(planParams)
    ? shaftPlan(planParams, {
        op: OP,
        thicknessMm: dims.axialLengthMm,
        rootRadiusMm: dims.smallEndRootRadiusMm,
        rootMarginMm: moduleMm * dims.smallEndScale,
        cone: { topRootRadiusMm: dims.rootRadiusMm, topRootMarginMm: moduleMm },
      })
    : null
  const hubbed = plan !== null && plan.hubs.length > 0
  const hub = /** @type {{ diameterMm: number, lengthMm: number } | undefined} */ (planParams.hub)

  /** @type {Record<string, unknown>} */
  const profileParams = { kind: 'bevel' }
  for (const key of PROFILE_PARAMS) {
    if (canonical[key] !== undefined) profileParams[key] = canonical[key]
  }
  profileParams.pitchConeAngleDeg = dims.pitchConeAngleDeg

  // The loft builds the hub itself from `hubLengthMm` and `hubDiameterMm`, never the object.
  /** @type {Record<string, unknown>} */
  const loftParams = { apexDistanceMm: dims.apexDistanceMm, lengthMm: dims.axialLengthMm }
  if (boreMm > 0) loftParams.boreMm = boreMm
  const shaft = plan ? shaftRecordParams(planParams) : null
  if (shaft) {
    const { hub: _hub, ...onLoft } = shaft
    Object.assign(loftParams, onLoft)
  }
  if (hub) {
    loftParams.hubLengthMm = hub.lengthMm
    loftParams.hubDiameterMm = hub.diameterMm
  } else if (hubLengthMm > 0) {
    loftParams.hubLengthMm = hubLengthMm
    loftParams.hubDiameterMm = smallRootDiameterMm
  }

  /** @type {OpRecord[]} */
  const records = [
    { id: 'profile', op: 'profile.gear', params: profileParams },
    { id: 'gear', op: 'profile.extrudeToApex', target: 'profile', params: loftParams, name: 'gear' },
  ]
  const smallZMm = dims.smallEndApexDistanceMm
  if (plan && shaft) {
    // A hub in the plan stands beyond `thicknessMm` on its own; a `hubLengthMm` hub outside
    // the plan is counted into the length instead, as before TODO/core-087.
    const thicknessMm = hubbed ? dims.axialLengthMm : dims.axialLengthMm + hubLengthMm
    records.push(...shaftFeatureRecords(plan, { ...shaft, baseMm: smallZMm, thicknessMm }))
  } else if (boreMm > 0) {
    const boreLengthMm = dims.axialLengthMm + hubLengthMm
    records.push({
      id: 'bore',
      op: 'primitive.cylinder',
      params: { diameter: boreMm, height: boreLengthMm, center: [0, 0, smallZMm + boreLengthMm / 2] },
      name: 'bore',
      hidden: true,
    })
  }
  records.push(
    {
      id: 'pitchCone',
      op: 'primitive.cone',
      params: {
        diameter: dims.pitchDiameterMm * dims.smallEndScale,
        topDiameter: dims.pitchDiameterMm,
        height: dims.axialLengthMm,
        center: [0, 0, smallZMm + dims.axialLengthMm / 2],
      },
      name: 'pitchCone',
      hidden: true,
    },
    {
      id: 'apex',
      op: 'primitive.cuboid',
      params: { size: [APEX_MARKER_MM, APEX_MARKER_MM, APEX_MARKER_MM], center: [0, 0, 0] },
      name: 'apex',
      hidden: true,
    }
  )
  return records
}

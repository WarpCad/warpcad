// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `check_strength` (`TODO/ai-078`): where one body is most stressed under a stated load, by hand
 * formula, with its margin in each material for two print orientations, what it assumed and what
 * it did not check. The mechanics live in `src/core/analysis/loadCases.js`; this tool resolves the
 * body (as `check_printability` does), converts the load's units at the boundary, reads a gear's own
 * parameters, adds the fixed safety wording, and rounds for the model.
 *
 * **It never signs a part off** (`docs/decisions/3d-print-analysis.md`, Decision 4 and Safety). A
 * margin is a ratio with no safety factor, and the result never calls a part safe. A pressure part
 * gets {@link PRESSURE_WARNING}, word for word, and no margin at all. A load on or over a person adds
 * {@link LOAD_TEST_LINE}. Both sentences live here, in code, so no prompt or project text can
 * soften them; text from a loaded project (a body's name) is never read into the result.
 *
 * Read-only; no document write. Units: N, mm, MPa; points in world millimetres.
 *
 * @module ai/tools/strength
 */

import { END_CONDITIONS, LOAD_CASES, checkLoadCase } from '../../core/analysis/loadCases.js'
import { marginText, roundedMargin, strengthBreakLine } from '../analysisCard.js'
import { resolveBodies, round3 } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */

/**
 * The fixed pressure warning (`docs/decisions/3d-print-analysis.md`, Safety): a burst along a layer,
 * what is not modelled, and the proof test. Returned verbatim with every pressure result.
 */
export const PRESSURE_WARNING =
  'A printed part can burst along a layer without warning. This is the wall stress by hand formula and nothing more: leakage between layers, creep rupture under steady pressure, layer adhesion and threads are not modelled, and it is not a pass. Before it holds pressure, proof-test it behind a shield, filled with water, not air.'

/** The line a load on or over a person adds (`docs/decisions/3d-print-analysis.md`, Safety). */
export const LOAD_TEST_LINE =
  'This part holds a person or hangs over one: a printed prototype must be load-tested before use, and no safety factor is applied here, so state the one you design to and compare it with the low end of each margin.'

/** Standard gravity, m/s²: a mass's weight in newtons is its kilograms times this. */
const STANDARD_GRAVITY = 9.80665
/** The international avoirdupois pound, kg. */
const POUND_KG = 0.45359237
/** Newtons per unit of load (a mass is read as its weight under standard gravity). */
const LOAD_UNITS = Object.freeze({ N: 1, kg: STANDARD_GRAVITY, lb: POUND_KG * STANDARD_GRAVITY })
/** Megapascals per unit of pressure. */
const PRESSURE_UNITS = Object.freeze({ MPa: 1, bar: 0.1, kPa: 0.001, psi: 0.00689475729 })

const POINT = 'A point [x, y, z] in world millimetres'

/** @param {number} value @returns {number} Five significant figures. */
const sig = (value) => Number(value.toPrecision(5))

/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))

/**
 * Round every number in a result for the model: points to 0.001 mm, everything else to five
 * significant figures.
 *
 * @param {any} value
 * @param {string} [key]
 * @returns {any}
 */
function rounded(value, key = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) : value
  if (Array.isArray(value)) {
    if (/AtMm$|^atMm$|centroidMm|buildDirection/.test(key) && value.length === 3 && value.every((entry) => typeof entry === 'number')) {
      return round3(/** @type {Vec3} */ (value)).map((entry) => entry + 0)
    }
    return value.map((entry) => rounded(entry))
  }
  if (value && typeof value === 'object') {
    /** @type {Record<string, any>} */
    const out = {}
    for (const [name, entry] of Object.entries(value)) {
      // A material figure's long source citation stays with list_print_materials.
      if (name === 'source' && key !== 'formula' && key !== 'stressConcentration') continue
      out[name] = rounded(entry, name)
      // Never up to 1 from below (`TODO/core-200`).
      if (name === 'margin' && typeof entry?.value === 'number') out[name].value = roundedMargin(entry.value)
    }
    return out
  }
  return value
}

/**
 * A gear's Lewis parameters from its own params (`gear.spur` only), or why there are none.
 *
 * @param {{ op: string, params?: Record<string, any> }} body
 * @returns {import('../../core/analysis/loadCases.js').GearSpec | { error: string }}
 */
function gearOf(body) {
  if (body.op !== 'gear.spur') {
    return { error: `A gear-tooth check reads a spur gear from the Gears library (gear.spur); this body is a ${body.op}. Use cantilever for a tooth-like arm.` }
  }
  const params = body.params ?? {}
  return {
    teeth: params.teeth,
    moduleMm: params.moduleMm,
    faceWidthMm: params.thicknessMm,
    pressureAngleDeg: params.pressureAngleDeg ?? 20,
    helixAngleDeg: params.helixAngleDeg ?? 0,
    profileShift: params.profileShift ?? 0,
  }
}

/**
 * A one-line summary for the Assistant's activity row: the peak and the first material's margins.
 *
 * @param {any} result Unrounded.
 * @returns {string}
 */
function summaryOf(result) {
  const amount = result.peak.strain !== undefined ? `strain ${text(result.peak.strain * 100)} %` : `stress ${text(result.peak.stressMPa)} MPa`
  if (result.materials === undefined) return `Peak ${amount}, ${result.peak.where}. Not a pass: see the warning.`
  const margins = result.materials
    .map((/** @type {any} */ row) => `${row.name} ${marginText(row.orientations.find((/** @type {any} */ entry) => entry.orientation === result.orientation.recommended).margin.value)}`)
    .join(', ')
  return `Peak ${amount}, ${result.peak.where}. Margin ${margins} (${result.orientation.recommended}), no safety factor.`
}

/** @returns {Tool} */
export function createStrengthTool() {
  return {
    name: 'check_strength',
    description:
      'Read-only hand-formula strength check of ONE body under a stated load (TODO/ai-078). loadCase: cantilever (held at one point, a point load at another), beam (resting on two supports, a point load between them), ' +
      'column (a push along it; needs endCondition), snap_fit (an arm bent by deflectionMm), gear_tooth (Lewis, a gear.spur from the Gears library), pressure (a tube under internal pressure). ' +
      'Give heldAtMm and loadAtMm as points in world millimetres on the body (describe_body gives its bounds); if the user has not said where it is held or loaded, ask them, do not guess. ' +
      'Loads may be given in N, kg or lb and are restated in newtons. Returns the peak stress in MPa (or strain) and where it is (a point in mm and in words), the section it is on, ' +
      'any stress raiser (K_t), the margin (allowable over peak, no safety factor) for PLA and PETG printed as placed and turned, the better orientation, assumptions and notChecked. ' +
      'A pressure result carries a fixed warning to quote word for word, and no margin. It never says a part is safe or will hold.',
    inputSchema: objectSchema(
      {
        ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one body id from describe_scene.' },
        loadCase: { type: 'string', enum: [...LOAD_CASES], description: 'Which hand formula: how the part is held and loaded.' },
        heldAtMm: {
          type: 'array',
          items: vectorSchema(3, POINT),
          description:
            'Where it is held, points [x, y, z] in world millimetres on the body: one for cantilever (the clamped or fixed end), column (its base) and snap_fit (the arm’s root); two for beam (the supports).',
        },
        loadAtMm: vectorSchema(3, 'Where the load acts, a point [x, y, z] in world millimetres on the body: where the weight hangs, the push lands or the hook catches. For pressure, a point on the tube’s axis where its wall is read.'),
        load: objectSchema(
          {
            value: { type: 'number', description: 'The size of the load, in the unit below.' },
            unit: { type: 'string', enum: Object.keys(LOAD_UNITS), description: 'N (newtons), kg or lb; a mass is read as its weight under standard gravity, restated in N.' },
          },
          ['value', 'unit'],
          'The force, in N, kg or lb. For gear_tooth, the tangential force at the pitch circle (or give torqueNmm).',
        ),
        loadDirection: vectorSchema(3, 'The direction the load acts (or the snap-fit deflects), any length, in world axes. Default [0, 0, -1]: straight down, a weight.'),
        deflectionMm: { type: 'number', description: 'snap_fit only: how far the hook must bend to pass, in millimetres.' },
        endCondition: { type: 'string', enum: Object.keys(END_CONDITIONS), description: 'column only: how its two ends are held. Never assumed; ask if unknown.' },
        pressure: objectSchema(
          {
            value: { type: 'number', description: 'The gauge pressure inside, in the unit below.' },
            unit: { type: 'string', enum: Object.keys(PRESSURE_UNITS), description: 'MPa, bar, kPa or psi; restated in MPa.' },
          },
          ['value', 'unit'],
          'pressure only: the pressure inside, in MPa, bar, kPa or psi.',
        ),
        axisDirection: vectorSchema(3, 'pressure only: the direction the tube runs, [x, y, z], any length.'),
        torqueNmm: { type: 'number', description: 'gear_tooth only: the torque on this gear, in N·mm, instead of load.' },
        buildDirection: vectorSchema(3, 'The printer’s up for the body as placed, in world axes, any length. Default [0, 0, 1]: printed as it sits.'),
        holdsPerson: { type: 'boolean', description: 'True when the part holds a person’s weight (a stool, a step, a handle).' },
        overhead: { type: 'boolean', description: 'True when the part hangs over a person (a shelf, a ceiling mount).' },
      },
      ['ids', 'loadCase'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const ids = Array.isArray(input.ids) ? input.ids : []
      if (ids.length !== 1) {
        return {
          error:
            ids.length === 0
              ? 'Name one body: check_strength checks exactly one body id. Call describe_scene for the ids there are.'
              : `check_strength checks one body at a time; ${ids.length} ids were given. Call it once for each body.`,
        }
      }
      const resolved = resolveBodies(ctx.document, ids)
      if (resolved.error !== undefined) return { error: resolved.error }
      const [body] = resolved.bodies

      /** @type {Record<string, any>} */
      const echo = {}
      /** @type {number | undefined} */
      let loadN
      if (input.load !== undefined) {
        const factor = LOAD_UNITS[/** @type {keyof typeof LOAD_UNITS} */ (input.load.unit)]
        loadN = input.load.value * factor
        echo.load = {
          value: input.load.value,
          unit: input.load.unit,
          newtons: loadN,
          stated:
            input.load.unit === 'N'
              ? `${text(input.load.value)} N.`
              : `${text(input.load.value)} ${input.load.unit} is ${text(loadN)} N (its weight under standard gravity, 9.80665 m/s²).`,
        }
      }
      /** @type {number | undefined} */
      let pressureMPa
      if (input.pressure !== undefined) {
        pressureMPa = input.pressure.value * PRESSURE_UNITS[/** @type {keyof typeof PRESSURE_UNITS} */ (input.pressure.unit)]
        echo.pressure = { value: input.pressure.value, unit: input.pressure.unit, megapascals: pressureMPa }
      }
      /** @type {import('../../core/analysis/loadCases.js').GearSpec | undefined} */
      let gear
      if (input.loadCase === 'gear_tooth') {
        const found = gearOf(body)
        if ('error' in found) return { error: found.error }
        gear = found
      }

      const result = checkLoadCase(body.geometry, {
        loadCase: input.loadCase,
        heldAtMm: input.heldAtMm,
        loadAtMm: input.loadAtMm,
        loadN,
        loadDirection: input.loadDirection,
        deflectionMm: input.deflectionMm,
        endCondition: input.endCondition,
        pressureMPa,
        axisDirection: input.axisDirection,
        torqueNmm: input.torqueNmm,
        gear,
        buildDirection: input.buildDirection,
      })
      if (result.ok !== true) return { error: result.reason }

      const { ok: _ok, ...rest } = result
      /** @type {Record<string, any>} */
      const out = {
        body: { id: body.id, op: body.op },
        ...echo,
        ...rounded(rest),
        summary: summaryOf(result),
        safetyFactorApplied: false,
      }
      // A pressure result has no margin, so the two warnings never meet.
      const breaks = strengthBreakLine({ loadCase: input.loadCase, materials: /** @type {any} */ (result).materials, recommended: /** @type {any} */ (result).orientation?.recommended })
      if (breaks !== null) out.warning = breaks
      if (input.loadCase === 'pressure') out.warning = PRESSURE_WARNING
      if (input.holdsPerson === true || input.overhead === true) out.loadTest = LOAD_TEST_LINE
      return out
    },
  }
}

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `analyse_wing` (`TODO/ai-082`): "my plane weighs 1 kg; will the wing spar survive a 4 g pull-up?"
 * A thin wrapper over two things already on `main`: `core-146`'s vortex-lattice loads
 * (`src/core/analysis/aero/loads.js`: the lift along the span, the shear and bending moment at each
 * station) and `check_strength`'s section check (`src/core/analysis/loadCases.js`, `ai-078`), run on
 * the spar body as a cantilever carrying the root moment.
 *
 * ## What the tool decides, and says so
 *
 * - **The reader.** A `primitive.sketch` wing (an airfoil loft, scenario 17's) is read from its own
 *   numbers (`planformFromSketchParams`: span along the sketch's Z, chord along X, lift towards Y);
 *   anything else, or a sketch that was turned or has no airfoil outline, is read from sections cut
 *   square to its longest side (`planformFromSections`), flow along the longer of the other two
 *   axes, lift along the third, root at the low end.
 * - **What the body is.** Both readers take the body as the **right half** of a wing. Scenario 17's AI
 *   prints one 200 mm panel of a 1 m span trainer, so the body's own span is not the wing's. `spanMm`
 *   (tip to tip, the real wing) stretches the planform along the span to it; without it the body's
 *   own span is used and the result says to pass the real one (`TODO/OWNER.md` Q286: the reversible
 *   route, an optional input with the assumption stated, until the owner decides).
 * - **The flight condition.** Mass, load factor and the wing's span are the person's. The airspeed
 *   is optional: lift is n·m·g at any speed, and the spanwise shape barely moves with it, so the tool
 *   assumes the speed at which an n-g pull-up needs a lift coefficient of 0.6, well short of stall,
 *   and says so. The stall speed is an **estimate** from an assumed maximum lift coefficient of 1.2.
 * - **The spar.** Held at its low end of the span, carrying `core-146`'s root shear at the centre of
 *   lift (M / V out), which gives the cantilever formula exactly the root moment. A spar shorter
 *   than that reach takes the load at its tip, harder, so the root moment is kept.
 *
 * Inviscid, attached flow, no stall modelling, no flutter and no wing-weight relief: every result
 * says so. It never calls the spar safe, applies no safety factor, and is read-only.
 *
 * Units: N, N·m, mm, MPa, kg, m/s; points in world millimetres.
 *
 * @module ai/tools/wing
 */

import { planformFromSections, planformFromSketchParams, planformReference } from '../../core/analysis/aero/planform.js'
import { wingLoads } from '../../core/analysis/aero/loads.js'
import { checkLoadCase } from '../../core/analysis/loadCases.js'
import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { sectionOf, sectionToWorld } from '../../core/analysis/sectionProperties.js'
import { knownMaterials, materialOf } from '../../core/analysis/materials.js'
import { boundsOf } from '../../core/kernel/group.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */

/** Standard gravity, m/s². */
const STANDARD_GRAVITY = 9.80665
/** Sea-level air density, kg/m³ (the solver's own default). */
const AIR_DENSITY = 1.225
/** The maximum lift coefficient the stall estimate assumes unless the person gives one; also where `core-146` warns of stall (Q286). */
const DEFAULT_MAX_LIFT_COEFFICIENT = 1.2
/** The lift coefficient an assumed airspeed is chosen to give: comfortably attached. */
const DEFAULT_PULL_UP_LIFT_COEFFICIENT = 0.6
/** The material the spar is read in unless named. */
const DEFAULT_MATERIAL = 'pla'
/** A body must be this much longer than its next side to be read as a wing from sections. */
const WING_ASPECT = 1.5

/** @param {number} value @returns {number} Five significant figures. */
const sig = (value) => Number(value.toPrecision(5))
/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))
/** @param {unknown} value @returns {value is number} */
const finite = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * Every number rounded to five significant figures, negative zero cleaned; a material figure's long
 * source citation stays with `list_print_materials`.
 *
 * @param {any} value
 * @param {string} [key]
 * @returns {any}
 */
function rounded(value, key = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) + 0 : value
  if (Array.isArray(value)) return value.map((entry) => rounded(entry))
  if (value && typeof value === 'object') {
    /** @type {Record<string, any>} */
    const out = {}
    for (const [name, entry] of Object.entries(value)) {
      if (name === 'source' && key !== 'formula' && key !== 'stressConcentration') continue
      out[name] = rounded(entry, name)
    }
    return out
  }
  return value
}

/** @param {number[]} values @returns {number[]} Three decimal places, for positions and distributions. */
const fixed3 = (values) => values.map((value) => Math.round(value * 1000) / 1000 + 0)

/**
 * The body's extents and which axes are span, flow and lift when it is read from sections: the
 * longest side is the span, the longer of the others the chord, the third the lift.
 *
 * @param {[Vec3, Vec3]} bounds
 * @returns {{ span: number, flow: number, up: number, extents: Vec3 }}
 */
function axesFromBounds(bounds) {
  const extents = /** @type {Vec3} */ ([0, 1, 2].map((axis) => bounds[1][axis] - bounds[0][axis]))
  const order = [0, 1, 2].sort((a, b) => extents[b] - extents[a] || a - b)
  return { span: order[0], flow: order[1], up: order[2], extents }
}

/** @param {number} axis @returns {Vec3} */
const unitAxis = (axis) => /** @type {Vec3} */ ([0, 1, 2].map((index) => (index === axis ? 1 : 0)))
/** @param {number} axis @returns {string} */
const axisName = (axis) => ['X', 'Y', 'Z'][axis]

/**
 * Read a wing body's planform, in metres, with the axes it was read along (world, millimetres).
 *
 * @param {import('../../core/document.js').Body} body
 * @param {boolean} [byHand] A person is running it from the Analyse panel (`TODO/ui-211`).
 * @returns {{ planform: import('../../core/analysis/aero/planform.js').Planform, source: 'sketch' | 'sections', spanAxis: number, upAxis: number, rootMm: number, notes: string[] } | { error: string }}
 */
function readWing(body, byHand = false) {
  const bounds = /** @type {[Vec3, Vec3]} */ (boundsOf(body.geometry))
  /** @type {string[]} */
  const notes = []
  const turned = Array.isArray(body.rotationDeg) && body.rotationDeg.some((/** @type {number} */ angle) => Math.abs(angle) > 1e-9)
  if (body.op === 'primitive.sketch' && !turned) {
    const read = planformFromSketchParams(body.params ?? {})
    if (read.ok) return { planform: read.planform, source: 'sketch', spanAxis: 2, upAxis: 1, rootMm: bounds[0][2], notes: read.notes }
    notes.push(`It was not read from the sketch's own numbers (${read.reason}), so it was read from sections cut through the body.`)
  } else if (body.op === 'primitive.sketch') {
    notes.push('The sketch is turned in the scene, so it was read from sections cut through the body, in world axes.')
  }
  const { span, flow, up, extents } = axesFromBounds(bounds)
  if (!(extents[span] >= WING_ASPECT * extents[flow])) {
    return {
      error:
        `${byHand ? 'Wing loads' : 'analyse_wing'} reads a wing as a long, thin body, and this one is not long and thin: ${extents.map((value) => text(value)).join(' x ')} mm, its longest side under ${WING_ASPECT} times the next. ` +
        (byHand ? 'Select the wing, not a fuselage or a block.' : 'Name the wing body (describe_scene lists the bodies), not a fuselage or a block.'),
    }
  }
  const middle = /** @type {Vec3} */ (bounds[0].map((low, axis) => (low + bounds[1][axis]) / 2))
  const rootMm = /** @type {Vec3} */ ([...middle])
  const tipMm = /** @type {Vec3} */ ([...middle])
  rootMm[span] = bounds[0][span]
  tipMm[span] = bounds[1][span]
  const read = planformFromSections(body.geometry, { rootMm, tipMm, flowAxis: unitAxis(flow), upAxis: unitAxis(up) })
  if (!read.ok) return { error: `The wing could not be read from sections cut through it: ${read.reason}` }
  notes.push(
    ...read.notes,
    `Axes read from the body's size: span along ${axisName(span)} (its longest side, root at the low end, ${text(bounds[0][span])} mm), chord along +${axisName(flow)} towards the trailing edge, lift towards +${axisName(up)}. If the wing is built the other way round, rebuild it that way${byHand ? '' : ' or say so'}.`,
  )
  return { planform: read.planform, source: 'sections', spanAxis: span, upAxis: up, rootMm: bounds[0][span], notes }
}

/** The body's own tip-to-tip span, taking it as the right half: the span assumed without `spanMm`. */
const bodySpanOf = (/** @type {import('../../core/analysis/aero/planform.js').Planform} */ planform) =>
  (planform.stations[planform.stations.length - 1].yM - planform.stations[0].yM) * 2000

/**
 * The span the tool assumes for this body when none is given (`TODO/ui-211`: the panel shows it as the
 * **Real span** placeholder), in millimetres; `null` when the body cannot be read as a wing.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} id
 * @returns {number | null}
 */
export function wingDefaultSpanMm(document, id) {
  const found = findBody(document, id)
  if (found.reason !== undefined) return null
  const read = readWing(found.body)
  return 'error' in read ? null : sig(bodySpanOf(read.planform))
}

/**
 * The middle of the wing's root section, world millimetres: where a marker sits when there is no spar.
 * The middle of the cut's extents, taken just inside the root; the body's own middle there if the cut fails.
 *
 * @param {import('../../core/document.js').Body} body
 * @param {{ spanAxis: number, rootMm: number }} read
 * @returns {Vec3}
 */
function rootMidChordOf(body, read) {
  const bounds = /** @type {[Vec3, Vec3]} */ (boundsOf(body.geometry))
  const middle = /** @type {Vec3} */ (bounds[0].map((low, axis) => (low + bounds[1][axis]) / 2))
  middle[read.spanAxis] = read.rootMm
  const pointMm = /** @type {Vec3} */ ([...middle])
  pointMm[read.spanAxis] += (bounds[1][read.spanAxis] - bounds[0][read.spanAxis]) * 1e-3
  const section = sectionOf(body.geometry, { pointMm, normal: unitAxis(read.spanAxis) })
  if (!section.ok || section.empty) return middle
  const points = section.loops.flatMap((loop) => loop.pointsMm.map((point) => sectionToWorld(section.frame, point)))
  return /** @type {Vec3} */ (
    [0, 1, 2].map((axis) =>
      axis === read.spanAxis ? read.rootMm : (Math.min(...points.map((point) => point[axis])) + Math.max(...points.map((point) => point[axis]))) / 2,
    )
  )
}

/**
 * The planform with every station's distance from the root multiplied by `factor`: a panel stretched
 * along the span to the real wing's length, chords, sweep and twist as they are at each station.
 *
 * @param {import('../../core/analysis/aero/planform.js').Planform} planform
 * @param {number} factor
 * @returns {import('../../core/analysis/aero/planform.js').Planform}
 */
function stretched(planform, factor) {
  return factor === 1 ? planform : { ...planform, stations: planform.stations.map((station) => ({ ...station, yM: station.yM * factor })) }
}

/**
 * The spar's cantilever check: held at its low end of the span, the root shear applied at the centre
 * of lift (or at the spar's tip, harder, when it is shorter than that).
 *
 * @param {import('../../core/document.js').Body} spar
 * @param {{ spanAxis: number, upAxis: number }} axes
 * @param {{ shearN: number, momentNm: number }} root
 * @param {{ buildDirection?: Vec3, byHand?: boolean }} options
 * @returns {{ ok: true, check: any, loadN: number, note: string | null } | { error: string }}
 */
function checkSpar(spar, axes, root, options) {
  const bounds = /** @type {[Vec3, Vec3]} */ (boundsOf(spar.geometry))
  const { span, extents } = axesFromBounds(bounds)
  if (span !== axes.spanAxis) {
    return {
      error:
        `The spar must run along the span (the wing's ${axisName(axes.spanAxis)} axis), and this body's longest side is along ${axisName(span)}: ${extents.map((value) => text(value)).join(' x ')} mm. ` +
        (options.byHand ? 'Choose another body under Spar, or None.' : 'Name the spar body in sparId (describe_scene lists the bodies).'),
    }
  }
  const mass = massPropertiesOf(spar.geometry)
  if (!mass.ok) return { error: `The spar body cannot be measured: ${mass.reason}` }
  const lengthMm = extents[span]
  const reachMm = (root.momentNm * 1000) / root.shearN
  const held = /** @type {Vec3} */ ([...mass.centroidMm])
  held[span] = bounds[0][span]
  const load = /** @type {Vec3} */ ([...held])
  /** @type {string | null} */
  let note = null
  let loadN = root.shearN
  if (reachMm <= lengthMm) {
    load[span] = held[span] + reachMm
  } else {
    load[span] = bounds[1][span]
    loadN = (root.momentNm * 1000) / lengthMm
    note = `The spar is shorter (${text(lengthMm)} mm) than the centre of lift's reach (${text(reachMm)} mm from the root), so its tip is loaded with ${text(loadN)} N, harder than the wing's root shear of ${text(root.shearN)} N, to keep the root moment. The outer wing is not checked.`
  }
  const result = checkLoadCase(spar.geometry, {
    loadCase: 'cantilever',
    heldAtMm: [held],
    loadAtMm: load,
    loadN,
    loadDirection: unitAxis(axes.upAxis),
    ...(options.buildDirection === undefined ? {} : { buildDirection: options.buildDirection }),
  })
  if (result.ok !== true) {
    // A person has no points or tools to give: the advice after the fact (a hollow or curved spar reaches it) is replaced.
    const reason = options.byHand ? `${result.reason.replace(/; give points on the body.*$/, '.')} Choose another body under Spar, or None.` : result.reason
    return { error: `The spar could not be checked: ${reason}` }
  }
  return { ok: true, check: result, loadN, note }
}

/**
 * The note a PLA spar carries: the softening point from the material table, and the cars and
 * sunny windowsills a model aeroplane lives in.
 *
 * @param {boolean} byHand A person reads it, so it names no tool.
 * @returns {string}
 */
function plaTemperatureNote(byHand) {
  const found = materialOf('pla')
  const figure = found.ok ? found.material.heatDeflectionC : null
  const range = figure ? `${text(figure.min)} to ${text(figure.max)} °C` : 'a low temperature'
  return (
    `PLA softens at about ${range} (its heat-deflection temperature${byHand ? '' : ', list_print_materials'}). A model left in a closed car or in direct sun can reach that and sag under its own weight, ` +
    'long before any load in the air; the margins here are for room temperature, and no derating below the softening point is modelled. For a wing that lives outdoors, PETG or a fibre spar is the usual answer.'
  )
}

/** @returns {Tool} */
export function createWingTool() {
  return {
    name: 'analyse_wing',
    description:
      'Read-only wing loads and spar check for a model aeroplane (TODO/ai-082): "my plane weighs 1 kg; will the spar survive a 4 g pull-up?". ids is ONE wing body (a lofted airfoil sketch, or any long thin body); ' +
      'sparId optionally names the spar body, which runs along the span. Give the aircraft\u2019s all-up mass in kilograms (massKg) and the load factor (loadFactor, 4 for a 4 g pull-up). The body is read as the RIGHT HALF of the wing: ' +
      'if it is only a printed panel of a longer wing, pass the real tip-to-tip span in millimetres as spanMm, and ask the user for it rather than guess. Airspeed is optional and assumed (lift is n times the weight at any speed). ' +
      'Returns the lift in newtons (whole wing and per half), the lift distribution along the span (shear in N and bending moment in N·m, root to tip), the root shear and bending moment, a stall-speed ESTIMATE in metres per second ' +
      '(from an assumed maximum lift coefficient), and, with sparId, the spar\u2019s peak stress in MPa at the root (check_strength\u2019s cantilever check under the root moment), its margins for PLA and PETG, and failsAtLoadFactor: ' +
      'the g at which each material would reach its allowable. Inviscid, attached flow: no stall modelling, no flutter, no wing-weight relief, no safety factor. It never says a spar is safe. ' +
      'A PLA spar carries a temperature note. Quote the assumptions and notChecked.',
    inputSchema: objectSchema(
      {
        ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one wing body id from describe_scene.' },
        sparId: { type: 'string', description: 'Optional: the id of the spar body, a different body running along the wing\u2019s span. Without it the loads are given and the spar is not checked.' },
        massKg: { type: 'number', description: 'The aircraft\u2019s all-up mass, in kilograms (a 1 kg plane is 1). Ask if the user has not said.' },
        loadFactor: { type: 'number', description: 'The load factor n in g, the lift as a multiple of the weight: 1 in level flight, 4 in a 4 g pull-up.' },
        spanMm: { type: 'number', description: 'The real wing\u2019s tip-to-tip span, in millimetres, when the body is only part of it (a 200 mm printed panel of a 1000 mm wing). Default: twice the body\u2019s own span, said in the result.' },
        airspeedMPerS: { type: 'number', description: 'The airspeed of the manoeuvre, in metres per second. Default: assumed, the speed at which the pull-up needs a lift coefficient of 0.6; the result says so.' },
        maxLiftCoefficient: { type: 'number', description: 'The wing\u2019s maximum lift coefficient (dimensionless, a ratio) for the stall-speed estimate. Default 1.2, assumed and said so.' },
        material: { type: 'string', description: `The spar\u2019s print material, one of ${knownMaterials().join(', ')}; default ${DEFAULT_MATERIAL}, assumed and said so. Both materials\u2019 margins are returned.` },
        buildDirection: vectorSchema(3, 'The printer\u2019s up for the spar as placed, [x, y, z] in world axes, any length. Default [0, 0, 1]: printed as it sits. The result gives the better orientation.'),
      },
      ['ids', 'massKg', 'loadFactor'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const ids = Array.isArray(input.ids) ? input.ids : []
      if (ids.length !== 1) {
        return {
          error:
            ids.length === 0
              ? 'Name one wing body: analyse_wing reads exactly one wing body in ids. Call describe_scene for the ids there are.'
              : `analyse_wing reads one wing body at a time; ${ids.length} ids were given. Name the wing in ids and the spar in sparId.`,
        }
      }
      if (!finite(input.massKg) || !(input.massKg > 0)) return { error: 'massKg must be the aircraft\u2019s all-up mass, a number of kilograms greater than zero.' }
      if (!finite(input.loadFactor)) return { error: 'loadFactor must be a number: 4 for a 4 g pull-up, 1 for level flight.' }
      if (input.spanMm !== undefined && !(finite(input.spanMm) && input.spanMm > 0)) return { error: 'spanMm must be the real wing\u2019s tip-to-tip span, a number of millimetres greater than zero.' }
      if (input.airspeedMPerS !== undefined && !(finite(input.airspeedMPerS) && input.airspeedMPerS > 0)) return { error: 'airspeedMPerS must be a number of metres per second greater than zero.' }
      if (input.maxLiftCoefficient !== undefined && !(finite(input.maxLiftCoefficient) && input.maxLiftCoefficient > 0)) return { error: 'maxLiftCoefficient must be a number greater than zero (1.2 is typical).' }
      const materialId = input.material ?? DEFAULT_MATERIAL
      const material = materialOf(materialId)
      if (!material.ok) return { error: material.reason }

      const found = findBody(ctx.document, ids[0])
      if (found.reason !== undefined) return { error: found.reason }
      /** @type {import('../../core/document.js').Body | null} */
      let spar = null
      const byHand = /** @type {any} */ (ctx).byHand === true
      if (input.sparId !== undefined) {
        if (input.sparId === ids[0]) return { error: 'The wing cannot be its own spar: name a different body in sparId, or leave it out to get the loads alone.' }
        const sparFound = findBody(ctx.document, input.sparId)
        if (sparFound.reason !== undefined) return { error: `sparId: ${sparFound.reason}` }
        spar = sparFound.body
      }

      const read = readWing(found.body, byHand)
      if ('error' in read) return { error: read.error }

      // What the body is: the right half of the wing, stretched to the real span when it is given.
      const bodySpanMm = bodySpanOf(read.planform)
      const spanMm = input.spanMm ?? bodySpanMm
      const factor = spanMm / bodySpanMm
      const planform = stretched(read.planform, factor)
      const reference = planformReference(planform)

      const loadFactor = input.loadFactor
      const massKg = input.massKg
      const weightN = massKg * STANDARD_GRAVITY
      const demandN = Math.max(Math.abs(loadFactor), 1) * weightN
      const maxLiftCoefficient = input.maxLiftCoefficient ?? DEFAULT_MAX_LIFT_COEFFICIENT
      const airspeedAssumed = input.airspeedMPerS === undefined
      const airspeed = airspeedAssumed ? Math.sqrt((2 * demandN) / (AIR_DENSITY * reference.areaM2 * DEFAULT_PULL_UP_LIFT_COEFFICIENT)) : input.airspeedMPerS

      const solved = wingLoads({ planform, flight: { airspeedMPerS: airspeed }, massKg, loadFactor })
      if (!solved.ok) return { error: `The wing could not be solved: ${solved.reason}` }
      const wing = solved.result

      const stallLevel = Math.sqrt((2 * weightN) / (AIR_DENSITY * reference.areaM2 * maxLiftCoefficient))
      const stallAtLoad = stallLevel * Math.sqrt(Math.max(Math.abs(loadFactor), 1))

      const assumptions = [
        read.source === 'sketch'
          ? 'The wing is read from the sketch\u2019s own numbers (an airfoil loft: span along Z, chord along X, lift towards Y), as the right half of a wing, the other half its mirror image.'
          : 'The wing is read from sections cut through the body, as the right half of a wing, the other half its mirror image.',
        ...read.notes.filter((note) => !/^Read as the right half|^Span along the sketch/.test(note) && !/^Read from \d+ sections/.test(note)),
        input.spanMm === undefined
          ? `No span was given, so the wing\u2019s tip-to-tip span is taken as twice the body\u2019s own (${text(bodySpanMm)} mm). If the body is only a panel of a longer wing, ${byHand ? 'type the whole span under Real span' : 'pass spanMm'}: the loads depend on the real span.`
          : `The wing\u2019s tip-to-tip span is ${text(spanMm)} mm as given; the body (${text(bodySpanMm)} mm) was stretched along the span by ${text(factor)}, keeping each station\u2019s chord, sweep and twist, so the root is the body\u2019s root and the tip is its outline carried out to that span.`,
        airspeedAssumed
          ? `The airspeed was not given, so ${text(airspeed)} m/s is assumed: the speed at which a ${text(loadFactor)} g pull-up needs a wing lift coefficient of ${DEFAULT_PULL_UP_LIFT_COEFFICIENT}. Lift is n times the weight at any speed, and the spanwise shape barely moves with it${byHand ? '' : '; pass airspeedMPerS for the real manoeuvre'}.`
          : `Airspeed ${text(airspeed)} m/s, as given.`,
        `The stall speed is an estimate from the lift coefficient at the stall, ${text(maxLiftCoefficient)}, ${input.maxLiftCoefficient === undefined ? 'an assumption (a plain wing at model-aeroplane Reynolds numbers, no flaps)' : 'as given'}: V = sqrt(2·m·g / (ρ·S·C_Lmax)), air at sea level (${AIR_DENSITY} kg/m³).`,
        'The lift distribution is the vortex-lattice solution at the angle of attack that gives the lift, with no profile drag.',
        ...wing.notes.filter((note) => /stall|Reynolds|inviscid|attached/i.test(note)),
        'The wing\u2019s own weight (inertia relief) is not subtracted, so the shear and moment are on the safe side.',
      ]
      const notChecked = [
        'Stall is not modelled: a wing that reaches its maximum lift coefficient in the pull-up loses the lift distribution these loads assume.',
        'Flutter, control-surface loads, the wing\u2019s torsion and the joint between the wing and the fuselage are not checked.',
        'Gusts and a hard landing are not load cases here: only the stated steady load factor.',
      ]

      const root = { shearN: wing.rootShearN, momentNm: wing.rootBendingMomentNm }
      const lift = { totalN: wing.liftN, halfWingN: wing.halfWingLiftN }
      /** @type {Record<string, any>} */
      const out = {
        body: { id: found.body.id, op: found.body.op },
        loadFactor,
        massKg,
        lift: { ...lift, weightN, requiredN: loadFactor * weightN },
        root: { shearN: root.shearN, bendingMomentNm: root.momentNm, centreOfLiftMm: root.shearN > 0 ? ((root.momentNm * 1000) / root.shearN) : null },
        distribution: {
          positionMm: fixed3(wing.loads.yM.map((y) => y * 1000)),
          shearN: wing.loads.shearN.map(sig),
          bendingMomentNm: wing.loads.bendingMomentNm.map(sig),
          note: 'At each station from the root (0) to the tip: the shear and bending moment of everything outboard of it.',
        },
        flight: {
          airspeedMPerS: airspeed,
          airspeedAssumed,
          densityKgPerM3: wing.densityKgPerM3,
          angleOfAttackDeg: wing.alphaDeg,
          wingLiftCoefficient: wing.liftCoefficient,
          maxSectionLiftCoefficient: wing.maxSectionLiftCoefficient,
        },
        stall: {
          levelSpeedMPerS: stallLevel,
          atLoadFactorMPerS: stallAtLoad,
          maxLiftCoefficient,
          maxLiftCoefficientAssumed: input.maxLiftCoefficient === undefined,
          referenceAreaM2: reference.areaM2,
          note: 'An estimate, not a measurement: the stall speed at one g, and at the stated load factor (the one g speed times the square root of n).',
        },
        wing: {
          reader: read.source,
          spanMm,
          bodySpanMm,
          rootMidChordMm: rootMidChordOf(found.body, read),
          spanSource: input.spanMm === undefined ? 'body' : 'given',
          stretchFactor: factor,
          aspectRatio: reference.aspectRatio,
          meanChordMm: reference.meanChordM * 1000,
        },
      }
      if (wing.maxSectionLiftCoefficient > maxLiftCoefficient) {
        out.stallWarning = `A strip of the wing is asked for a lift coefficient of ${text(wing.maxSectionLiftCoefficient)}, above the assumed maximum of ${text(maxLiftCoefficient)}: at this airspeed the wing would be stalled, and these loads do not hold. ${byHand ? 'The airspeed here is assumed: ask the Assistant to check the wing at your real one.' : 'Raise the airspeed or lower the load factor.'}`
      }

      /** @type {string[]} */
      const parts = [
        `${text(loadFactor)} g on ${text(massKg)} kg: lift ${text(lift.totalN)} N (${text(lift.halfWingN)} N a half wing), root shear ${text(root.shearN)} N, root bending moment ${text(root.momentNm)} N·m.`,
        `Stall about ${text(stallLevel)} m/s at 1 g (an estimate, C_Lmax ${text(maxLiftCoefficient)}).`,
      ]

      if (spar === null) {
        notChecked.unshift(
          byHand
            ? 'No spar was chosen, so the spar\u2019s stress and the g it gives up at are not checked; choose one under Spar to get them.'
            : 'No spar body was named in sparId, so the spar\u2019s stress and the g it gives up at are not checked; name the spar to get them.',
        )
      } else {
        const checked = checkSpar(spar, { spanAxis: read.spanAxis, upAxis: read.upAxis }, root, { buildDirection: input.buildDirection, byHand })
        if ('error' in checked) return { error: checked.error }
        const { ok: _ok, ...rest } = checked.check
        const sparCheck = rounded(rest)
        const recommended = sparCheck.orientation?.recommended
        /** @type {any[]} */
        const failsAt = []
        for (const row of sparCheck.materials ?? []) {
          const entry = row.orientations.find((/** @type {any} */ candidate) => candidate.orientation === recommended) ?? row.orientations[0]
          if (!finite(entry?.margin?.value)) continue
          failsAt.push({
            material: row.id,
            orientation: entry.orientation,
            value: sig(Math.abs(loadFactor) * entry.margin.value),
            min: sig(Math.abs(loadFactor) * entry.margin.min),
            max: sig(Math.abs(loadFactor) * entry.margin.max),
          })
        }
        out.spar = {
          body: { id: spar.id, op: spar.op },
          load: {
            newtons: sig(checked.loadN),
            stated: `${text(checked.loadN)} N across the spar at ${text((root.momentNm * 1000) / checked.loadN)} mm from its root: the wing\u2019s root bending moment of ${text(root.momentNm)} N·m, as a cantilever.`,
          },
          material: { id: material.material.id, assumed: input.material === undefined },
          ...sparCheck,
          ...(checked.note === null ? {} : { note: checked.note }),
        }
        out.failsAtLoadFactor = failsAt
        out.failsAtLoadFactorNote =
          'The g at which the stress would reach the material\u2019s allowable, as a range: the stated load factor times the margin, with the wing\u2019s lift shape held. A figure under the load factor asked about means the spar gives up before it.'
        const chosen = failsAt.find((row) => row.material === material.material.id)
        const peak = out.spar.peak
        parts.push(
          `Spar: peak ${text(peak.stressMPa)} MPa ${peak.where}` +
            (chosen === undefined
              ? '.'
              : `; ${material.material.name} reaches its allowable at about ${text(chosen.value)} g (${text(chosen.min)} to ${text(chosen.max)} g, ${chosen.orientation}), no safety factor.`),
        )
        assumptions.push(
          `The spar is read as a cantilever held at its ${axisName(read.spanAxis)}-low end, carrying the wing\u2019s root shear at the centre of lift, which gives the bending formula exactly the root moment; ` +
            `the material is ${material.material.name}${input.material === undefined ? ', assumed' : ''} and the margins are given for both PLA and PETG.`,
          ...(sparCheck.assumptions ?? []),
        )
        notChecked.push('The shear and the torsion in the spar, the skin or ribs that share its load, and the glue or joint at the root.', ...(sparCheck.notChecked ?? []))
        delete out.spar.assumptions
        delete out.spar.notChecked
        if (material.material.id === 'pla') out.temperatureNote = plaTemperatureNote(byHand)
      }

      out.summary = parts.join(' ')
      out.assumptions = assumptions
      out.notChecked = notChecked
      out.safetyFactorApplied = false
      return rounded(out)
    },
  }
}

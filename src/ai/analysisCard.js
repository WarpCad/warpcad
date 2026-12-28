// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a `check_strength` result (or an `analyse_stress` one, `TODO/ai-080`) looks like as a card in the Assistant (`TODO/ui-205`): a pure
 * function of the tool's result object, so the card component only lays it out. No Vue, no DOM, no
 * coordinates beyond reading the peak's point out of the result.
 *
 * The card repeats what the tool said and adds nothing: no pass mark, no verdict. The fixed
 * pressure warning is carried through word for word (`src/ai/tools/strength.js`), never reworded
 * here, so the card shows what the model was told to quote.
 *
 * @module ai/analysisCard
 */

import { CLEAR_MM } from '../core/analysis/topopt/pocketsGate.js'

/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} CardNumber
 * @property {string} label What it is ("Peak stress").
 * @property {string} value The figure, with its unit ("16.3 MPa").
 *
 * @typedef {object} CardMargin
 * @property {string} material
 * @property {string} value The margin as a ratio, with its range ("1.2 (1.0 to 1.6)").
 *
 * @typedef {object} AnalysisCard
 * @property {string} title `Strength check`, or for an `analyse_stress` result (`TODO/ai-080`)
 *   `Stress analysis` or `Vibration analysis`.
 * @property {string} whereLead What the place is the place of: `Most stressed`, or `Moves most` for a vibration mode.
 * @property {string} bodyId The body the check was run on.
 * @property {CardNumber[]} numbers The headline figures, each with its unit.
 * @property {string} where The peak's place in words.
 * @property {CardMargin[]} margins Per material, in the recommended orientation; empty for pressure.
 * @property {string} orientation The recommended print orientation, or `''`.
 * @property {string} warning The fixed pressure warning, or `''`.
 * @property {string} loadTest The load-test line, or `''`.
 * @property {Vec3 | null} pointMm Where it is most stressed, world millimetres; `null` when the result gave none.
 * @property {string} label The marker's short label ("16.3 MPa").
 * @property {string} fieldHandle `TODO/FIND-render-012`: the handle of a result field to colour the body
 *   by (`core/analysis/resultField.js`), or `''` when the result carries none.
 * @property {Vec3[][]} pathsMm `TODO/ai-083`: closed outlines in world millimetres to draw on the body (an
 *   `analyse_hull` waterline); empty for every other result.
 * @property {string} caption What the marker's ring names, for a screen reader: `Most stressed point`, or `Waterline`.
 * @property {string} note A fixed line under the numbers (an FDM hull must be sealed), or `''`.
 * @property {string} [footnote] A line under everything else, so it pushes no warning down (`TODO/core-186`).
 * @property {string[]} assumptions What the tool assumed, word for word (`TODO/ui-208`: the Analyse panel folds them).
 * @property {string[]} notChecked What the tool did not check, word for word.
 */

/** @param {number} value @returns {string} Three significant figures. */
const three = (value) => String(Number(value.toPrecision(3)))

/** @param {unknown} value @returns {value is number} */
const finite = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * Whether a margin means the part would break at this load (`TODO/core-184`): judged on the number itself,
 * never on the rounded one. A missing or non-finite margin is not judged.
 *
 * @param {unknown} margin
 * @returns {boolean}
 */
export const belowOne = (margin) => finite(margin) && margin < 1

/** @param {number} margin @returns {string} Three significant figures, never rounding a margin below 1 up to "1". */
export const marginText = (margin) => (margin < 1 && three(margin) === '1' ? '0.999' : three(margin))

/**
 * A margin as a tool's result carries it (five significant figures), never rounded from below 1 up to 1,
 * so a reader of the result and the line beside it agree.
 *
 * @param {number} margin
 * @returns {number}
 */
export const roundedMargin = (margin) => (margin < 1 ? Math.min(Number(margin.toPrecision(5)), 0.99999) : Number(margin.toPrecision(5)))

/** @param {string[]} names @returns {string} "a", "a and b" or "a, b and c". */
const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/**
 * The line a `check_strength` result carries when a margin is below 1 (`TODO/core-200`), for the part as it
 * is: each material it is true of, in the recommended print orientation, and what to do. Where another
 * material or orientation on the same result is not below 1 it is named, with its range, in place of making
 * the part bigger. That is a comparison of two figures, so the line says it is not a pass, and says so when
 * the range's low end is below 1.
 *
 * @param {object} result The check's own, before rounding.
 * @param {string} result.loadCase
 * @param {any[] | undefined} result.materials Per material, `orientations` with a `margin`; none for pressure.
 * @param {string | undefined} result.recommended The orientation the card shows.
 * @returns {string | null} `null` when no margin in that orientation is below 1.
 */
export function strengthBreakLine({ loadCase, materials, recommended }) {
  const rows = (materials ?? []).flatMap((material) =>
    (material.orientations ?? []).map((/** @type {any} */ row) => ({ ...row, name: material.name })),
  )
  const below = rows.filter((row) => row.orientation === recommended && belowOne(row.margin?.value))
  if (below.length === 0) return null
  // The recommended orientation first, then the higher margin.
  const other = rows
    .filter((row) => finite(row.margin?.value) && row.margin.value >= 1)
    .sort((a, b) => Number(b.orientation === recommended) - Number(a.orientation === recommended) || b.margin.value - a.margin.value)[0]
  const snap = loadCase === 'snap_fit'
  const verb = below.every((row) => row.governedBy === 'buckling') ? 'buckle' : 'break'
  const names = listed(below.map((row) => `${row.name} margin ${marginText(row.margin.value)}`))
  const found = `At this ${snap ? 'deflection' : 'load'} the part would ${verb}, printed ${recommended} (${names}, below 1).`
  const less = snap ? 'Bend it less' : 'Lower the load'
  if (other === undefined) return `${found} ${less}${snap ? ', or make the arm longer or thinner' : ' or make the part bigger'}.`
  const range = `${marginText(other.margin.min)} to ${marginText(other.margin.max)}`
  const low = belowOne(other.margin.min) ? 'goes below 1 at its low end and is not a pass' : 'is not a pass'
  return `${found} ${less}; ${other.name} printed ${other.orientation} has a margin of ${three(other.margin.value)} (${range}), which ${low}.`
}

/**
 * The same for an `analyse_stress` result (`TODO/core-200`), whose only margin is across the print layers,
 * in the one material and orientation it was analysed with.
 *
 * @param {object} analysis
 * @param {string} analysis.material Its name.
 * @param {number | null | undefined} analysis.margin Across the layers, before rounding.
 * @param {number} analysis.loads How many loads it was given.
 * @param {boolean} analysis.placed Printed as the part sits, not turned by a `buildDirection`.
 * @returns {string | null} `null` when the margin is not below 1.
 */
export function layerBreakLine({ material, margin, loads, placed }) {
  if (!belowOne(margin)) return null
  const [these, lower] = loads > 1 ? ['these loads', 'loads'] : ['this load', 'load']
  const printed = placed ? 'as placed' : 'in the direction given'
  return `At ${these} the part would break across its layers, printed ${printed} (${material} margin ${marginText(/** @type {number} */ (margin))}, below 1). Lower the ${lower} or make the part bigger.`
}

/**
 * The line said beside a lightened part's margin when it is below 1 (`TODO/core-184`). `lighten_part`
 * puts it in its answer, and the Analyse panel shows the answer's own words.
 *
 * @param {string} material Its name.
 * @param {number | null | undefined} margin The lightened part's.
 * @param {number | null | undefined} originalMargin The part's as it is. Only one below 1 is said: on the
 *   coarse cells it is worked out on, stress reads low, so one of 1 or more does not show the part holds.
 * @returns {string | null} `null` when the margin is not below 1.
 */
export function marginLine(material, margin, originalMargin) {
  if (!belowOne(margin)) return null
  const breaks = `At this load the part would break (${material} margin ${marginText(/** @type {number} */ (margin))}, below 1)`
  return belowOne(originalMargin)
    ? `${breaks}, and so would the part as it is, so keeping more of the volume is not enough. Lower the load or make the part bigger.`
    : `${breaks}. Keep more of the volume, or keep the part as it is and check it with Stress analysis.`
}

/**
 * The sentence that tells a lightened mesh's peak from the highest stress clear of where it is held and loaded
 * (`TODO/core-186`), when the two differ: a clamp has a peak of its own. It does not say the lower figure is
 * steadier or safe, and the margin stays on the peak.
 *
 * @param {number | null | undefined} peakMPa Anywhere on the part.
 * @param {number | null | undefined} clearMPa The highest `CLEAR_MM` or more from every held and loaded face, on
 *   the same solve. None when no part of the body is that far.
 * @param {boolean} judged Whether a margin is shown with them.
 * @returns {string | null} `null` when there is only one figure to say.
 */
export function clearLine(peakMPa, clearMPa, judged) {
  if (!finite(peakMPa) || !finite(clearMPa) || !(clearMPa > 0) || clearMPa >= peakMPa || three(clearMPa) === three(peakMPa)) return null
  const line = `The ${three(peakMPa)} MPa peak is within ${CLEAR_MM} mm of where the part is held or loaded; farther away the highest is ${three(clearMPa)} MPa.`
  return judged ? `${line} The margin uses ${three(peakMPa)}, as a part can break there.` : line
}

/** @param {unknown} list @returns {string[]} The strings of a list, and nothing else. */
const stringsOf = (list) => (Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : [])

/** @param {any} result @returns {string} The print orientation the tool recommends, or `''`. */
const recommendedOf = (result) => (typeof result?.orientation?.recommended === 'string' ? result.orientation.recommended : '')

/** @param {any} at @returns {Vec3 | null} A point of three finite numbers, copied, or `null`. */
const pointOf = (at) => (Array.isArray(at) && at.length === 3 && at.every(finite) ? [at[0], at[1], at[2]] : null)

/** @param {any} result @returns {CardMargin[]} Per material, in the recommended orientation. */
function marginsOf(result) {
  const recommended = recommendedOf(result)
  /** @type {CardMargin[]} */
  const margins = []
  for (const material of Array.isArray(result?.materials) ? result.materials : []) {
    const row = (material?.orientations ?? []).find((/** @type {any} */ entry) => entry?.orientation === recommended) ?? material?.orientations?.[0]
    const margin = row?.margin
    if (!finite(margin?.value)) continue
    const range = finite(margin.min) && finite(margin.max) ? ` (${marginText(margin.min)} to ${marginText(margin.max)})` : ''
    margins.push({ material: String(material.name ?? material.id ?? ''), value: `${marginText(margin.value)}${range}` })
  }
  return margins
}

/**
 * `TODO/ui-211`: an `analyse_wing` result, in the strength card's shape, read by the Analyse panel and the
 * Assistant alike: the loads with their units and, with a spar, its peak stress, margins and the g at which
 * each material fails (the chosen one first). The marker is the spar's peak, else the wing root's mid-chord.
 *
 * @param {any} result
 * @returns {AnalysisCard | null} `null` for anything that is not a wing result.
 */
export function wingCardOf(result) {
  const { lift, root, stall, spar } = result ?? {}
  if (!finite(lift?.totalN) || !finite(lift?.halfWingN) || !finite(root?.shearN) || !finite(root?.bendingMomentNm)) return null
  /** @type {CardNumber[]} */
  const numbers = [
    { label: 'Lift', value: `${three(lift.totalN)} N` },
    { label: 'Lift per half', value: `${three(lift.halfWingN)} N` },
    { label: 'Root shear', value: `${three(root.shearN)} N` },
    { label: 'Root moment', value: `${three(root.bendingMomentNm)} N·m` },
  ]
  if (finite(stall?.levelSpeedMPerS)) numbers.push({ label: 'Stall speed (estimate)', value: `${three(stall.levelSpeedMPerS)} m/s` })
  const stress = finite(spar?.peak?.stressMPa) ? `${three(spar.peak.stressMPa)} MPa` : ''
  if (stress) {
    numbers.push({ label: 'Peak stress', value: stress })
    const chosen = spar.material?.id
    const failsAt = [...(Array.isArray(result.failsAtLoadFactor) ? result.failsAtLoadFactor : [])].sort((a, b) => Number(b.material === chosen) - Number(a.material === chosen))
    for (const row of failsAt) {
      const material = (spar.materials ?? []).find((/** @type {any} */ entry) => entry?.id === row.material)
      numbers.push({ label: `Fails at, ${material?.name ?? row.material}`, value: `${three(row.value)} g (${three(row.min)} to ${three(row.max)})` })
    }
  }
  const owner = stress ? spar.body : result.body
  return {
    title: 'Wing loads',
    whereLead: 'Spar most stressed',
    bodyId: typeof owner?.id === 'string' ? owner.id : '',
    numbers,
    where: stress && typeof spar.peak.where === 'string' ? spar.peak.where : '',
    margins: stress ? marginsOf(spar) : [],
    orientation: stress ? recommendedOf(spar) : '',
    warning: typeof result.stallWarning === 'string' ? result.stallWarning : '',
    loadTest: '',
    pointMm: stress ? pointOf(spar.peak.atMm) : pointOf(result.wing?.rootMidChordMm),
    label: stress || 'Wing root',
    fieldHandle: '',
    pathsMm: [],
    caption: stress ? 'Most stressed point' : 'Wing root',
    // The card is read by a person, in the chat too, so the tool name the Assistant cites is left out.
    note: stress ? [result.temperatureNote, spar.note].filter((line) => typeof line === 'string').join(' ').replace(', list_print_materials', '') : '',
    assumptions: stringsOf(result.assumptions),
    notChecked: stringsOf(result.notChecked),
  }
}

/**
 * @param {any} result A `check_strength`, `analyse_stress`, `analyse_hull` or `analyse_wing` result.
 * @returns {AnalysisCard | null} `null` for anything that is not a strength result.
 */
export function analysisCardOf(result) {
  if (result?.lift && result?.wing) return wingCardOf(result)
  if (result?.waterline && typeof result.waterline === 'object') return hullCardOf(result)
  const peak = result?.peak
  if (!peak || typeof peak !== 'object') return null
  /** @type {CardNumber[]} */
  const numbers = []
  let label = ''
  if (finite(result.load?.newtons)) numbers.push({ label: 'Load', value: `${three(result.load.newtons)} N` })
  if (finite(result.pressure?.megapascals)) numbers.push({ label: 'Pressure', value: `${three(result.pressure.megapascals)} MPa` })
  if (finite(peak.stressMPa)) {
    label = `${three(peak.stressMPa)} MPa`
    numbers.push({ label: 'Peak stress', value: label })
  } else if (finite(peak.strain)) {
    label = `${three(peak.strain * 100)} %`
    numbers.push({ label: 'Peak strain', value: label })
  } else if (finite(peak.frequencyHz)) {
    // `TODO/ai-080`: an analyse_stress vibration result; its field is the first mode's shape.
    label = `${three(peak.frequencyHz)} Hz`
    numbers.push({ label: 'Lowest frequency', value: label })
  } else {
    return null
  }
  const recommended = recommendedOf(result)
  const margins = marginsOf(result)
  const pointMm = pointOf(peak.atMm)
  const vibration = finite(peak.frequencyHz) && !finite(peak.stressMPa)
  return {
    title: result.mode === 'modal' ? 'Vibration analysis' : result.mode === 'static' ? 'Stress analysis' : 'Strength check',
    whereLead: vibration ? 'Moves most' : 'Most stressed',
    bodyId: typeof result.body?.id === 'string' ? result.body.id : '',
    numbers,
    where: typeof peak.where === 'string' ? peak.where : '',
    margins,
    orientation: recommended,
    warning: typeof result.warning === 'string' ? result.warning : '',
    loadTest: typeof result.loadTest === 'string' ? result.loadTest : '',
    pointMm,
    label,
    fieldHandle: typeof result.field === 'string' ? result.field : '',
    pathsMm: [],
    caption: 'Most stressed point',
    note: '',
    assumptions: stringsOf(result.assumptions),
    notChecked: stringsOf(result.notChecked),
  }
}

/**
 * `TODO/ui-210`: a finished `lighten_part` optimisation as the Analyse panel previews it, in the strength
 * card's shape so one template reads both. The figures are the tool's; the only arithmetic is the share
 * of the mass that is left. The peak is of a shape not in the project yet, so nothing is marked on the part.
 *
 * @param {any} result The tool's result.
 * @param {{ value: number, min: number, max: number } | null} margin
 * @returns {AnalysisCard | null} `null` for anything that is not a lightening.
 */
export function lightenPanelCardOf(result, margin) {
  const { beforeG, afterG } = result?.mass ?? {}
  if (!finite(beforeG) || !finite(afterG) || !finite(result.stress?.peakMPa)) return null
  /** @type {CardNumber[]} */
  const numbers = [
    { label: 'New mass', value: `${three(afterG)} g` },
    { label: 'Old mass', value: `${three(beforeG)} g` },
    { label: 'Kept', value: `${Math.round((afterG / beforeG) * 100)} %` },
    { label: 'Peak stress', value: `${three(result.stress.peakMPa)} MPa` },
  ]
  if (finite(result.load?.newtons)) numbers.push({ label: 'Load', value: `${three(result.load.newtons)} N` })
  return {
    title: 'Lighten',
    whereLead: 'Most stressed',
    bodyId: typeof result.original?.id === 'string' ? result.original.id : '',
    numbers,
    where: typeof result.stress.where === 'string' ? result.stress.where : '',
    margins: margin === null ? [] : [{ material: String(result.material?.name ?? ''), value: `${marginText(margin.value)} (${marginText(margin.min)} to ${marginText(margin.max)})` }],
    orientation: 'and pulled across the layers, its weakest way',
    warning: typeof result.warning === 'string' ? result.warning : '',
    loadTest: typeof result.loadTest === 'string' ? result.loadTest : '',
    pointMm: null,
    label: '',
    fieldHandle: '',
    pathsMm: [],
    caption: '',
    // Pockets that move more than the mesh would, or of a mesh, the support it needs (`TODO/FIND-core-197`) and a
    // peak from coarse cells (`TODO/FIND-core-175`).
    note: stringsOf([result.lands?.moves, result.support?.line, result.stress.caution]).join(' '),
    // Which peak is which, when the highest is not clear of the held and loaded faces (`TODO/core-186`).
    footnote: typeof result.stress.clearNote === 'string' ? result.stress.clearNote : '',
    assumptions: stringsOf(result.assumptions),
    notChecked: stringsOf(result.notChecked),
  }
}

/**
 * What Apply would put in the project, in the tool's own line (`TODO/FIND-ai-086`): pockets a person can edit, or a
 * mesh and why. The panel shows it above the masses.
 *
 * @param {any} result The tool's result.
 * @returns {{ as: 'features' | 'mesh', line: string } | null}
 */
export function landsLineOf(result) {
  const { as, line } = result?.lands ?? {}
  return (as === 'features' || as === 'mesh') && typeof line === 'string' ? { as, line } : null
}

/**
 * What the toast says once a lightened body has landed (`TODO/ui-210`).
 *
 * @param {any} result The tool's result.
 * @returns {string}
 */
export function lightenedToast(result) {
  return `Lightened: ${three(result.mass.beforeG)} g to ${three(result.mass.afterG)} g. Undo to put it back.`
}

/**
 * The card of an `analyse_hull` result (`TODO/ai-083`): the draught, freeboard, trim and GM with their
 * units, the hull speed, and the waterline to draw. The verdict is the tool's own stable or capsizes.
 *
 * @param {any} result
 * @returns {AnalysisCard | null}
 */
function hullCardOf(result) {
  const waterline = result.waterline
  const loops = (Array.isArray(waterline.loopsMm) ? waterline.loopsMm : []).filter(
    (/** @type {any} */ loop) => Array.isArray(loop) && loop.length >= 2 && loop.every((/** @type {any} */ point) => Array.isArray(point) && point.length === 3 && point.every(finite)),
  )
  if (loops.length === 0 || !finite(result.draughtMm)) return null
  /** @type {CardNumber[]} */
  const numbers = [{ label: 'Draught', value: `${three(result.draughtMm)} mm` }]
  if (finite(result.freeboardMm)) numbers.push({ label: 'Freeboard', value: `${three(result.freeboardMm)} mm` })
  if (finite(result.trimDeg)) {
    const end = typeof result.trim?.lowerEnd === 'string' && result.trim.lowerEnd !== 'level' ? `, ${result.trim.lowerEnd} end down` : ''
    numbers.push({ label: 'Trim', value: `${three(Math.abs(result.trimDeg))}°${end}` })
  }
  if (finite(result.stability?.gmTransverseMm)) numbers.push({ label: 'GM', value: `${three(result.stability.gmTransverseMm)} mm` })
  if (finite(result.hullSpeed?.knots)) numbers.push({ label: 'Hull speed', value: `${three(result.hullSpeed.knots)} knots` })
  // `TODO/ui-207`: the resistance and power line, at the speed the tool worked it for.
  const atSpeed = result.resistance?.atSpeed
  if (finite(atSpeed?.totalN) && finite(atSpeed?.effectivePowerW)) {
    const speed = finite(atSpeed.speedMPerS) ? ` at ${three(atSpeed.speedMPerS)} m/s` : ''
    numbers.push({ label: 'Resistance', value: `${three(atSpeed.totalN)} N${speed}` })
    numbers.push({ label: 'Effective power', value: `${three(atSpeed.effectivePowerW)} W` })
  }
  const at = waterline.labelPointMm
  const pointMm = Array.isArray(at) && at.length === 3 && at.every(finite) ? /** @type {Vec3} */ ([at[0], at[1], at[2]]) : /** @type {Vec3} */ (loops[0][0])
  return {
    title: 'Hull waterline',
    whereLead: 'Verdict:',
    bodyId: typeof waterline.bodyId === 'string' ? waterline.bodyId : typeof result.body?.id === 'string' ? result.body.id : '',
    numbers,
    where: result.verdict === 'capsizes' ? 'it capsizes' : 'stable',
    margins: [],
    orientation: '',
    warning: '',
    loadTest: '',
    pointMm,
    label: typeof waterline.label === 'string' ? waterline.label : `${three(result.draughtMm)} mm`,
    fieldHandle: '',
    pathsMm: loops.map((/** @type {number[][]} */ loop) => loop.map((point) => /** @type {Vec3} */ ([point[0], point[1], point[2]]))),
    caption: 'Waterline',
    note: typeof result.sealing === 'string' ? result.sealing : '',
    assumptions: stringsOf(result.assumptions),
    notChecked: stringsOf(result.notChecked),
  }
}

/**
 * @typedef {object} TippingCard
 * @property {string} bodyId
 * @property {'Stands' | 'Balances' | 'Falls' | 'Stable' | 'Capsizes' | 'Sinks'} verdict
 * @property {CardNumber[]} numbers Tip angle, the way it tips, the push that starts it and the centre of mass's height.
 * @property {string} summary The tool's own sentences, less the ones written for an agent (an edge id to quote).
 * @property {string[]} assumptions Word for word.
 * @property {string[]} notChecked Word for word.
 * @property {Vec3 | null} pointMm The middle of the edge it tips over (or the end it stands on); `null` with neither.
 * @property {Vec3[][]} pathsMm The edge it tips over, to draw; empty for an end.
 * @property {string} label The marker's label ("Tips at 16.7°").
 * @property {string} caption What the marker's ring names, for a screen reader.
 * @property {{ id: string, edge: string, angleDeg: number } | null} tilt The Tilt test hand-off, when the tool gave one.
 * @property {string} [note] A fixed line shown under the figures (a hull must be sealed), `TODO/ui-207`.
 */

/** @param {unknown} value @returns {value is Vec3} */
const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(finite)

/** @param {number} value @returns {string} Three significant figures with a true minus sign. */
const signed = (value) => three(value).replace('-', '\u2212')

/** Sentences of `analyse_tipping`'s summary that only an agent can act on: they name an edge id and a tool. */
const AGENT_ONLY = /describe_body|capture_view/

/**
 * `TODO/ui-206`: an `analyse_tipping` result as the Analyse panel shows it. Pure: the numbers and words
 * are the tool's, and the only arithmetic is the middle of the critical edge for the marker.
 *
 * @param {any} result
 * @returns {TippingCard | null} `null` for anything that is not a tipping result.
 */
export function tippingCardOf(result) {
  const verdict = result?.verdict
  if ((verdict !== 'stands' && verdict !== 'balances' && verdict !== 'falls') || !finite(result.tipAngleDeg)) return null
  const angle = `${signed(result.tipAngleDeg)}°`
  /** @type {CardNumber[]} */
  const numbers = [{ label: 'Tip angle', value: angle }]
  if (typeof result.tipsTowards?.words === 'string') numbers.push({ label: 'Tips', value: result.tipsTowards.words })
  if (finite(result.pushFraction)) numbers.push({ label: 'Push to tip', value: `${three(result.pushFraction)} × its weight` })
  if (finite(result.centreOfMassHeightMm)) numbers.push({ label: 'Centre of mass height', value: `${three(result.centreOfMassHeightMm)} mm` })

  const critical = result.critical
  /** @type {Vec3 | null} */
  let pointMm = null
  /** @type {Vec3[][]} */
  let pathsMm = []
  if (critical?.kind === 'edge' && isPoint(critical.fromMm) && isPoint(critical.toMm)) {
    const [from, to] = [critical.fromMm, critical.toMm]
    pointMm = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]
    pathsMm = [[[from[0], from[1], from[2]], [to[0], to[1], to[2]]]]
  } else if (isPoint(critical?.pointMm)) {
    pointMm = [critical.pointMm[0], critical.pointMm[1], critical.pointMm[2]]
  }

  const summary = (typeof result.summary === 'string' ? result.summary : '')
    .split(/(?<=\.)\s+/)
    .filter((/** @type {string} */ sentence) => !AGENT_ONLY.test(sentence))
    .join(' ')
  const tilt = result.tilt
  const strings = (/** @type {unknown} */ list) => (Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : [])
  return {
    bodyId: typeof result.body?.id === 'string' ? result.body.id : '',
    verdict: verdict === 'stands' ? 'Stands' : verdict === 'balances' ? 'Balances' : 'Falls',
    numbers,
    summary,
    assumptions: strings(result.assumptions),
    notChecked: strings(result.notChecked),
    pointMm,
    pathsMm,
    label: verdict === 'falls' ? 'Falls this way' : `Tips at ${angle}`,
    caption: 'Tipping edge',
    tilt: tilt && typeof tilt.id === 'string' && typeof tilt.edge === 'string' && finite(tilt.angleDeg) ? { id: tilt.id, edge: tilt.edge, angleDeg: tilt.angleDeg } : null,
  }
}

/**
 * `TODO/ui-207`: an `analyse_hull` result as the Analyse panel shows it, in the same shape as the tipping
 * card so one layout reads both. The figures come from `hullCardOf` (the Assistant's own card), so the two
 * readers agree; a hull that sinks gets its weight and the most it can carry and nothing to draw. The
 * sealing line is lifted out of the summary into `note`, so the panel can always show it.
 *
 * @param {any} result
 * @returns {TippingCard | null} `null` for anything that is not a hull result.
 */
export function hullPanelCardOf(result) {
  const strings = (/** @type {unknown} */ list) => (Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : [])
  const sealing = typeof result?.sealing === 'string' ? result.sealing : ''
  const summary = (typeof result?.summary === 'string' ? result.summary : '').replace(sealing, '').trim()
  const bodyId = typeof result?.body?.id === 'string' ? result.body.id : ''
  if (result?.verdict === 'sinks' && finite(result.massKg) && finite(result.maxDisplacementKg)) {
    return {
      bodyId,
      verdict: 'Sinks',
      numbers: [
        { label: 'Weight', value: `${three(result.massKg)} kg` },
        { label: 'Most it can carry', value: `${three(result.maxDisplacementKg)} kg` },
      ],
      summary,
      assumptions: strings(result.assumptions),
      notChecked: strings(result.notChecked),
      pointMm: null,
      pathsMm: [],
      label: '',
      caption: 'Waterline',
      tilt: null,
      note: sealing,
    }
  }
  const card = result?.waterline && typeof result.waterline === 'object' ? hullCardOf(result) : null
  if (card === null || (result.verdict !== 'stable' && result.verdict !== 'capsizes')) return null
  return {
    bodyId: card.bodyId,
    verdict: result.verdict === 'stable' ? 'Stable' : 'Capsizes',
    numbers: card.numbers,
    summary,
    assumptions: strings(result.assumptions),
    notChecked: strings(result.notChecked),
    pointMm: card.pointMm,
    pathsMm: card.pathsMm,
    label: card.label,
    caption: card.caption,
    tilt: null,
    note: sealing,
  }
}

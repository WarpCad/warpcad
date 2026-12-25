// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `analyse_hull` (`TODO/ai-083`): "here is my hull, the battery goes here, the motor there: where is
 * the waterline, and will it tip?" A thin wrapper over `core-147`'s hydrostatics
 * (`src/core/analysis/hydro/hydrostatics.js`: the rest position of a hull carrying point masses,
 * its draught, trim, freeboard and metacentric height), stability (the righting-arm curve) and
 * resistance (hull speed and a friction-plus-waves estimate), plus the waterline as a drawing
 * (`waterline.js`) for the result card's **Show on part**.
 *
 * ## What the tool decides, and says so
 *
 * - **The hull** is one body, modelled upright with its keel down (Z up), its length along X or Y
 *   (the longer). Anything that is not a closed solid is refused with the core's sentence.
 * - **The masses** are the boat's whole weight, the hull's own included. Each is a weight in
 *   kilograms and a place: a point (`positionMm`), a body's centre (`bodyId`), or, with neither, the
 *   hull's own centre. A body in the project has no mass of its own (the document records shape, not
 *   material), so the person gives it.
 * - **Water** is fresh (1000 kg/m³) unless it says salt (1025 kg/m³); without a speed the figures are
 *   at hull speed, and the result says so.
 * - **A hull that sinks** is an answer, not a refusal: it floats nowhere, and the most it can carry is
 *   given. One that capsizes gets its figures at the last position tried and says so.
 *
 * It states the sealing line an FDM hull needs and makes no claim at all about the strength of the
 * hull's skin. Read-only. Units: millimetres, kilograms, degrees, knots, metres per second, newtons,
 * watts; points in world millimetres.
 *
 * @module ai/tools/hull
 */

import { floatingPosition, hullOf, FRESH_WATER_DENSITY_KG_M3, SEA_WATER_DENSITY_KG_M3 } from '../../core/analysis/hydro/hydrostatics.js'
import { hullSpeedOf, resistanceCurve } from '../../core/analysis/hydro/resistance.js'
import { rightingArmCurve } from '../../core/analysis/hydro/stability.js'
import { simplifyLoops, waterlineLoopsOf } from '../../core/analysis/hydro/waterline.js'
import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */

/** Kinematic viscosity of sea water at 15 °C, 35 ‰, m²/s (the ITTC reference figure, 1.1883e-6, rounded). */
const SEA_WATER_VISCOSITY_M2_S = 1.19e-6
/** The fixed line: a printed hull is not watertight until it is sealed. */
const SEALING_LINE =
  'An FDM-printed hull must be sealed: layer lines and infill pass water, so coat the hull (epoxy or a marine resin, or a sealing primer) and test it for leaks in a bath before the electronics go in.'
/** Heels the righting-arm curve is sampled at, degrees. */
const HEELS_DEG = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90]
/** How far along hull speed the resistance table goes. */
const SPEED_FRACTIONS = [0.25, 0.5, 0.75, 1]

/** @param {number} value @returns {number} Five significant figures. */
const sig = (value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(5)) + 0)
/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))
/** @param {unknown} value @returns {value is number} */
const finite = (value) => typeof value === 'number' && Number.isFinite(value)

/** `TODO/ai-087`: a hundredth of a millimetre is past what a drawn waterline can show. */
const fixed2 = (/** @type {number} */ value) => Math.round(value * 100) / 100 + 0

/** `TODO/ai-087`: how far the drawn waterline may stray from the true one, and how many points it may have in all. */
const WATERLINE_THINNING = Object.freeze({ toleranceMm: 0.1, maxPoints: 240 })

/**
 * Every number rounded to five significant figures.
 *
 * @param {any} value
 * @returns {any}
 */
function rounded(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) : value
  if (Array.isArray(value)) return value.map((entry) => rounded(entry))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, rounded(entry)]))
  return value
}

/**
 * The mass list as the core wants it: a weight and a place each. Shared with `analyse_tipping`
 * (`./tipping.js`, `TODO/ai-085`), which takes the same masses.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {any[]} masses
 * @param {Vec3} hullCentreMm Where a mass with no place sits, world mm.
 * @param {string} [ownCentre] That place in words, for the assumptions.
 * @returns {{ points: { massKg: number, positionMm: Vec3 }[], described: string[] } | { error: string }}
 */
export function pointMassesOf(document, masses, hullCentreMm, ownCentre = "the hull's own centre") {
  /** @type {{ massKg: number, positionMm: Vec3 }[]} */
  const points = []
  /** @type {string[]} */
  const described = []
  for (const [index, entry] of masses.entries()) {
    const label = `Mass ${index + 1}`
    if (!finite(entry?.massKg) || !(entry.massKg > 0)) return { error: `${label}: massKg must be a weight in kilograms greater than zero.` }
    if (entry.bodyId !== undefined && entry.positionMm !== undefined) {
      return { error: `${label} names a place twice: give either bodyId (its centre is used) or positionMm, not both.` }
    }
    if (entry.positionMm !== undefined) {
      if (!Array.isArray(entry.positionMm) || entry.positionMm.length !== 3 || !entry.positionMm.every(finite)) {
        return { error: `${label}: positionMm must be three finite numbers [x, y, z] in millimetres.` }
      }
      points.push({ massKg: entry.massKg, positionMm: [entry.positionMm[0], entry.positionMm[1], entry.positionMm[2]] })
      described.push(`${text(entry.massKg)} kg at (${entry.positionMm.map(text).join(', ')}) mm`)
    } else if (entry.bodyId !== undefined) {
      const found = findBody(document, entry.bodyId)
      if (found.reason !== undefined) return { error: `${label}: ${found.reason}` }
      const measured = massPropertiesOf(found.body.geometry)
      if (!measured.ok) return { error: `${label}: ${entry.bodyId} cannot be located: ${measured.reason}` }
      const at = measured.centroidMm
      points.push({ massKg: entry.massKg, positionMm: [at[0], at[1], at[2]] })
      described.push(`${text(entry.massKg)} kg at the centre of ${entry.bodyId}, (${at.map(text).join(', ')}) mm`)
    } else {
      points.push({ massKg: entry.massKg, positionMm: [hullCentreMm[0], hullCentreMm[1], hullCentreMm[2]] })
      described.push(`${text(entry.massKg)} kg at ${ownCentre}, (${hullCentreMm.map(text).join(', ')}) mm`)
    }
  }
  return { points, described }
}

/** @returns {Tool} */
export function createHullTool() {
  return {
    name: 'analyse_hull',
    description:
      'Read-only waterline, stability and speed for a model boat (TODO/ai-083): "here is my hull, the battery goes here: where is the waterline, and will it tip?". ids is ONE hull body, modelled upright with its keel down (Z up) ' +
      'and its length along X or Y. masses is the boat\u2019s whole weight, the hull\u2019s own included: each entry is massKg in kilograms plus a place, either positionMm (world millimetres) or bodyId (that body\u2019s centre), ' +
      'or neither, which puts it at the hull\u2019s own centre. Ask the user for the weights and where the battery and motor sit rather than guess. water is fresh (1000 kg per cubic metre, the default) or salt (1025). ' +
      'speedMPerS (metres per second, optional) asks for the resistance and power at that speed; without it the figures are at hull speed. ' +
      'Returns the draught and freeboard in millimetres, trim and heel in degrees with the lower end named, GM in millimetres with a plain verdict (stable or capsizes), the righting arm, hull speed in knots and metres per second, ' +
      'and resistance in newtons and effective power in watts (the power the propeller must put into the water, before propeller and motor losses). A hull that sinks is answered, with the most it can carry. ' +
      'It carries the fixed line that an FDM-printed hull must be sealed, and makes no claim about the strength of the hull\u2019s skin. Quote the assumptions and notChecked.',
    inputSchema: objectSchema(
      {
        ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one hull body id from describe_scene.' },
        masses: {
          type: 'array',
          minItems: 1,
          description: 'Everything the boat weighs, the hull itself included, each with a weight and a place.',
          items: objectSchema(
            {
              massKg: { type: 'number', description: 'The weight of this item, in kilograms (a 150 g battery is 0.15).' },
              positionMm: vectorSchema(3, 'Where its centre sits, [x, y, z] in world millimetres. Give this or bodyId.'),
              bodyId: { type: 'string', description: 'The id of a body in the project whose centre is where this mass sits (a battery block). Give this or positionMm; with neither, the hull\u2019s own centre.' },
            },
            ['massKg'],
          ),
        },
        water: { type: 'string', enum: ['fresh', 'salt'], description: 'fresh (1000 kg per cubic metre) or salt (1025). Default fresh, and the result says so.' },
        speedMPerS: { type: 'number', description: 'The speed to give resistance and power at, in metres per second (1 m/s is about 1.94 knots). Default hull speed, and the result says so.' },
      },
      ['ids', 'masses'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const ids = Array.isArray(input.ids) ? input.ids : []
      if (ids.length !== 1) {
        return {
          error:
            ids.length === 0
              ? 'Name one hull body: analyse_hull reads exactly one hull in ids. Call describe_scene for the ids there are.'
              : `analyse_hull reads one hull body at a time; ${ids.length} ids were given. Name the hull in ids, and give the other bodies' weights in masses.`,
        }
      }
      if (!Array.isArray(input.masses) || input.masses.length === 0) {
        return { error: 'Give the boat\u2019s masses: at least one entry with massKg, the hull\u2019s own weight and what is aboard, so there is a weight to float.' }
      }
      const waterType = input.water ?? 'fresh'
      if (waterType !== 'fresh' && waterType !== 'salt') return { error: 'water must be fresh or salt.' }
      if (input.speedMPerS !== undefined && !(finite(input.speedMPerS) && input.speedMPerS > 0)) {
        return { error: 'speedMPerS must be a speed in metres per second greater than zero.' }
      }
      const densityKgM3 = waterType === 'salt' ? SEA_WATER_DENSITY_KG_M3 : FRESH_WATER_DENSITY_KG_M3

      const found = findBody(ctx.document, ids[0])
      if (found.reason !== undefined) return { error: found.reason }
      const hull = found.body
      const hullMass = massPropertiesOf(hull.geometry)
      if (!hullMass.ok) return { error: `The hull cannot be floated: ${hullMass.reason}` }
      const placed = pointMassesOf(ctx.document, input.masses, hullMass.centroidMm)
      if ('error' in placed) return { error: placed.error }
      const totalKg = placed.points.reduce((sum, entry) => sum + entry.massKg, 0)

      const floated = floatingPosition(hull.geometry, placed.points, { waterDensityKgM3: densityKgM3 })
      const assumptions = [
        waterType === 'fresh' && input.water === undefined
          ? `Fresh water (${densityKgM3} kg/m³) was assumed; pass water: "salt" for the sea (${SEA_WATER_DENSITY_KG_M3} kg/m³).`
          : `${waterType === 'salt' ? 'Salt' : 'Fresh'} water, ${densityKgM3} kg/m³.`,
        'The hull floats upright with its keel down, in still water; the masses above are all the weight, each a point at the place given.',
        'The body is read as its outer shell. A hull open at the deck floats like the closed shape until the deck edge goes under, and then fills.',
        ...placed.described.map((line, index) => `Mass ${index + 1}: ${line}.`),
      ]
      const notChecked = [
        'Waves, wind, a turn under power, a person\u2019s hand on the side: only still water and a steady speed are considered.',
        'Leaks and sealing: a printed hull passes water through its layers unless it is sealed, and no leak is modelled.',
        'The strength of the hull\u2019s skin and its joints: no claim is made about whether it holds.',
        'The propeller, its efficiency and the motor: power is the effective power the hull needs, not the power the motor draws.',
      ]
      const water = { type: waterType, densityKgM3, assumed: input.water === undefined }

      if (!floated.ok) {
        if ('sinks' in floated && floated.sinks === true) {
          const maxKg = /** @type {any} */ (floated).maxDisplacementKg
          return rounded({
            body: { id: hull.id, op: hull.op },
            floats: false,
            verdict: 'sinks',
            massKg: totalKg,
            maxDisplacementKg: maxKg,
            water,
            reason: floated.reason,
            summary: `It sinks: ${text(totalKg)} kg is more than the hull can displace before water comes over the deck edge, ${text(maxKg)} kg in ${waterType} water. Lighten it by ${text(totalKg - maxKg)} kg or more, or raise the sides. ${SEALING_LINE}`,
            sealing: SEALING_LINE,
            assumptions,
            notChecked,
          })
        }
        return { error: floated.reason }
      }

      const welded = hullOf(hull.geometry)
      const plane = floated.waterplane
      const axis = floated.lengthAxis
      const lowerEnd = Math.abs(floated.trimDeg) < 0.005 ? 'level' : `${floated.trimDeg > 0 ? '+' : '-'}${axis}`
      const lengthMm = plane.lengthMm
      const differenceMm = Math.tan((Math.abs(floated.trimDeg) * Math.PI) / 180) * lengthMm
      const gm = floated.gmTransverseMm
      const stable = floated.stable
      const plain = stable
        ? `Stable: GM is ${text(gm)} mm above zero, so it rights itself when it rolls (${text((gm / plane.beamMm) * 100)} % of the waterline beam; a small GM rolls slowly and is easily upset).`
        : `It capsizes: GM is ${text(gm)} mm, below zero, so the centre of gravity is above the metacentre and it rolls over. Lower the weight, move it to the keel, or widen the hull.`

      // The waterline, as the loops of the water's plane on the hull's outside.
      let waterline = null
      if (welded.ok) {
        const offset = plane.normal[0] * plane.pointMm[0] + plane.normal[1] * plane.pointMm[1] + plane.normal[2] * plane.pointMm[2]
        const loops = waterlineLoopsOf(welded.hull, plane.normal, offset)
        if (loops.length > 0) {
          const across = welded.hull.transverseAxis
          const along = welded.hull.lengthAxis
          let best = loops[0][0]
          for (const point of loops[0]) {
            const better = point[across] > best[across] + 1e-6 || (Math.abs(point[across] - best[across]) <= 1e-6 && Math.abs(point[along] - plane.pointMm[along]) < Math.abs(best[along] - plane.pointMm[along]))
            if (better) best = point
          }
          waterline = {
            bodyId: hull.id,
            // `TODO/ai-087`: thinned and rounded, so an agent can write them back into capture_view's marker.
            loopsMm: simplifyLoops(loops, WATERLINE_THINNING).map((loop) => loop.map((point) => /** @type {Vec3} */ (point.map(fixed2)))),
            labelPointMm: best,
            label: `${text(floated.draughtMm)} mm draught`,
            note: 'The water\u2019s plane meeting the hull\u2019s outside, as closed outlines in world millimetres. To see it in a picture, call capture_view with marker: { pointMm: labelPointMm, label, pathsMm: loopsMm }.',
          }
        }
      }

      // Will it tip: the righting arm as it heels (trim held at its rest value).
      /** @type {any} */
      let rightingArm = null
      if (stable) {
        const curve = rightingArmCurve(hull.geometry, placed.points, { waterDensityKgM3: densityKgM3, heelsDeg: HEELS_DEG })
        if (curve.ok) {
          rightingArm = {
            maxGzMm: curve.maxGzMm,
            heelAtMaxGzDeg: curve.heelAtMaxGzDeg,
            vanishingHeelDeg: curve.vanishingHeelDeg,
            deckEdgeUnderAtHeelDeg: curve.deckEdgeHeelDeg,
            pointsMm: curve.points.map((entry) => ({ heelDeg: entry.heelDeg, gzMm: entry.gzMm })),
            note: 'GZ is the righting lever in millimetres at each heel, positive where the hull pushes itself back upright; trim is held at its rest value.',
            warnings: curve.warnings,
          }
        }
      }

      // Hull speed and what it takes to go.
      const hullSpeed = hullSpeedOf(lengthMm)
      if (!hullSpeed.ok) return { error: hullSpeed.reason }
      const speedAssumed = input.speedMPerS === undefined
      const speed = speedAssumed ? hullSpeed.metresPerSecond : input.speedMPerS
      const speeds = [...new Set([...SPEED_FRACTIONS.map((fraction) => fraction * hullSpeed.metresPerSecond), speed])].sort((a, b) => a - b)
      const resistance = resistanceCurve(
        {
          lengthWaterlineMm: lengthMm,
          wettedAreaMm2: floated.wettedAreaMm2,
          displacementKg: floated.displacementKg,
          waterDensityKgM3: densityKgM3,
          ...(waterType === 'salt' ? { kinematicViscosityM2s: SEA_WATER_VISCOSITY_M2_S } : {}),
        },
        { speedsMs: speeds },
      )
      if (!resistance.ok) return { error: resistance.reason }
      const pointAt = (/** @type {number} */ wanted) => resistance.points.find((entry) => Math.abs(entry.speedMs - wanted) < 1e-12) ?? resistance.points[0]
      const at = pointAt(speed)
      const row = (/** @type {import('../../core/analysis/hydro/resistance.js').ResistancePoint} */ entry) => ({
        speedMPerS: entry.speedMs,
        speedKnots: entry.speedKnots,
        speedOverHullSpeed: entry.speedOverHullSpeed,
        frictionN: entry.frictionN,
        waveN: entry.waveN,
        totalN: entry.totalN,
        effectivePowerW: entry.effectivePowerW,
      })

      const trimSentence =
        lowerEnd === 'level'
          ? 'level fore and aft'
          : `trimmed ${text(Math.abs(floated.trimDeg))}° with the ${lowerEnd} end ${text(differenceMm)} mm lower in the water than the other`
      const parts = [
        `Floats ${trimSentence}: draught ${text(floated.draughtMm)} mm, freeboard ${text(floated.freeboardMm)} mm, ${text(totalKg)} kg in ${waterType} water.`,
        stable ? `Stable (GM ${text(gm)} mm).` : `It capsizes (GM ${text(gm)} mm).`,
        Math.abs(floated.heelDeg) >= 0.05 ? `It sits heeled ${text(Math.abs(floated.heelDeg))}° (an off-centre weight).` : '',
        floated.freeboardMm < 0 ? `The deck edge is under water: it will take water over the side.` : '',
        `Hull speed ${text(hullSpeed.knots)} knots (${text(hullSpeed.metresPerSecond)} m/s); at ${text(at.speedMs)} m/s the hull needs about ${text(at.totalN)} N, ${text(at.effectivePowerW)} W of effective power${speedAssumed ? ' (hull speed, assumed)' : ''}.`,
        SEALING_LINE,
      ].filter((line) => line !== '')

      /** @type {Record<string, any>} */
      const out = {
        body: { id: hull.id, op: hull.op },
        floats: true,
        verdict: stable ? 'stable' : 'capsizes',
        massKg: totalKg,
        water,
        centreOfGravityMm: floated.centreOfGravityMm,
        centreOfBuoyancyMm: floated.centreOfBuoyancyMm,
        draughtMm: floated.draughtMm,
        freeboardMm: floated.freeboardMm,
        trimDeg: floated.trimDeg,
        heelDeg: floated.heelDeg,
        trim: { deg: floated.trimDeg, lowerEnd, differenceMm, note: `Positive degrees put the +${axis} end down; the difference is the two ends' draughts over the ${text(lengthMm)} mm waterline.` },
        displacedVolumeMm3: floated.displacedVolumeMm3,
        wettedAreaMm2: floated.wettedAreaMm2,
        waterplane: { lengthMm, beamMm: plane.beamMm, areaMm2: plane.areaMm2 },
        stability: {
          gmTransverseMm: gm,
          gmLongitudinalMm: floated.gmLongitudinalMm,
          kbMm: floated.kbMm,
          kgMm: floated.kgMm,
          bmTransverseMm: floated.bmTransverseMm,
          verdict: stable ? 'stable' : 'capsizes',
          plain,
          ...(rightingArm === null ? {} : { rightingArm }),
        },
        hullSpeed: { knots: hullSpeed.knots, metresPerSecond: hullSpeed.metresPerSecond, froude: hullSpeed.froude, waterlineLengthMm: lengthMm },
        resistance: {
          atSpeed: { ...row(at), speedAssumed },
          table: resistance.points.filter((entry) => SPEED_FRACTIONS.some((fraction) => Math.abs(entry.speedMs - fraction * hullSpeed.metresPerSecond) < 1e-9)).map(row),
          warnings: resistance.warnings,
          note: 'Effective power is resistance times speed: what the propeller must put into the water. The motor draws more, by the propeller\u2019s and drive\u2019s efficiency. The wave term is a rough fit; see warnings.',
        },
        summary: parts.join(' '),
        sealing: SEALING_LINE,
        warnings: floated.warnings,
        assumptions,
        notChecked,
      }
      const result = rounded(out)
      if (waterline !== null) result.waterline = waterline
      return result
    },
  }
}

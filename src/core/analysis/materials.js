// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The material and print model for FDM parts (`TODO/FIND-core-136`): for a material, a build
 * direction and a stress direction, the modulus, an allowable stress and strain, a softening
 * temperature, and allowables for a load held for months and for a cyclic load. Every figure is
 * a {@link Figure}, a value with a range and the source it came from, so a tool can say "between
 * 30 and 45 MPa" and name where that came from. The cited table is `./materialData.js`.
 *
 * ## The orientation rule
 *
 * An FDM part is treated as transversely isotropic: the same in every direction within a layer,
 * weaker across the layers. Let c² be the squared cosine of the angle between the stress
 * direction and the build direction (both in the body's frame, any length, either sign). Along
 * the beads (in the layer plane) c² = 0; straight across the layers c² = 1. For an across-layer
 * factor k (the across-layer figure over the in-plane one), the oriented figure is the in-plane
 * one times
 *
 *     f(c²) = 1 / ((1 − c²) + c² / k)
 *
 * which is the harmonic (compliance-weighted) interpolation: 1 at c² = 0, k at c² = 1, and
 * 2k / (1 + k) at 45°. For a modulus it is the off-axis modulus of a transversely isotropic
 * solid, 1/E(θ) = cos⁴θ/E₁ + sin⁴θ/E₂ + (1/G − 2ν/E₁)·cos²θ·sin²θ, in the special case where
 * the shear term equals 1/E₁ + 1/E₂, so it needs no shear modulus we do not have. It falls
 * monotonically with the angle, and lies below the straight line in c², so it leans cautious.
 *
 * **Limits.** It is a first-order model, not a failure criterion. It takes one stress direction
 * (uniaxial), not a stress tensor; it ignores shear between layers, which can make a measured
 * 15–45° coupon weaker than this curve; it treats the in-plane raster as isotropic, though a
 * single-direction raster is not; and the across-layer factor itself depends on the printer,
 * temperature, cooling and layer time far more than on the plastic. Use the range, not the value.
 *
 * ## Ranges
 *
 * Every function here is monotonic in each input, so the range is the function of the inputs'
 * low ends and of their high ends (`min` from every `min`, `max` from every `max`; a ratio takes
 * the opposite end of its divisor).
 *
 * ## What "allowable" means here
 *
 * The oriented short-term tensile strength of a solid (100 % infill) printed part, with **no
 * safety factor applied** (`safetyFactorApplied: false`); the caller states and applies its own.
 * The sustained allowable is that times the creep knock-down, the fatigue allowable that times the
 * fatigue knock-down. The allowable strain is the oriented strength over the oriented modulus:
 * the linear strain at which the strength is reached, which is below the datasheet's elongation.
 *
 * ## Units
 *
 * Megapascals, degrees Celsius, strain as a plain ratio (0.02 is 2 %), density in tonnes per
 * mm³ for the N–mm–MPa system the analysis code uses (`docs/decisions/3d-print-analysis.md`,
 * Physics); the table stores g/cm³ and {@link gPerCm3ToTonnePerMm3} converts at the boundary.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/materials
 */

import { MATERIALS } from './materialData.js'

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('./materialData.js').Figure} Figure */
/** @typedef {import('./materialData.js').MaterialRow} MaterialRow */
/** @typedef {import('./massProperties.js').Refusal} Refusal */

/**
 * @typedef {object} RangeOnly A value with a range, no source (a modelling factor).
 * @property {number} value
 * @property {number} min
 * @property {number} max
 */

/**
 * The print settings that scale a section's stiffness.
 *
 * @typedef {object} PrintSettings
 * @property {number} infillPercent 0–100.
 * @property {number} wallCount Perimeters per side, a whole number ≥ 0.
 * @property {number} lineWidthMm The extrusion width, mm.
 * @property {number} thicknessMm The section's depth in the direction it bends, mm.
 */

/**
 * @typedef {object} SectionFactors
 * @property {true} ok
 * @property {RangeOnly} axial Multiplies E·A of the solid section.
 * @property {RangeOnly} bending Multiplies E·I of the solid section.
 * @property {number} wallFraction The share of the depth that is solid wall, 0–1.
 * @property {string[]} assumptions
 */

/**
 * @typedef {object} AllowablesRequest
 * @property {string} material An id from {@link knownMaterials}, any case.
 * @property {Readonly<Vec3>} buildDirection The printer's +Z in the body's frame; any non-zero length.
 * @property {Readonly<Vec3>} stressDirection The direction of the (uniaxial) stress in the body's frame.
 * @property {number} [temperatureC] The part's service temperature, °C.
 * @property {PrintSettings} [print] Infill and walls; leave out for a solid part.
 */

/**
 * @typedef {object} Allowables
 * @property {true} ok
 * @property {string} materialId
 * @property {string} name
 * @property {number} layerAngleDeg The stress direction's angle from the layer plane: 0 along the beads, 90 across the layers.
 * @property {Figure} modulusMpa Oriented, solid.
 * @property {Figure} allowableStressMpa Oriented short-term strength, no safety factor.
 * @property {Figure} allowableStrain Oriented strength over oriented modulus, a ratio.
 * @property {Figure} softeningTemperatureC The heat-deflection temperature.
 * @property {Figure} sustainedAllowableStressMpa The allowable under a load held for months.
 * @property {Figure} fatigueAllowableStressMpa The allowable under a cyclic load.
 * @property {Figure} densityTonnePerMm3
 * @property {SectionFactors | null} section The infill and wall factors, when `print` was given.
 * @property {{ axial: Figure, bending: Figure } | null} effectiveModulusMpa The modulus times the section factors, when `print` was given.
 * @property {boolean} softened The temperature is at or above the softening point.
 * @property {string} [reason] Why every allowable is zero, when `softened`.
 * @property {false} safetyFactorApplied
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 */

/** @typedef {Allowables | Refusal} AllowablesResult */

/** The infill exponents: the core's modulus is ρⁿ of the solid's (see {@link printedSectionFactors}). */
const INFILL_EXPONENT = Object.freeze({ value: 2, low: 1, high: 2.2 })

const INFILL_SOURCE =
  'Walls solid; infill core modulus = ρⁿ of solid, n = 2 (value), range n 1 (rule of mixtures, upper bound) to 2.2. ' +
  'n fitted here to Bean, Lopez-Anido & Vel 2022, "Numerical Modeling and Experimental Investigation of Effective Elastic ' +
  'Properties of the 3D Printed Gyroid Infill", Appl. Sci. 12(4) 2180, Table 1 (gyroid PLA: 191, 520, 1420, 2300 MPa at 25, 51, ' +
  '75, 94 % density, giving n 1.7–2.2), https://doi.org/10.3390/app12042180, retrieved 2026-12-22'

/**
 * g/cm³ to tonnes per mm³, the mass-density unit of the N–mm–MPa system. 1 g/cm³ = 1e-9 t/mm³.
 *
 * @param {number} gPerCm3
 * @returns {number} t/mm³
 */
export function gPerCm3ToTonnePerMm3(gPerCm3) {
  return gPerCm3 * 1e-9
}

/**
 * Tonnes per mm³ to g/cm³; the inverse of {@link gPerCm3ToTonnePerMm3}.
 *
 * @param {number} tonnePerMm3
 * @returns {number} g/cm³
 */
export function tonnePerMm3ToGPerCm3(tonnePerMm3) {
  return tonnePerMm3 * 1e9
}

/**
 * A percentage (a slicer's "20 %") to a fraction (0.2).
 *
 * @param {number} percent
 * @returns {number}
 */
export function percentToFraction(percent) {
  return percent / 100
}

/**
 * The ids of the materials in the table, in table order.
 *
 * @returns {string[]}
 */
export function knownMaterials() {
  return Object.keys(MATERIALS)
}

/**
 * A material's table row by id, in any case, or a refusal that lists the known ids.
 *
 * @param {string} id
 * @returns {{ ok: true, material: MaterialRow } | (Refusal & { known: string[] })}
 */
export function materialOf(id) {
  const key = String(id ?? '').trim().toLowerCase()
  const row = Object.prototype.hasOwnProperty.call(MATERIALS, key) ? MATERIALS[key] : undefined
  if (row) return { ok: true, material: row }
  const known = knownMaterials()
  return {
    ok: false,
    reason: `No material "${id}" in the table. Known materials: ${known.join(', ')}.`,
    known,
  }
}

/**
 * @param {Readonly<Vec3>} v
 * @returns {number | null} |v|², or `null` when a component is not finite.
 */
function lengthSquared(v) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) return null
  return v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
}

/**
 * The orientation factor for a stress direction (see the module comment, "The orientation rule"):
 * `1 / ((1 − c²) + c² / k)`, where c is the cosine of the angle between the stress direction and
 * the build direction and k the across-layer factor. 1 along the beads, k across the layers.
 *
 * @param {Readonly<Vec3>} buildDirection Any non-zero length; the sign does not matter.
 * @param {Readonly<Vec3>} stressDirection Any non-zero length; the sign does not matter.
 * @param {number} acrossLayerFactor k, in (0, 1].
 * @returns {{ ok: true, factor: number, layerAngleDeg: number } | Refusal}
 */
export function layerFactor(buildDirection, stressDirection, acrossLayerFactor) {
  const bb = lengthSquared(buildDirection)
  if (bb === null) return { ok: false, reason: 'The build direction needs three finite numbers.' }
  if (bb === 0) return { ok: false, reason: 'The build direction has zero length; give the printer’s +Z in the body’s frame.' }
  const ss = lengthSquared(stressDirection)
  if (ss === null) return { ok: false, reason: 'The stress direction needs three finite numbers.' }
  if (ss === 0) return { ok: false, reason: 'The stress direction has zero length; give the direction the part is pulled or bent along.' }
  const k = acrossLayerFactor
  if (!(Number.isFinite(k) && k > 0 && k <= 1)) {
    return { ok: false, reason: `The across-layer factor must lie in (0, 1]; got ${k}.` }
  }
  const dot =
    buildDirection[0] * stressDirection[0] + buildDirection[1] * stressDirection[1] + buildDirection[2] * stressDirection[2]
  const c2 = Math.min(1, (dot * dot) / (bb * ss))
  const factor = 1 / (1 - c2 + c2 / k)
  const layerAngleDeg = (Math.asin(Math.sqrt(c2)) * 180) / Math.PI
  return { ok: true, factor, layerAngleDeg }
}

/**
 * How infill and walls scale a section's stiffness, for a section of depth `thicknessMm` with
 * `wallCount` perimeters of `lineWidthMm` on each face. **Walls are modelled as solid; the infill
 * core as a fraction of the solid's modulus**, ρⁿ with ρ the infill fraction: n = 2 as the value,
 * the range from n = 2.2 (low) to n = 1 (the rule of mixtures, which is an upper bound). The
 * exponent is fitted to measured gyroid PLA (`INFILL_SOURCE`); other patterns differ.
 *
 * With s = the core's share of the depth and e = ρⁿ, the solid section is scaled by
 * `1 − (1 − e)·s` axially and `1 − (1 − e)·s³` in bending (a sandwich: solid faces, a softer
 * core). A section no deeper than its two sets of walls is solid. First-order: it treats the
 * section as a plate (walls on the two faces it bends between), ignores top and bottom skins, and
 * does not scale strength.
 *
 * @param {PrintSettings} settings
 * @returns {SectionFactors | Refusal}
 */
export function printedSectionFactors(settings) {
  const { infillPercent, wallCount, lineWidthMm, thicknessMm } = settings ?? /** @type {PrintSettings} */ ({})
  if (!(Number.isFinite(infillPercent) && infillPercent >= 0 && infillPercent <= 100)) {
    return { ok: false, reason: `Infill must be between 0 and 100 %; got ${infillPercent}.` }
  }
  if (!(Number.isInteger(wallCount) && wallCount >= 0)) {
    return { ok: false, reason: `The wall count must be a whole number, 0 or more; got ${wallCount}.` }
  }
  if (!(Number.isFinite(lineWidthMm) && lineWidthMm > 0)) {
    return { ok: false, reason: `The line width must be more than 0 mm; got ${lineWidthMm}.` }
  }
  if (!(Number.isFinite(thicknessMm) && thicknessMm > 0)) {
    return { ok: false, reason: `The section thickness must be more than 0 mm; got ${thicknessMm}.` }
  }
  const rho = percentToFraction(infillPercent)
  const wallFraction = Math.min(1, (2 * wallCount * lineWidthMm) / thicknessMm)
  const core = 1 - wallFraction
  const core3 = core * core * core
  /** @param {number} n */
  const at = (n) => {
    const e = rho ** n
    return { axial: 1 - (1 - e) * core, bending: 1 - (1 - e) * core3 }
  }
  const value = at(INFILL_EXPONENT.value)
  const low = at(INFILL_EXPONENT.high)
  const high = at(INFILL_EXPONENT.low)
  const assumptions = [
    `Walls are modelled as solid (${wallCount} per face × ${lineWidthMm} mm, ${(wallFraction * 100).toFixed(1)} % of the ${thicknessMm} mm depth) and the infill core as a fraction ρⁿ of the solid's modulus (ρ = ${rho}, n = 2, range 1 to 2.2).`,
    'Sandwich rule: axial stiffness × (1 − (1 − ρⁿ)·s), bending stiffness × (1 − (1 − ρⁿ)·s³), s = the core share of the depth. Top and bottom skins are ignored; strength is not scaled.',
    INFILL_SOURCE,
  ]
  if (wallCount === 0 && rho === 0) assumptions.push('No walls and no infill: nothing carries load.')
  return {
    ok: true,
    axial: { value: value.axial, min: low.axial, max: high.axial },
    bending: { value: value.bending, min: low.bending, max: high.bending },
    wallFraction,
    assumptions,
  }
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @param {string} source
 * @returns {Figure}
 */
function figure(value, min, max, source) {
  return Object.freeze({ value, min, max, source })
}

/** @type {Figure} */
const ZERO = figure(0, 0, 0, 'zero: at or above the softening temperature')

/**
 * The oriented allowables of a printed part (see the module comment for the orientation rule, the
 * ranges and what "allowable" means). Refuses an unknown material (listing the known ones), a
 * zero-length or non-finite direction, a non-finite temperature and bad print settings.
 *
 * At or above the heat-deflection temperature's value every allowable is zero, with a `reason`.
 * Between its low end and its value, the low end of each allowable's range is zero. Below that,
 * temperature is not modelled: there is no derating for a warm part that has not softened.
 *
 * @param {AllowablesRequest} request
 * @returns {AllowablesResult}
 */
export function printedAllowables(request) {
  const found = materialOf(request?.material)
  if (!found.ok) return { ok: false, reason: found.reason }
  const m = found.material
  const { buildDirection, stressDirection, temperatureC, print } = request

  const kS = m.acrossLayerStrengthFactor
  const kE = m.acrossLayerModulusFactor
  const s = layerFactor(buildDirection, stressDirection, kS.value)
  if (!s.ok) return s
  const sLow = /** @type {{ factor: number }} */ (layerFactor(buildDirection, stressDirection, kS.min))
  const sHigh = /** @type {{ factor: number }} */ (layerFactor(buildDirection, stressDirection, kS.max))
  const e = /** @type {{ factor: number }} */ (layerFactor(buildDirection, stressDirection, kE.value))
  const eLow = /** @type {{ factor: number }} */ (layerFactor(buildDirection, stressDirection, kE.min))
  const eHigh = /** @type {{ factor: number }} */ (layerFactor(buildDirection, stressDirection, kE.max))

  if (temperatureC !== undefined && !Number.isFinite(temperatureC)) {
    return { ok: false, reason: `The temperature must be a number of °C; got ${temperatureC}.` }
  }

  /** @type {SectionFactors | null} */
  let section = null
  if (print !== undefined) {
    const f = printedSectionFactors(print)
    if (!f.ok) return f
    section = f
  }

  const T = m.tensileStrengthMpa
  const E = m.modulusMpa
  const hdt = m.heatDeflectionC
  const angle = `${s.layerAngleDeg.toFixed(1)}° from the layer plane`

  const modulusMpa = figure(
    E.value * e.factor,
    E.min * eLow.factor,
    E.max * eHigh.factor,
    `${E.source}; oriented ${angle} with the across-layer modulus factor (${kE.source})`,
  )
  let strength = figure(
    T.value * s.factor,
    T.min * sLow.factor,
    T.max * sHigh.factor,
    `${T.source}; oriented ${angle} with the across-layer strength factor (${kS.source})`,
  )

  const assumptions = [
    `First-order orientation rule: the in-plane figure × 1 / ((1 − c²) + c²/k), c = the cosine between the stress direction and the build direction (here ${angle}). Uniaxial stress only; not a failure criterion; shear between layers is not modelled.`,
    'The allowable is the short-term tensile strength of a solid printed part with no safety factor; the caller applies its own.',
    'The allowable strain is the oriented strength over the oriented modulus (linear to the strength).',
  ]
  const notChecked = [
    'Shear and peel between layers, and combined (multiaxial) stress.',
    'Derating with temperature below the softening point.',
    'Moisture, ageing, UV, colour and additive effects on the figures.',
    'This printer and its settings: the across-layer factor varies more with printing than with the plastic.',
    'Compression and buckling: the strength here is tensile.',
  ]

  let softened = false
  /** @type {string | undefined} */
  let reason
  if (temperatureC !== undefined && temperatureC >= hdt.value) {
    softened = true
    reason = `At ${temperatureC} °C ${m.name} is at or above its heat-deflection (softening) temperature of ${hdt.value} °C, so it carries no load it can be trusted with.`
  } else if (temperatureC !== undefined && temperatureC >= hdt.min) {
    strength = figure(strength.value, 0, strength.max, strength.source)
    assumptions.push(
      `At ${temperatureC} °C ${m.name} is inside the range of its softening temperature (${hdt.min}–${hdt.max} °C), so the low end of each allowable is zero.`,
    )
  }

  const creep = m.creepFactor
  const fatigue = m.fatigueFactor
  const allowableStressMpa = softened ? ZERO : strength
  const allowableStrain = softened
    ? ZERO
    : figure(
        strength.value / modulusMpa.value,
        strength.min / modulusMpa.max,
        strength.max / modulusMpa.min,
        'oriented strength / oriented modulus',
      )
  const sustainedAllowableStressMpa = softened
    ? ZERO
    : figure(strength.value * creep.value, strength.min * creep.min, strength.max * creep.max, `allowable × creep knock-down (${creep.source})`)
  const fatigueAllowableStressMpa = softened
    ? ZERO
    : figure(
        strength.value * fatigue.value,
        strength.min * fatigue.min,
        strength.max * fatigue.max,
        `allowable × fatigue knock-down (${fatigue.source})`,
      )

  /** @type {{ axial: Figure, bending: Figure } | null} */
  let effectiveModulusMpa = null
  if (section) {
    effectiveModulusMpa = {
      axial: figure(modulusMpa.value * section.axial.value, modulusMpa.min * section.axial.min, modulusMpa.max * section.axial.max, `modulus × axial section factor (${INFILL_SOURCE})`),
      bending: figure(
        modulusMpa.value * section.bending.value,
        modulusMpa.min * section.bending.min,
        modulusMpa.max * section.bending.max,
        `modulus × bending section factor (${INFILL_SOURCE})`,
      ),
    }
    assumptions.push(...section.assumptions.slice(0, 2))
    assumptions.push('The allowable stress is the solid walls’ figure; the infill does not change it.')
  }

  const D = m.densityGPerCm3
  return {
    ok: true,
    materialId: m.id,
    name: m.name,
    layerAngleDeg: s.layerAngleDeg,
    modulusMpa,
    allowableStressMpa,
    allowableStrain,
    softeningTemperatureC: figure(hdt.value, hdt.min, hdt.max, hdt.source),
    sustainedAllowableStressMpa,
    fatigueAllowableStressMpa,
    densityTonnePerMm3: figure(gPerCm3ToTonnePerMm3(D.value), gPerCm3ToTonnePerMm3(D.min), gPerCm3ToTonnePerMm3(D.max), `${D.source}; converted g/cm³ → t/mm³`),
    section,
    effectiveModulusMpa,
    softened,
    ...(reason === undefined ? {} : { reason }),
    safetyFactorApplied: false,
    assumptions,
    notChecked,
  }
}

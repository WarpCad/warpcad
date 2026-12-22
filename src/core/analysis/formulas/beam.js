// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Beam bending by hand formula (`TODO/FIND-core-137`, `docs/decisions/3d-print-analysis.md`,
 * Physics): the largest moment, the stress σ = M·c / I at the extreme fibre, and the largest
 * deflection, for a cantilever and a simply supported beam under a point load and a uniformly
 * distributed load.
 *
 * I and c come from {@link rectangularSection}, {@link circularSection}, or a plane cut of the
 * body measured by `core-135` ({@link sectionBendingProperties} on `sectionOf`'s result).
 *
 * Euler–Bernoulli beam theory: small deflection, linear elastic, plane sections stay plane, a
 * prismatic beam, and shear deflection ignored. Units N, mm, MPa.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/beam
 */

import { echoInputs, finish, firstReason, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */
/** @typedef {import('../sectionProperties.js').SectionProperties} SectionProperties */
/** @typedef {import('../massProperties.js').Refusal} Refusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

/**
 * The bending properties of a section about one axis.
 *
 * @typedef {object} BendingSection
 * @property {true} ok
 * @property {number} secondMomentMm4 I about the bending axis, mm⁴.
 * @property {number} extremeFibreMm c, the farthest material from that axis, mm.
 * @property {number} areaMm2
 */

/**
 * @typedef {object} BeamResult
 * @property {number} maxMomentNmm The largest bending moment, N·mm.
 * @property {number} stressMPa σ = M·c / I there, MPa.
 * @property {string} maxStressAt Where, in words.
 * @property {number | null} deflectionMm The largest deflection, mm; `null` without a modulus.
 * @property {string} deflectionAt Where, in words.
 */

/** @typedef {FormulaResult<BeamResult> | FormulaRefusal} BeamOutcome */

const SOURCE =
  'Euler–Bernoulli beam theory; the standard cases as tabulated in Young & Budynas, Roark’s Formulas for Stress and ' +
  'Strain, 7th ed. (McGraw-Hill, 2002), chapter 8 (straight beams)'

/** Below this many depths a span is a block, not a beam: flagged. */
const MIN_SPAN_DEPTHS = 2
/** Below this many depths shear adds noticeably to the deflection: stated as an assumption. */
const SHEAR_SPAN_DEPTHS = 5

/**
 * A solid rectangle bent about the axis parallel to its width: I = b·h³ / 12, c = h / 2.
 *
 * @param {{ widthMm: number, depthMm: number }} size `depthMm` is the side in the bending plane.
 * @returns {BendingSection | Refusal}
 */
export function rectangularSection({ widthMm, depthMm }) {
  const reason = firstReason([notPositive(widthMm, 'The width', 'mm'), notPositive(depthMm, 'The depth', 'mm')])
  if (reason) return { ok: false, reason }
  return {
    ok: true,
    secondMomentMm4: (widthMm * depthMm ** 3) / 12,
    extremeFibreMm: depthMm / 2,
    areaMm2: widthMm * depthMm,
  }
}

/**
 * A solid round: I = π·d⁴ / 64, c = d / 2.
 *
 * @param {{ diameterMm: number }} size
 * @returns {BendingSection | Refusal}
 */
export function circularSection({ diameterMm }) {
  const reason = notPositive(diameterMm, 'The diameter', 'mm')
  if (reason) return { ok: false, reason }
  return {
    ok: true,
    secondMomentMm4: (Math.PI * diameterMm ** 4) / 64,
    extremeFibreMm: diameterMm / 2,
    areaMm2: (Math.PI * diameterMm ** 2) / 4,
  }
}

/**
 * I and c about one centroidal axis of a `core-135` section (`sectionOf`). c is the farther of
 * the two sides, where the bending stress is highest.
 *
 * @param {SectionProperties | Refusal} section
 * @param {'aboutU' | 'aboutV' | 'aboutAxis1' | 'aboutAxis2'} axis `aboutU` reads `IxxMm4` (the
 *   axis parallel to u), `aboutV` reads `IyyMm4`, `aboutAxis1`/`aboutAxis2` the principal axes.
 * @returns {BendingSection | Refusal}
 */
export function sectionBendingProperties(section, axis) {
  if (!section || section.ok !== true) {
    return { ok: false, reason: section?.reason ?? 'No section was given; cut the body with a plane first.' }
  }
  if (section.empty || !section.extremeFibreMm) {
    return { ok: false, reason: 'The plane misses the body, so there is no section to bend.' }
  }
  /** @type {number | undefined} */
  let I
  if (axis === 'aboutU') I = section.IxxMm4
  else if (axis === 'aboutV') I = section.IyyMm4
  else if (axis === 'aboutAxis1') I = section.principal?.I1Mm4
  else if (axis === 'aboutAxis2') I = section.principal?.I2Mm4
  else return { ok: false, reason: `Unknown bending axis "${axis}"; use aboutU, aboutV, aboutAxis1 or aboutAxis2.` }
  const fibre = section.extremeFibreMm[axis]
  const c = fibre ? Math.max(fibre.positiveMm, fibre.negativeMm) : undefined
  const reason = firstReason([
    notPositive(I, 'The second moment of area', 'mm⁴'),
    notPositive(c, 'The extreme-fibre distance', 'mm'),
  ])
  if (reason) return { ok: false, reason }
  return {
    ok: true,
    secondMomentMm4: /** @type {number} */ (I),
    extremeFibreMm: /** @type {number} */ (c),
    areaMm2: section.areaMm2,
  }
}

/**
 * The shared body of the four load cases.
 *
 * @param {object} spec
 * @param {string} spec.formula
 * @param {string} spec.equation
 * @param {Record<string, [unknown, string]>} spec.echo
 * @param {[unknown, string, string]} spec.load value, what, unit
 * @param {[unknown, string]} spec.length value, what ("The length", "The span")
 * @param {number} spec.secondMomentMm4
 * @param {number} spec.extremeFibreMm
 * @param {number | undefined} spec.modulusMPa
 * @param {(load: number, lengthMm: number) => number} spec.moment N·mm
 * @param {(load: number, lengthMm: number, EI: number) => number} spec.deflection mm
 * @param {string} spec.maxStressAt
 * @param {string} spec.deflectionAt
 * @returns {BeamOutcome}
 */
function beamCase(spec) {
  const inputs = echoInputs(spec.echo)
  const [load, loadWhat, loadUnit] = spec.load
  const [length, lengthWhat] = spec.length
  const reason = firstReason([
    notPositive(load, loadWhat, loadUnit),
    notPositive(length, lengthWhat, 'mm'),
    notPositive(spec.secondMomentMm4, 'The second moment of area', 'mm⁴'),
    notPositive(spec.extremeFibreMm, 'The extreme-fibre distance', 'mm'),
    spec.modulusMPa === undefined ? null : notPositive(spec.modulusMPa, 'The modulus', 'MPa'),
  ])
  if (reason) return refuse(spec.formula, inputs, reason)
  const w = /** @type {number} */ (load)
  const L = /** @type {number} */ (length)
  const I = spec.secondMomentMm4
  const c = spec.extremeFibreMm
  const maxMomentNmm = spec.moment(w, L)
  const stressMPa = (maxMomentNmm * c) / I
  const deflectionMm = spec.modulusMPa === undefined ? null : spec.deflection(w, L, spec.modulusMPa * I)

  /** @type {string[]} */
  const flags = []
  /** @type {string[]} */
  const assumptions = [
    'Linear elastic, small deflection, a prismatic beam; the stress is the extreme-fibre bending stress only.',
    'I and c are about the bending axis; an unsymmetric section bent off a principal axis also twists, which is not checked.',
  ]
  const depthMm = 2 * c
  if (L < MIN_SPAN_DEPTHS * depthMm) {
    flags.push(
      `Too short for beam theory: ${lengthWhat.replace(/^The /, 'the ')} is ${(L / depthMm).toFixed(2)} depths ` +
        `(about ${MIN_SPAN_DEPTHS} or more is needed); the part acts as a block and the stress here is not reliable.`,
    )
  } else if (L < SHEAR_SPAN_DEPTHS * depthMm) {
    assumptions.push(
      `Shear deflection is ignored, and at ${(L / depthMm).toFixed(2)} depths it adds noticeably: the deflection reads low.`,
    )
  }
  if (deflectionMm === null) assumptions.push('No modulus was given, so the deflection is not computed.')

  return finish({
    formula: spec.formula,
    equation: spec.equation,
    source: SOURCE,
    inputs,
    result: { maxMomentNmm, stressMPa, maxStressAt: spec.maxStressAt, deflectionMm, deflectionAt: spec.deflectionAt },
    limits: [
      `Span at least ${MIN_SPAN_DEPTHS} depths (${SHEAR_SPAN_DEPTHS} or more for the deflection to ignore shear).`,
      'Stress below the proportional limit; deflection small against the span.',
    ],
    flags,
    assumptions,
  })
}

/**
 * @typedef {object} PointLoadInput
 * @property {number} loadN The load, N (> 0).
 * @property {number} lengthMm From the fixed end to the load, mm.
 * @property {number} secondMomentMm4 I about the bending axis, mm⁴.
 * @property {number} extremeFibreMm c, mm.
 * @property {number} [modulusMPa] E, MPa. Without it the deflection is `null`.
 */

/**
 * A cantilever with a point load at its free end: M = F·L at the fixed end, δ = F·L³ / (3·E·I)
 * at the tip.
 *
 * @param {PointLoadInput} input
 * @returns {BeamOutcome}
 */
export function cantileverPointLoad({ loadN, lengthMm, secondMomentMm4, extremeFibreMm, modulusMPa }) {
  return beamCase({
    formula: 'Cantilever, point load at the free end',
    equation: 'M = F·L; σ = M·c / I; δ = F·L³ / (3·E·I)',
    echo: {
      loadN: [loadN, 'N'],
      lengthMm: [lengthMm, 'mm'],
      secondMomentMm4: [secondMomentMm4, 'mm⁴'],
      extremeFibreMm: [extremeFibreMm, 'mm'],
      modulusMPa: [modulusMPa, 'MPa'],
    },
    load: [loadN, 'The load', 'N'],
    length: [lengthMm, 'The length'],
    secondMomentMm4,
    extremeFibreMm,
    modulusMPa,
    moment: (F, L) => F * L,
    deflection: (F, L, EI) => (F * L ** 3) / (3 * EI),
    maxStressAt: 'the fixed end (root), at the extreme fibre',
    deflectionAt: 'the free end (tip)',
  })
}

/**
 * @typedef {object} DistributedCantileverInput
 * @property {number} loadPerLengthNPerMm w, N per mm of length (> 0).
 * @property {number} lengthMm mm.
 * @property {number} secondMomentMm4 mm⁴.
 * @property {number} extremeFibreMm mm.
 * @property {number} [modulusMPa] MPa.
 */

/**
 * A cantilever under a uniform load along its length: M = w·L² / 2 at the fixed end,
 * δ = w·L⁴ / (8·E·I) at the tip.
 *
 * @param {DistributedCantileverInput} input
 * @returns {BeamOutcome}
 */
export function cantileverDistributedLoad({ loadPerLengthNPerMm, lengthMm, secondMomentMm4, extremeFibreMm, modulusMPa }) {
  return beamCase({
    formula: 'Cantilever, uniformly distributed load',
    equation: 'M = w·L² / 2; σ = M·c / I; δ = w·L⁴ / (8·E·I)',
    echo: {
      loadPerLengthNPerMm: [loadPerLengthNPerMm, 'N/mm'],
      lengthMm: [lengthMm, 'mm'],
      secondMomentMm4: [secondMomentMm4, 'mm⁴'],
      extremeFibreMm: [extremeFibreMm, 'mm'],
      modulusMPa: [modulusMPa, 'MPa'],
    },
    load: [loadPerLengthNPerMm, 'The load per length', 'N/mm'],
    length: [lengthMm, 'The length'],
    secondMomentMm4,
    extremeFibreMm,
    modulusMPa,
    moment: (w, L) => (w * L ** 2) / 2,
    deflection: (w, L, EI) => (w * L ** 4) / (8 * EI),
    maxStressAt: 'the fixed end (root), at the extreme fibre',
    deflectionAt: 'the free end (tip)',
  })
}

/**
 * @typedef {object} CentralLoadInput
 * @property {number} loadN N (> 0), at midspan.
 * @property {number} spanMm Between the supports, mm.
 * @property {number} secondMomentMm4 mm⁴.
 * @property {number} extremeFibreMm mm.
 * @property {number} [modulusMPa] MPa.
 */

/**
 * A simply supported beam with a point load at midspan: M = F·L / 4, δ = F·L³ / (48·E·I),
 * both at midspan.
 *
 * @param {CentralLoadInput} input
 * @returns {BeamOutcome}
 */
export function simplySupportedCentralLoad({ loadN, spanMm, secondMomentMm4, extremeFibreMm, modulusMPa }) {
  return beamCase({
    formula: 'Simply supported, point load at midspan',
    equation: 'M = F·L / 4; σ = M·c / I; δ = F·L³ / (48·E·I)',
    echo: {
      loadN: [loadN, 'N'],
      spanMm: [spanMm, 'mm'],
      secondMomentMm4: [secondMomentMm4, 'mm⁴'],
      extremeFibreMm: [extremeFibreMm, 'mm'],
      modulusMPa: [modulusMPa, 'MPa'],
    },
    load: [loadN, 'The load', 'N'],
    length: [spanMm, 'The span'],
    secondMomentMm4,
    extremeFibreMm,
    modulusMPa,
    moment: (F, L) => (F * L) / 4,
    deflection: (F, L, EI) => (F * L ** 3) / (48 * EI),
    maxStressAt: 'midspan, under the load, at the extreme fibre',
    deflectionAt: 'midspan',
  })
}

/**
 * @typedef {object} DistributedSpanInput
 * @property {number} loadPerLengthNPerMm w, N/mm (> 0).
 * @property {number} spanMm mm.
 * @property {number} secondMomentMm4 mm⁴.
 * @property {number} extremeFibreMm mm.
 * @property {number} [modulusMPa] MPa.
 */

/**
 * A simply supported beam under a uniform load: M = w·L² / 8, δ = 5·w·L⁴ / (384·E·I), both
 * at midspan.
 *
 * @param {DistributedSpanInput} input
 * @returns {BeamOutcome}
 */
export function simplySupportedDistributedLoad({ loadPerLengthNPerMm, spanMm, secondMomentMm4, extremeFibreMm, modulusMPa }) {
  return beamCase({
    formula: 'Simply supported, uniformly distributed load',
    equation: 'M = w·L² / 8; σ = M·c / I; δ = 5·w·L⁴ / (384·E·I)',
    echo: {
      loadPerLengthNPerMm: [loadPerLengthNPerMm, 'N/mm'],
      spanMm: [spanMm, 'mm'],
      secondMomentMm4: [secondMomentMm4, 'mm⁴'],
      extremeFibreMm: [extremeFibreMm, 'mm'],
      modulusMPa: [modulusMPa, 'MPa'],
    },
    load: [loadPerLengthNPerMm, 'The load per length', 'N/mm'],
    length: [spanMm, 'The span'],
    secondMomentMm4,
    extremeFibreMm,
    modulusMPa,
    moment: (w, L) => (w * L ** 2) / 8,
    deflection: (w, L, EI) => (5 * w * L ** 4) / (384 * EI),
    maxStressAt: 'midspan, at the extreme fibre',
    deflectionAt: 'midspan',
  })
}

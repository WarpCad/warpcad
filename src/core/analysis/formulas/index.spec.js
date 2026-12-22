// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import * as formulas from './index.js'

/**
 * The formula module's front door (`TODO/FIND-core-137`): one function per row of the decision
 * record's formula table, every result shaped alike, and every input name carrying its unit
 * (CLAUDE.md, "Units and spaces are explicit"; the closed finding `ai-053`).
 */

/** The suffix a parameter name ends in, and the unit it must echo. Checked longest first. */
const SUFFIX_UNIT = /** @type {const} */ ([
  ['NPerMm', 'N/mm'],
  ['Nmm', 'N·mm'],
  ['Mm4', 'mm⁴'],
  ['Mm2', 'mm²'],
  ['MPa', 'MPa'],
  ['Deg', '°'],
  ['Mm', 'mm'],
  ['N', 'N'],
  ['G', 'g'],
])

/** Names with no unit suffix: counts, and dimensionless ratios echoed with the unit `1`. */
const UNITLESS = new Map([
  ['teeth', 'count'],
  ['effectiveLengthFactor', '1'],
  ['frictionCoefficient', '1'],
  ['strainFraction', '1'],
  ['dynamicFactor', '1'],
])

/** One in-range call of every formula, each a worked example where the record has one. */
const CALLS = () => [
  formulas.cantileverPointLoad({ loadN: 222, lengthMm: 150, secondMomentMm4: 106_667, extremeFibreMm: 20, modulusMPa: 3250 }),
  formulas.cantileverDistributedLoad({ loadPerLengthNPerMm: 1, lengthMm: 150, secondMomentMm4: 106_667, extremeFibreMm: 20 }),
  formulas.simplySupportedCentralLoad({ loadN: 100, spanMm: 300, secondMomentMm4: 106_667, extremeFibreMm: 20 }),
  formulas.simplySupportedDistributedLoad({ loadPerLengthNPerMm: 1, spanMm: 300, secondMomentMm4: 106_667, extremeFibreMm: 20 }),
  formulas.shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 1, nominalStressMPa: 6 }),
  formulas.holeInTensionKt({ plateWidthMm: 30, holeDiameterMm: 6, loadN: 600, thicknessMm: 4 }),
  formulas.snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2 }),
  formulas.snapFitDeflectionForce({ widthMm: 6, thicknessMm: 2, lengthMm: 15, strainFraction: 0.02, modulusMPa: 1939 }),
  formulas.snapFitMatingForce({ deflectionForceN: 10, frictionCoefficient: 0.3, matingAngleDeg: 30 }),
  formulas.lewisFormFactor({ teeth: 20, pressureAngleDeg: 20 }),
  formulas.lewisBendingStress({ teeth: 20, moduleMm: 1, pressureAngleDeg: 20, faceWidthMm: 6, tangentialLoadN: 10 }),
  formulas.lewisBendingStress({ teeth: 20, moduleMm: 1, pressureAngleDeg: 20, faceWidthMm: 6, torqueNmm: 100, dynamicFactor: 1.2 }),
  formulas.thinWallHoopStress({ pressureMPa: 0.5, innerRadiusMm: 10, wallThicknessMm: 3 }),
  formulas.lameHoopStress({ pressureMPa: 0.5, innerRadiusMm: 10, wallThicknessMm: 3 }),
  formulas.hoopStress({ pressureMPa: 0.5, innerRadiusMm: 10, wallThicknessMm: 3 }),
  formulas.eulerBuckling({
    modulusMPa: 3300,
    secondMomentMm4: 7854,
    areaMm2: 314.16,
    lengthMm: 450,
    strengthMPa: 52.3,
    effectiveLengthFactor: 1,
  }),
  formulas.cantileverFirstFrequency({ modulusMPa: 2000, secondMomentMm4: 512, lengthMm: 110, beamMassG: 13.4 }),
  formulas.cantileverFirstFrequencyWithTipMass({ modulusMPa: 2000, secondMomentMm4: 512, lengthMm: 110, beamMassG: 13.4, tipMassG: 30 }),
]

describe('the formula index', () => {
  it('exports every formula of the record’s table, and the section helpers', () => {
    for (const name of [
      'cantileverPointLoad',
      'cantileverDistributedLoad',
      'simplySupportedCentralLoad',
      'simplySupportedDistributedLoad',
      'rectangularSection',
      'circularSection',
      'sectionBendingProperties',
      'shoulderFilletBendingKt',
      'holeInTensionKt',
      'snapFitStrain',
      'snapFitDeflectionForce',
      'snapFitMatingForce',
      'lewisFormFactor',
      'lewisBendingStress',
      'thinWallHoopStress',
      'lameHoopStress',
      'hoopStress',
      'eulerBuckling',
      'cantileverFirstFrequency',
      'cantileverFirstFrequencyWithTipMass',
    ]) {
      expect(typeof (/** @type {Record<string, unknown>} */ (formulas)[name]), name).toBe('function')
    }
  })

  it('every result names its formula, equation and source, echoes inputs and states limits', () => {
    for (const r of CALLS()) {
      if (!r.ok) throw new Error(r.reason)
      expect(r.formula.length).toBeGreaterThan(3)
      expect(r.equation.length).toBeGreaterThan(3)
      expect(r.source.length).toBeGreaterThan(3)
      expect(Object.keys(r.inputs).length).toBeGreaterThan(0)
      expect(Array.isArray(r.validity.limits)).toBe(true)
      expect(r.validity.limits.length).toBeGreaterThan(0)
      expect(Array.isArray(r.validity.flags)).toBe(true)
      expect(Array.isArray(r.validity.assumptions)).toBe(true)
      expect(typeof r.validity.inRange).toBe('boolean')
    }
  })

  it('no input name lacks its unit: the suffix and the echoed unit agree (ai-053)', () => {
    for (const r of CALLS()) {
      if (!r.ok) throw new Error(r.reason)
      for (const [name, quantity] of Object.entries(r.inputs)) {
        if (UNITLESS.has(name)) {
          expect(quantity.unit, `${r.formula}: ${name}`).toBe(UNITLESS.get(name))
          continue
        }
        const match = SUFFIX_UNIT.find(([suffix]) => name.endsWith(suffix))
        expect(match, `${r.formula}: ${name} has no unit in its name`).toBeDefined()
        expect(quantity.unit, `${r.formula}: ${name}`).toBe(/** @type {readonly [string, string]} */ (match)[1])
      }
    }
  })

  it('every number in every result is finite', () => {
    /**
     * @param {unknown} value
     * @param {string} path
     */
    const walk = (value, path) => {
      if (typeof value === 'number') expect(Number.isFinite(value), path).toBe(true)
      else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`)
    }
    for (const r of CALLS()) walk(r, r.ok ? r.formula : 'refusal')
  })
})

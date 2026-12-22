// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { MATERIALS } from './materialData.js'
import {
  gPerCm3ToTonnePerMm3,
  knownMaterials,
  layerFactor,
  materialOf,
  percentToFraction,
  printedAllowables,
  printedSectionFactors,
  tonnePerMm3ToGPerCm3,
} from './materials.js'

/**
 * The FDM material and print model (`TODO/FIND-core-136`): a cited table of PLA, PETG and the
 * others that sourced data was found for, and the functions that turn a material, a build
 * direction and a stress direction into a modulus, an allowable stress and strain, a softening
 * temperature and a sustained-load allowable, each as a value with a range and its source.
 *
 * Tolerances: 1e-9 relative or tighter; the functions are closed-form arithmetic.
 */

/** @typedef {[number, number, number]} Vec3 */

const Z = /** @type {Vec3} */ ([0, 0, 1])
const X = /** @type {Vec3} */ ([1, 0, 0])

const FIGURES = /** @type {const} */ ([
  'tensileStrengthMpa',
  'modulusMpa',
  'acrossLayerStrengthFactor',
  'acrossLayerModulusFactor',
  'elongationAtBreakPct',
  'heatDeflectionC',
  'densityGPerCm3',
  'creepFactor',
  'fatigueFactor',
])

/**
 * @param {import('./materials.js').AllowablesResult} result
 * @returns {import('./materials.js').Allowables}
 */
function ok(result) {
  if (!result.ok) throw new Error(`expected allowables, got a refusal: ${result.reason}`)
  return result
}

/**
 * A stress direction at `deg` from the layer plane (0 along the beads, 90 across the layers),
 * for a build direction of +Z.
 *
 * @param {number} deg
 * @returns {Vec3}
 */
function atLayerAngle(deg) {
  const r = (deg * Math.PI) / 180
  return [Math.cos(r), 0, Math.sin(r)]
}

describe('the material table', () => {
  it('has PLA and PETG, and every id is listed by knownMaterials', () => {
    expect(knownMaterials()).toContain('pla')
    expect(knownMaterials()).toContain('petg')
    expect([...knownMaterials()].sort()).toEqual(Object.keys(MATERIALS).sort())
  })

  it('is frozen, so a caller cannot change a cited figure', () => {
    expect(Object.isFrozen(MATERIALS)).toBe(true)
    for (const row of Object.values(MATERIALS)) {
      expect(Object.isFrozen(row)).toBe(true)
      for (const key of FIGURES) expect(Object.isFrozen(row[key])).toBe(true)
    }
  })

  for (const [id, row] of Object.entries(MATERIALS)) {
    describe(id, () => {
      it('has a non-empty source for the row and for every figure, each with a URL and a retrieval date', () => {
        expect(row.id).toBe(id)
        expect(typeof row.source).toBe('string')
        expect(row.source.trim().length).toBeGreaterThan(0)
        for (const key of FIGURES) {
          const figure = row[key]
          expect(typeof figure.source, `${id}.${key}`).toBe('string')
          expect(figure.source, `${id}.${key}`).toMatch(/https?:\/\//)
          expect(figure.source, `${id}.${key}`).toMatch(/retrieved \d{4}-\d{2}-\d{2}/)
        }
      })

      it('has every figure finite, with min ≤ value ≤ max', () => {
        for (const key of FIGURES) {
          const { value, min, max } = row[key]
          expect(Number.isFinite(value), `${id}.${key}`).toBe(true)
          expect(min, `${id}.${key}`).toBeLessThanOrEqual(value)
          expect(value, `${id}.${key}`).toBeLessThanOrEqual(max)
        }
      })

      it('has a positive modulus and strength, and across-layer factors in (0, 1]', () => {
        expect(row.tensileStrengthMpa.min).toBeGreaterThan(0)
        expect(row.modulusMpa.min).toBeGreaterThan(0)
        for (const key of /** @type {const} */ (['acrossLayerStrengthFactor', 'acrossLayerModulusFactor'])) {
          expect(row[key].min, `${id}.${key}`).toBeGreaterThan(0)
          expect(row[key].max, `${id}.${key}`).toBeLessThanOrEqual(1)
        }
      })

      it('has knock-downs for creep and fatigue in (0, 1], a positive density and elongation', () => {
        for (const key of /** @type {const} */ (['creepFactor', 'fatigueFactor'])) {
          expect(row[key].min, `${id}.${key}`).toBeGreaterThan(0)
          expect(row[key].max, `${id}.${key}`).toBeLessThanOrEqual(1)
        }
        expect(row.densityGPerCm3.min).toBeGreaterThan(0)
        expect(row.elongationAtBreakPct.min).toBeGreaterThan(0)
      })
    })
  }
})

describe('unit conversions', () => {
  it('gPerCm3ToTonnePerMm3: 1 g/cm³ is 1e-9 t/mm³', () => {
    expect(gPerCm3ToTonnePerMm3(1)).toBeCloseTo(1e-9, 20)
    expect(gPerCm3ToTonnePerMm3(1.24)).toBeCloseTo(1.24e-9, 20)
    expect(gPerCm3ToTonnePerMm3(0)).toBe(0)
  })

  it('tonnePerMm3ToGPerCm3 inverts it', () => {
    for (const g of [0.5, 1, 1.27, 7.85]) expect(tonnePerMm3ToGPerCm3(gPerCm3ToTonnePerMm3(g))).toBeCloseTo(g, 12)
  })

  it('percentToFraction', () => {
    expect(percentToFraction(0)).toBe(0)
    expect(percentToFraction(20)).toBeCloseTo(0.2, 15)
    expect(percentToFraction(100)).toBe(1)
  })

  it('the result carries density in t/mm³, converted from the table', () => {
    const r = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X }))
    expect(r.densityTonnePerMm3.value).toBeCloseTo(gPerCm3ToTonnePerMm3(MATERIALS.pla.densityGPerCm3.value), 20)
    expect(r.densityTonnePerMm3.min).toBeCloseTo(gPerCm3ToTonnePerMm3(MATERIALS.pla.densityGPerCm3.min), 20)
    expect(r.densityTonnePerMm3.max).toBeCloseTo(gPerCm3ToTonnePerMm3(MATERIALS.pla.densityGPerCm3.max), 20)
  })
})

describe('layerFactor: the orientation rule', () => {
  it('is 1 along the beads and the across-layer factor across them', () => {
    const along = layerFactor(Z, X, 0.5)
    const across = layerFactor(Z, Z, 0.5)
    if (!along.ok || !across.ok) throw new Error('refused')
    expect(along.factor).toBeCloseTo(1, 12)
    expect(along.layerAngleDeg).toBeCloseTo(0, 9)
    expect(across.factor).toBeCloseTo(0.5, 12)
    expect(across.layerAngleDeg).toBeCloseTo(90, 9)
  })

  it('at 45° is the harmonic interpolation 2k / (1 + k)', () => {
    const r = layerFactor(Z, [1, 0, 1], 0.5)
    if (!r.ok) throw new Error(r.reason)
    expect(r.factor).toBeCloseTo((2 * 0.5) / 1.5, 12)
    expect(r.layerAngleDeg).toBeCloseTo(45, 9)
  })

  it('falls monotonically from along the beads to across the layers', () => {
    let previous = Infinity
    for (let deg = 0; deg <= 90; deg += 5) {
      const r = layerFactor(Z, atLayerAngle(deg), 0.4)
      if (!r.ok) throw new Error(r.reason)
      expect(r.factor).toBeLessThan(previous + 1e-12)
      expect(r.factor).toBeLessThanOrEqual(1)
      expect(r.factor).toBeGreaterThanOrEqual(0.4 - 1e-12)
      previous = r.factor
    }
  })

  it('ignores the length and sign of both vectors', () => {
    const a = layerFactor([0, 0, 7], [3, 0, 3], 0.6)
    const b = layerFactor([0, 0, -1], [-1, 0, -1], 0.6)
    if (!a.ok || !b.ok) throw new Error('refused')
    expect(a.factor).toBeCloseTo(b.factor, 12)
  })

  it('works for any build direction in the body frame', () => {
    const along = layerFactor([1, 1, 0], [0, 0, 1], 0.5)
    const across = layerFactor([1, 1, 0], [2, 2, 0], 0.5)
    if (!along.ok || !across.ok) throw new Error('refused')
    expect(along.factor).toBeCloseTo(1, 12)
    expect(across.factor).toBeCloseTo(0.5, 12)
  })

  it('a factor of 1 is isotropic', () => {
    const r = layerFactor(Z, [1, 2, 3], 1)
    if (!r.ok) throw new Error(r.reason)
    expect(r.factor).toBeCloseTo(1, 12)
  })

  it('refuses a zero-length build direction, a zero-length stress direction, a non-finite one, and a factor outside (0, 1]', () => {
    const zeroBuild = layerFactor([0, 0, 0], X, 0.5)
    expect(zeroBuild.ok).toBe(false)
    if (!zeroBuild.ok) expect(zeroBuild.reason).toMatch(/build direction/i)
    const zeroStress = layerFactor(Z, [0, 0, 0], 0.5)
    expect(zeroStress.ok).toBe(false)
    if (!zeroStress.ok) expect(zeroStress.reason).toMatch(/stress direction/i)
    expect(layerFactor([Number.NaN, 0, 1], X, 0.5).ok).toBe(false)
    expect(layerFactor(Z, X, 0).ok).toBe(false)
    expect(layerFactor(Z, X, 1.2).ok).toBe(false)
  })
})

describe('printedAllowables: orientation', () => {
  for (const id of knownMaterials()) {
    const row = MATERIALS[id]

    it(`${id}: along the beads returns the in-plane figures`, () => {
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: X }))
      expect(r.allowableStressMpa.value).toBeCloseTo(row.tensileStrengthMpa.value, 9)
      expect(r.allowableStressMpa.min).toBeCloseTo(row.tensileStrengthMpa.min, 9)
      expect(r.allowableStressMpa.max).toBeCloseTo(row.tensileStrengthMpa.max, 9)
      expect(r.modulusMpa.value).toBeCloseTo(row.modulusMpa.value, 9)
      expect(r.layerAngleDeg).toBeCloseTo(0, 9)
    })

    it(`${id}: across the layers returns the reduced figures, with the factor's range carried through`, () => {
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: Z }))
      const s = row.tensileStrengthMpa
      const k = row.acrossLayerStrengthFactor
      expect(r.allowableStressMpa.value).toBeCloseTo(s.value * k.value, 9)
      expect(r.allowableStressMpa.min).toBeCloseTo(s.min * k.min, 9)
      expect(r.allowableStressMpa.max).toBeCloseTo(s.max * k.max, 9)
      const e = row.modulusMpa
      const ke = row.acrossLayerModulusFactor
      expect(r.modulusMpa.value).toBeCloseTo(e.value * ke.value, 9)
      expect(r.modulusMpa.min).toBeCloseTo(e.min * ke.min, 9)
      expect(r.modulusMpa.max).toBeCloseTo(e.max * ke.max, 9)
    })

    it(`${id}: 45° lies between, and the allowable falls monotonically with the angle`, () => {
      const along = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: X })).allowableStressMpa.value
      const across = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: Z })).allowableStressMpa.value
      const mid = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: [1, 0, 1] })).allowableStressMpa.value
      expect(mid).toBeLessThanOrEqual(along)
      expect(mid).toBeGreaterThanOrEqual(across)
      let previous = Infinity
      for (let deg = 0; deg <= 90; deg += 10) {
        const v = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: atLayerAngle(deg) })).allowableStressMpa.value
        expect(v).toBeLessThan(previous + 1e-9)
        previous = v
      }
    })

    it(`${id}: every returned figure has min ≤ value ≤ max and a source`, () => {
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: [1, 1, 1] }))
      for (const key of /** @type {const} */ ([
        'modulusMpa',
        'allowableStressMpa',
        'allowableStrain',
        'softeningTemperatureC',
        'sustainedAllowableStressMpa',
        'fatigueAllowableStressMpa',
        'densityTonnePerMm3',
      ])) {
        const f = r[key]
        expect(f.min, key).toBeLessThanOrEqual(f.value + 1e-12)
        expect(f.value, key).toBeLessThanOrEqual(f.max + 1e-12)
        expect(f.source.length, key).toBeGreaterThan(0)
      }
    })

    it(`${id}: the sustained and fatigue allowables are the allowable times the knock-downs`, () => {
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: X }))
      expect(r.sustainedAllowableStressMpa.value).toBeCloseTo(r.allowableStressMpa.value * row.creepFactor.value, 9)
      expect(r.sustainedAllowableStressMpa.min).toBeCloseTo(r.allowableStressMpa.min * row.creepFactor.min, 9)
      expect(r.sustainedAllowableStressMpa.max).toBeCloseTo(r.allowableStressMpa.max * row.creepFactor.max, 9)
      expect(r.fatigueAllowableStressMpa.value).toBeCloseTo(r.allowableStressMpa.value * row.fatigueFactor.value, 9)
      expect(r.fatigueAllowableStressMpa.min).toBeCloseTo(r.allowableStressMpa.min * row.fatigueFactor.min, 9)
    })

    it(`${id}: the allowable strain is the oriented strength over the oriented modulus`, () => {
      for (const dir of [X, Z, /** @type {Vec3} */ ([1, 0, 1])]) {
        const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: dir }))
        expect(r.allowableStrain.value).toBeCloseTo(r.allowableStressMpa.value / r.modulusMpa.value, 12)
        expect(r.allowableStrain.min).toBeCloseTo(r.allowableStressMpa.min / r.modulusMpa.max, 12)
        expect(r.allowableStrain.max).toBeCloseTo(r.allowableStressMpa.max / r.modulusMpa.min, 12)
      }
    })

    it(`${id}: the softening temperature is the table's heat-deflection figure`, () => {
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: X }))
      expect(r.softeningTemperatureC.value).toBe(row.heatDeflectionC.value)
      expect(r.softeningTemperatureC.min).toBe(row.heatDeflectionC.min)
      expect(r.softeningTemperatureC.max).toBe(row.heatDeflectionC.max)
    })
  }

  it('states the rule and its limits in the result', () => {
    const r = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X }))
    expect(r.assumptions.join(' ')).toMatch(/first-order/i)
    expect(r.notChecked.length).toBeGreaterThan(0)
    expect(r.safetyFactorApplied).toBe(false)
  })

  it('accepts a material by name in any case', () => {
    expect(printedAllowables({ material: 'PETG', buildDirection: Z, stressDirection: X }).ok).toBe(true)
    const found = materialOf('Pla')
    expect(found.ok).toBe(true)
    if (found.ok) expect(found.material.id).toBe('pla')
  })
})

describe('printedAllowables: degenerate input', () => {
  it('refuses an unknown material and lists the known ones', () => {
    const r = printedAllowables({ material: 'unobtainium', buildDirection: Z, stressDirection: X })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toMatch(/unobtainium/)
    for (const id of knownMaterials()) expect(r.reason).toContain(id)
    const looked = materialOf('unobtainium')
    expect(looked.ok).toBe(false)
    if (!looked.ok) expect(looked.known).toEqual(knownMaterials())
  })

  it('refuses a zero-length build direction', () => {
    const r = printedAllowables({ material: 'pla', buildDirection: [0, 0, 0], stressDirection: X })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/build direction/i)
  })

  it('refuses a zero-length stress direction', () => {
    const r = printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: [0, 0, 0] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/stress direction/i)
  })

  it('above the softening point every allowable is zero, with a reason', () => {
    const hdt = MATERIALS.pla.heatDeflectionC.value
    const r = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X, temperatureC: hdt + 5 }))
    expect(r.softened).toBe(true)
    expect(r.reason).toMatch(/soften|heat-deflection/i)
    for (const key of /** @type {const} */ (['allowableStressMpa', 'allowableStrain', 'sustainedAllowableStressMpa', 'fatigueAllowableStressMpa'])) {
      expect(r[key].value, key).toBe(0)
      expect(r[key].min, key).toBe(0)
      expect(r[key].max, key).toBe(0)
    }
  })

  it('at the softening point exactly it is softened too', () => {
    const hdt = MATERIALS.petg.heatDeflectionC.value
    const r = ok(printedAllowables({ material: 'petg', buildDirection: Z, stressDirection: X, temperatureC: hdt }))
    expect(r.softened).toBe(true)
  })

  it('inside the softening range but below its value, the low end of the range drops to zero', () => {
    for (const id of knownMaterials()) {
      const { value, min } = MATERIALS[id].heatDeflectionC
      if (!(min < value)) continue
      const r = ok(printedAllowables({ material: id, buildDirection: Z, stressDirection: X, temperatureC: (min + value) / 2 }))
      expect(r.softened, id).toBe(false)
      expect(r.allowableStressMpa.min, id).toBe(0)
      expect(r.allowableStressMpa.value, id).toBeGreaterThan(0)
      expect(r.assumptions.join(' '), id).toMatch(/soften/i)
    }
  })

  it('below the softening range nothing is knocked down by temperature', () => {
    const plain = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X }))
    const warm = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X, temperatureC: 20 }))
    expect(warm.softened).toBe(false)
    expect(warm.allowableStressMpa).toEqual(plain.allowableStressMpa)
  })

  it('refuses a non-finite temperature', () => {
    expect(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X, temperatureC: Number.NaN }).ok).toBe(false)
  })
})

describe('printedSectionFactors: walls solid, infill a fraction', () => {
  const base = { wallCount: 2, lineWidthMm: 0.4, thicknessMm: 10 }

  it('100 % infill is a solid section', () => {
    const r = printedSectionFactors({ ...base, infillPercent: 100 })
    if (!r.ok) throw new Error(r.reason)
    for (const key of /** @type {const} */ (['axial', 'bending'])) {
      expect(r[key].value).toBeCloseTo(1, 12)
      expect(r[key].min).toBeCloseTo(1, 12)
      expect(r[key].max).toBeCloseTo(1, 12)
    }
  })

  it('0 % infill leaves only the walls: axial = wall share of the depth, bending = 1 − (core/t)³', () => {
    const r = printedSectionFactors({ ...base, infillPercent: 0 })
    if (!r.ok) throw new Error(r.reason)
    // walls 2 × 0.4 = 0.8 mm each side, core 8.4 mm of 10.
    expect(r.axial.value).toBeCloseTo(0.16, 12)
    expect(r.axial.min).toBeCloseTo(0.16, 12)
    expect(r.axial.max).toBeCloseTo(0.16, 12)
    expect(r.bending.value).toBeCloseTo(1 - 0.84 ** 3, 12)
  })

  it('20 % infill: the core counts at ρ² (value), between ρ^2.2 and ρ (range)', () => {
    const r = printedSectionFactors({ ...base, infillPercent: 20 })
    if (!r.ok) throw new Error(r.reason)
    const core = 0.84
    const at = (/** @type {number} */ e) => ({ axial: 1 - (1 - e) * core, bending: 1 - (1 - e) * core ** 3 })
    const value = at(0.2 ** 2)
    const low = at(0.2 ** 2.2)
    const high = at(0.2)
    expect(r.axial.value).toBeCloseTo(value.axial, 12)
    expect(r.axial.min).toBeCloseTo(low.axial, 12)
    expect(r.axial.max).toBeCloseTo(high.axial, 12)
    expect(r.bending.value).toBeCloseTo(value.bending, 12)
    expect(r.bending.min).toBeCloseTo(low.bending, 12)
    expect(r.bending.max).toBeCloseTo(high.bending, 12)
  })

  it('rises monotonically with infill', () => {
    let previous = -Infinity
    for (let p = 0; p <= 100; p += 10) {
      const r = printedSectionFactors({ ...base, infillPercent: p })
      if (!r.ok) throw new Error(r.reason)
      expect(r.bending.value).toBeGreaterThanOrEqual(previous)
      previous = r.bending.value
    }
  })

  it('a section thinner than its walls is solid whatever the infill', () => {
    const r = printedSectionFactors({ wallCount: 3, lineWidthMm: 0.45, thicknessMm: 2, infillPercent: 0 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.axial.value).toBeCloseTo(1, 12)
    expect(r.bending.value).toBeCloseTo(1, 12)
  })

  it('no walls and no infill carries nothing, and says so', () => {
    const r = printedSectionFactors({ wallCount: 0, lineWidthMm: 0.4, thicknessMm: 10, infillPercent: 0 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.axial.value).toBe(0)
    expect(r.bending.value).toBe(0)
    expect(r.assumptions.join(' ')).toMatch(/nothing/i)
  })

  it('says walls are solid and infill a fraction', () => {
    const r = printedSectionFactors({ ...base, infillPercent: 20 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.assumptions.join(' ')).toMatch(/walls.*solid/i)
    expect(r.assumptions.join(' ')).toMatch(/infill/i)
  })

  it('refuses infill outside 0–100 %, a bad wall count, and a non-positive thickness or line width', () => {
    expect(printedSectionFactors({ ...base, infillPercent: -1 }).ok).toBe(false)
    expect(printedSectionFactors({ ...base, infillPercent: 101 }).ok).toBe(false)
    expect(printedSectionFactors({ ...base, infillPercent: 20, wallCount: -1 }).ok).toBe(false)
    expect(printedSectionFactors({ ...base, infillPercent: 20, wallCount: 1.5 }).ok).toBe(false)
    expect(printedSectionFactors({ ...base, infillPercent: 20, thicknessMm: 0 }).ok).toBe(false)
    expect(printedSectionFactors({ ...base, infillPercent: 20, lineWidthMm: 0 }).ok).toBe(false)
  })

  it('printedAllowables scales the modulus by the section factor when print settings are given, and says so', () => {
    const solid = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X }))
    const r = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X, print: { ...base, infillPercent: 20 } }))
    const f = printedSectionFactors({ ...base, infillPercent: 20 })
    if (!f.ok || !r.section || !r.effectiveModulusMpa) throw new Error('expected section factors')
    expect(r.section.axial).toEqual(f.axial)
    expect(r.effectiveModulusMpa.bending.value).toBeCloseTo(solid.modulusMpa.value * f.bending.value, 9)
    expect(r.effectiveModulusMpa.bending.min).toBeCloseTo(solid.modulusMpa.min * f.bending.min, 9)
    expect(r.effectiveModulusMpa.axial.max).toBeCloseTo(solid.modulusMpa.max * f.axial.max, 9)
    expect(r.assumptions.join(' ')).toMatch(/walls.*solid/i)
    // strength is the solid walls' figure; the section factor does not touch it.
    expect(r.allowableStressMpa).toEqual(solid.allowableStressMpa)
  })

  it('without print settings there is no section factor', () => {
    const r = ok(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X }))
    expect(r.section).toBeNull()
    expect(r.effectiveModulusMpa).toBeNull()
  })

  it('printedAllowables refuses bad print settings', () => {
    expect(printedAllowables({ material: 'pla', buildDirection: Z, stressDirection: X, print: { ...base, infillPercent: 120 } }).ok).toBe(false)
  })
})

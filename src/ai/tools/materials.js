// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `list_print_materials` (`TODO/ai-077`): the app's sourced table of FDM materials, so the
 * Assistant quotes it, with its ranges and where each figure came from, instead of recalling a
 * datasheet. It wraps `src/core/analysis/materials.js` (`materialOf`, `knownMaterials`,
 * `printedAllowables`) and adds no figure of its own.
 *
 * - No input: every material, in-plane figures (strength, modulus, softening temperature, ...).
 * - `material`: that one. An unknown name is refused with a sentence listing the known ones.
 * - `buildDirection` and `loadDirection` (together): the same figures oriented for that load,
 *   through `printedAllowables`; a load across the layers is weaker than one along them.
 *
 * Read-only; no document write. Every figure is `{ value, min, max, source }`; units are MPa for
 * strength and stiffness, degrees Celsius for temperature, a percentage for elongation, a plain
 * ratio for factors and strain, g/cm3 for density.
 *
 * @module ai/tools/materials
 */

import { MATERIALS } from '../../core/analysis/materialData.js'
import { knownMaterials, materialOf, printedAllowables } from '../../core/analysis/materials.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {import('../../core/analysis/materialData.js').Figure} Figure */
/** @typedef {import('../../core/analysis/materialData.js').MaterialRow} MaterialRow */

/** What the result does not cover, said back every time. */
const NOT_COVERED = Object.freeze([
  'Figures are printed-specimen datasheet and paper values; none is a design value, and none was measured on this printer.',
  'No safety factor is applied: state and apply your own.',
  'Shear and peel between layers, combined stress, temperature derating below the softening point, moisture, ageing and UV are not modelled.',
  'The across-layer factors vary more with the printer and its settings than with the plastic.',
])

/**
 * A figure as the model reads it: value, range, source.
 *
 * @param {Figure} figure
 */
const figureOf = (figure) => ({ value: figure.value, min: figure.min, max: figure.max, source: figure.source })

/**
 * The named figure whose range is widest relative to its value: the one to hedge.
 *
 * @param {MaterialRow} row
 * @returns {string}
 */
function leastCertain(row) {
  const named = /** @type {[string, Figure][]} */ ([
    ['tensile strength', row.tensileStrengthMpa],
    ['modulus', row.modulusMpa],
    ['across-layer strength factor', row.acrossLayerStrengthFactor],
    ['across-layer modulus factor', row.acrossLayerModulusFactor],
    ['softening temperature', row.heatDeflectionC],
    ['creep factor', row.creepFactor],
    ['fatigue factor', row.fatigueFactor],
  ])
  let worst = named[0]
  let spread = -1
  for (const entry of named) {
    const relative = (entry[1].max - entry[1].min) / entry[1].value
    if (relative > spread) {
      spread = relative
      worst = entry
    }
  }
  return `${worst[0]} (${worst[1].min} to ${worst[1].max}, about ${Math.round(spread * 100)} % of its value)`
}

/** @param {MaterialRow} row */
function inPlaneRow(row) {
  return {
    id: row.id,
    name: row.name,
    tensileStrengthMpa: figureOf(row.tensileStrengthMpa),
    modulusMpa: figureOf(row.modulusMpa),
    elongationAtBreakPct: figureOf(row.elongationAtBreakPct),
    softeningTemperatureC: figureOf(row.heatDeflectionC),
    densityGPerCm3: figureOf(row.densityGPerCm3),
    acrossLayerStrengthFactor: figureOf(row.acrossLayerStrengthFactor),
    acrossLayerModulusFactor: figureOf(row.acrossLayerModulusFactor),
    creepFactor: figureOf(row.creepFactor),
    fatigueFactor: figureOf(row.fatigueFactor),
    leastCertain: leastCertain(row),
    source: row.source,
  }
}

/** @returns {Tool} */
export function createMaterialsTool() {
  return {
    name: 'list_print_materials',
    description:
      'The app’s sourced table of FDM print materials (PLA, PETG), read-only. Every figure is { value, min, max, source }: tensile strength and modulus in MPa, ' +
      'softening (heat-deflection) temperature in °C, elongation in %, density in g/cm³, creep and fatigue knock-downs as plain ratios. Quote these, as ranges, and never a figure from memory. ' +
      'With no input it lists every material in the layer plane. With material it returns that one; an unknown name is refused with the known names. ' +
      'Give buildDirection and loadDirection together (any length, in the body’s frame) to get the strength, stiffness, allowable strain and sustained and fatigue stresses for that load: ' +
      'a load across the layers is weaker than one along them. No safety factor is applied. It never checks a part, and says what it did not cover.',
    inputSchema: objectSchema({
      material: { type: 'string', description: `One material by name, any case; one of ${knownMaterials().join(', ')}. Omit for all of them.` },
      buildDirection: vectorSchema(3, 'The printer’s up (the direction layers stack) in the body’s frame, as [x, y, z]; any non-zero length. Give with loadDirection.'),
      loadDirection: vectorSchema(3, 'The direction the part is pulled or bent along, as [x, y, z]; any non-zero length. Give with buildDirection.'),
    }),
    transports: ['ai', 'mcp'],
    run: (_ctx, input) => {
      const oriented = input.buildDirection !== undefined || input.loadDirection !== undefined
      if (oriented && (input.buildDirection === undefined || input.loadDirection === undefined)) {
        return { error: 'Give buildDirection and loadDirection together: an orientation needs both the way the layers stack and the way the load acts.' }
      }
      let ids = knownMaterials()
      if (input.material !== undefined) {
        const found = materialOf(input.material)
        if (!found.ok) return { error: found.reason }
        ids = [found.material.id]
      }
      const materials = []
      for (const id of ids) {
        const base = inPlaneRow(MATERIALS[id])
        if (!oriented) {
          materials.push(base)
          continue
        }
        const result = printedAllowables({ material: id, buildDirection: input.buildDirection, stressDirection: input.loadDirection })
        if (!result.ok) return { error: result.reason }
        materials.push({
          ...base,
          oriented: {
            layerAngleDeg: result.layerAngleDeg,
            modulusMpa: figureOf(result.modulusMpa),
            allowableStressMpa: figureOf(result.allowableStressMpa),
            allowableStrain: figureOf(result.allowableStrain),
            sustainedAllowableStressMpa: figureOf(result.sustainedAllowableStressMpa),
            fatigueAllowableStressMpa: figureOf(result.fatigueAllowableStressMpa),
            safetyFactorApplied: result.safetyFactorApplied,
            assumptions: result.assumptions,
          },
        })
      }
      return {
        materials,
        known: knownMaterials(),
        units: 'MPa for strength and modulus, °C for temperature, % for elongation, g/cm³ for density, ratios for factors and strain',
        orientation: oriented ? { buildDirection: input.buildDirection, loadDirection: input.loadDirection } : null,
        notCovered: NOT_COVERED,
      }
    },
  }
}

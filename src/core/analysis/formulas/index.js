// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The hand formulas for printed parts (`TODO/FIND-core-137`): one function per row of the formula
 * table in `docs/decisions/3d-print-analysis.md`, so the Assistant's numbers are computed, not
 * guessed. Each returns the result, the formula's name, its equation and source, its inputs
 * echoed with units, and its validity limits (`./common.js`), or a refusal with a reason; never
 * `NaN` or `Infinity`. Units N, mm, MPa.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas
 */

export {
  cantileverDistributedLoad,
  cantileverPointLoad,
  circularSection,
  rectangularSection,
  sectionBendingProperties,
  simplySupportedCentralLoad,
  simplySupportedDistributedLoad,
} from './beam.js'
export { eulerBuckling } from './buckling.js'
export { lewisBendingStress, lewisFormFactor } from './gearTooth.js'
export { hoopStress, lameHoopStress, thinWallHoopStress } from './pressure.js'
export { snapFitDeflectionForce, snapFitMatingForce, snapFitStrain } from './snapFit.js'
export { holeInTensionKt, shoulderFilletBendingKt } from './stressConcentration.js'
export { cantileverFirstFrequency, cantileverFirstFrequencyWithTipMass } from './vibration.js'

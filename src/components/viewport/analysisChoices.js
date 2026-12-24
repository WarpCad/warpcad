// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The choices the analysis panel's load forms share (`TODO/ui-208`, `ui-209`, `ui-210`): the force's unit,
 * the six directions a force can push, and the two plastics. Plain data, so every form offers the same
 * words and the same test ids.
 *
 * @module components/viewport/analysisChoices
 */

/**
 * A force in newtons, or a mass (kilograms, pounds) read as its weight.
 *
 * @type {{ value: string, label: string }[]}
 */
export const LOAD_UNIT_OPTIONS = ([
  { value: 'N', label: 'N' },
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
])

/**
 * The way a force pushes: a side's direction, in world axes (Z up).
 *
 * @type {{ value: string, label: string }[]}
 */
export const LOAD_DIRECTION_OPTIONS = ([
  { value: '-z', label: 'Down (\u2212Z)' },
  { value: '+z', label: 'Up (+Z)' },
  { value: '-x', label: 'Towards \u2212X' },
  { value: '+x', label: 'Towards +X' },
  { value: '-y', label: 'Towards \u2212Y' },
  { value: '+y', label: 'Towards +Y' },
])

/**
 * What it is printed in.
 *
 * @type {{ value: string, label: string }[]}
 */
export const PRINT_MATERIAL_OPTIONS = ([
  { value: 'pla', label: 'PLA' },
  { value: 'petg', label: 'PETG' },
])

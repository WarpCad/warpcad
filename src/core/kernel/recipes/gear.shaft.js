// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The records the gear recipes share for shaft and hub features (TODO/core-048): which params
 * travel to the kernel, and one hidden named part per feature the plan has. The rules are
 * `src/core/gear/hub.js`'s; like every recipe, this builds no geometry.
 *
 * @module core/kernel/recipes/gear.shaft
 */

import { SHAFT_PARAMS } from '../../gear/hub.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */
/** @typedef {import('../../gear/hub.js').ShaftPlan} ShaftPlan */

/**
 * @param {Record<string, unknown>} canonical Checked recipe params.
 * @returns {Record<string, unknown>} `boreMm` and the shaft params that were given.
 */
export function shaftRecordParams(canonical) {
  return Object.fromEntries(
    ['boreMm', ...SHAFT_PARAMS].filter((key) => canonical[key] !== undefined).map((key) => [key, canonical[key]])
  )
}

/**
 * @param {ShaftPlan} plan
 * @param {Record<string, unknown>} params {@link shaftRecordParams}'s, plus the gear's
 *   `thicknessMm` and, when it is not centred on Z = 0, `baseMm`.
 * @returns {OpRecord[]} A hidden `profile.shaftFeature` per feature, named after it.
 */
export function shaftFeatureRecords(plan, params) {
  const present = /** @type {const} */ ([
    ['bore', plan.bore],
    ['d-flat', plan.bore && plan.bore.flatMm !== null],
    ['keyway', plan.bore?.keyway],
    ['nut-trap', plan.pocket],
    ['hub', plan.hubs.length > 0],
    ['set-screw', plan.setScrew],
    ['lightening', plan.lightening],
  ])
  return present
    .filter(([, has]) => has)
    .map(([piece]) => ({ id: piece, op: 'profile.shaftFeature', params: { piece, ...params }, name: piece, hidden: true }))
}

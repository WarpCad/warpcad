// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Scenario 17's wing panel as a `primitive.sketch`'s params, for a spec that seeds the document without the
 * Assistant (`TODO/ui-211`). The recorded turn (`e2e/fixtures/ai/airfoil-wing.json`) names its outlines as
 * NACA curves, which the `create` tool samples into polylines before they reach the document; this does the
 * same, with the app's own sampler.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { curvePoints } from '../../src/sketch/curves.js'

/** @returns {Record<string, any>} */
export function wingPanelParams() {
  const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'airfoil-wing.json'), 'utf8'))
  const params = script.turns.flatMap((/** @type {any} */ turn) => turn.calls ?? []).find((/** @type {any} */ call) => call.input?.op === 'primitive.sketch').input.params
  return {
    ...params,
    slices: params.slices.map((/** @type {any} */ slice) => ({
      ...slice,
      profiles: slice.profiles.map((/** @type {any} */ profile) => {
        if (profile.kind !== 'curve') return profile
        const source = { curve: profile.curve, params: { ...profile.params }, atMm: profile.atMm ?? [0, 0] }
        return { id: profile.id, kind: 'polyline', role: profile.role, closed: true, pointsMm: curvePoints(source), source }
      }),
    })),
  }
}

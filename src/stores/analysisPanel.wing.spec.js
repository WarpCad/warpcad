// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisPanelStore } from './analysisPanel.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'

/**
 * `TODO/ui-211`: **Wing loads** in the Analyse panel. It runs `analyse_wing` itself on the one selected
 * wing, with the spar picked from the project's other bodies, and never writes the document.
 */

const LOCAL = { origin: 'local' }

/** A 40 × 8 × 200 mm half wing along Z, its root at z = 0. */
const WING = { id: 'wing', op: 'primitive.cuboid', name: 'Wing', params: { size: [120, 10, 200], center: [60, 0, 100] } }
/** An 8 × 8 mm spar, 500 mm along the span. */
const SPAR = { id: 'spar', op: 'primitive.cuboid', name: 'Spar', params: { size: [8, 8, 500], center: [30, 0, 250] } }
const BLOCK = { id: 'block', op: 'primitive.cuboid', name: 'Block', params: { size: [20, 20, 20], center: [300, 0, 10] } }

function setUp() {
  const documentStore = useDocumentStore()
  for (const record of [SPAR, WING, BLOCK]) documentStore.append(record, LOCAL)
  useSelectionStore().select('wing')
  const panel = useAnalysisPanelStore()
  panel.start('wing', 'wing')
  return { documentStore, panel }
}

/** @param {any} documentStore @param {string} id @param {number[]} size */
function resize(documentStore, id, size) {
  const record = /** @type {any} */ (documentStore.raw.recordOf(id))
  documentStore.revise([{ id, record: { ...record, params: { ...record.params, size } } }])
}

beforeEach(() => setActivePinia(createPinia()))

describe('the Analyse panel: Wing loads (TODO/ui-211)', () => {
  it('opens on its inputs: no mass, 4 g, the tool’s own default span, no spar, and nothing run', () => {
    const { panel } = setUp()
    expect(panel.title).toBe('Wing loads')
    expect(panel.helpTopic).toBe('wing')
    expect(panel.status).toBe('idle')
    expect(panel.result).toBeNull()
    expect(panel.wingInputs).toEqual({ massKg: null, loadFactor: 4, spanMm: null, sparId: '', material: 'pla' })
    expect(panel.wingDefaultSpanMm).toBeCloseTo(400, 3)
    expect(panel.canCheck).toBe(false)
    panel.wingInputs.massKg = 1
    expect(panel.canCheck).toBe(true)
    panel.wingInputs.spanMm = 0
    expect(panel.canCheck).toBe(false)
  })

  it('lists the other bodies as spars, in object-list order, without the wing or a hidden body', () => {
    const { documentStore, panel } = setUp()
    expect(panel.wingSpars).toEqual([
      { id: 'spar', name: 'Spar' },
      { id: 'block', name: 'Block' },
    ])
    documentStore.setViewHidden('block', { hidden: true })
    expect(panel.wingSpars).toEqual([{ id: 'spar', name: 'Spar' }])
  })

  it('1 kg at 4 g lifts 39.2 N, then the spar adds its stress; the document is untouched', () => {
    const { documentStore, panel } = setUp()
    const version = documentStore.version
    panel.wingInputs.massKg = 1
    panel.check()
    expect(panel.status).toBe('done')
    expect(panel.result?.lift.totalN).toBeCloseTo(39.2, 1)
    expect(panel.result?.lift.halfWingN).toBeCloseTo(19.6, 1)
    expect(panel.result?.spar).toBeUndefined()
    panel.wingInputs.sparId = 'spar'
    expect(panel.stale).toBe(true)
    panel.wingInputs.spanMm = 1000
    panel.check()
    expect(panel.stale).toBe(false)
    expect(panel.result?.spar.peak.stressMPa).toBeGreaterThan(0)
    expect(panel.result?.wing.spanSource).toBe('given')
    expect(documentStore.version).toBe(version)
  })

  it('shows the tool’s sentence for a spar across the span, in words for a person', () => {
    const { panel } = setUp()
    panel.wingInputs.massKg = 1
    panel.wingInputs.sparId = 'block'
    panel.check()
    expect(panel.status).toBe('failed')
    expect(panel.error).toContain('under Spar')
    expect(panel.error).not.toContain('sparId')
  })

  it('re-runs when the wing or the chosen spar changes', async () => {
    const { documentStore, panel } = setUp()
    panel.wingInputs.massKg = 1
    panel.wingInputs.sparId = 'spar'
    panel.check()
    const stress = panel.result?.spar.peak.stressMPa
    resize(documentStore, 'spar', [10, 10, 500])
    await nextTick()
    expect(panel.result?.spar.peak.stressMPa).toBeLessThan(stress)
    resize(documentStore, 'wing', [120, 10, 300])
    await nextTick()
    expect(panel.wingDefaultSpanMm).toBeCloseTo(600, 3)
    expect(panel.result?.wing.spanMm).toBeCloseTo(600, 3)
  })

  it('a spar that leaves the model, or is hidden, goes back to None and the loads are worked again', async () => {
    const { documentStore, panel } = setUp()
    panel.wingInputs.massKg = 1
    panel.wingInputs.sparId = 'spar'
    panel.check()
    documentStore.setViewHidden('spar', { hidden: true })
    await nextTick()
    expect(panel.wingInputs.sparId).toBe('')
    expect(panel.status).toBe('done')
    expect(panel.result?.spar).toBeUndefined()
    expect(panel.stale).toBe(false)
  })

  it('a fresh start forgets the inputs', () => {
    const { panel } = setUp()
    panel.wingInputs.massKg = 2
    panel.wingInputs.loadFactor = 6
    panel.close()
    panel.start('wing', 'wing')
    expect(panel.wingInputs.massKg).toBeNull()
    expect(panel.wingInputs.loadFactor).toBe(4)
  })
})

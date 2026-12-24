// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { planformFromSketchParams, planformReference } from '../../core/analysis/aero/planform.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'
import { createWingTool, wingDefaultSpanMm } from './wing.js'

/**
 * `TODO/ai-082` — `analyse_wing`: "my plane weighs 1 kg; will the spar survive a 4 g pull-up?" A
 * wrapper over `core-146`'s vortex-lattice loads and `check_strength`'s section check. Each number
 * is compared with an independent figure (the weight times the load factor, the bending formula for
 * the spar's own section); the tool states its span assumption (`OWNER.md` Q286) and refuses rather
 * than guesses; it never says the spar is safe.
 */

const STANDARD_GRAVITY = 9.80665
const tools = createToolRegistry()

/** @param {import('../../core/document.js').WarpDocument} document @param {string} tool @param {any} input */
const call = (document, tool, input) => /** @type {any} */ (tools.run(makeContext({ document }), tool, input))

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input @returns {string} */
function create(document, input) {
  const result = call(document, 'create', input)
  expect(result.error).toBeUndefined()
  return /** @type {string} */ (result.applied[0].bodyId)
}

/** Scenario 17's wing panel as the AI fixture builds it (`e2e/fixtures/ai/airfoil-wing.json`). */
const PANEL = {
  slices: [
    { id: 's1', zMm: 0, profiles: [{ id: 'root', kind: 'curve', role: 'solid', curve: 'naca4', params: { code: '2412', chordMm: 120, points: 80 }, atMm: [0, 0] }] },
    { id: 's2', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [{ id: 'tip', kind: 'curve', role: 'solid', curve: 'naca4', params: { code: '2412', chordMm: 70, points: 60 }, atMm: [0, 0] }] },
  ],
  extrusion: { method: 'loft', resolution: 0 },
}

/** The wing panel alone. */
function wing() {
  const document = createDocument()
  const id = create(document, { op: 'primitive.sketch', positionMm: [0, 0, 0], params: PANEL })
  return { document, id }
}

/** The wing panel and an 8 x 8 mm square spar, 500 mm long along the span (z 0 to 500, x 26 to 34, y -4 to 4). */
function wingAndSpar() {
  const { document, id } = wing()
  const spar = create(document, { op: 'primitive.cuboid', positionMm: [30, 0, 0], params: { size: [8, 8, 500] } })
  return { document, id, spar }
}

const EXAMPLE = { massKg: 1, loadFactor: 4, spanMm: 1000 }

describe('analyse_wing — the record’s example: 1 kg, 4 g', () => {
  it('lifts n·m·g, about 20 N a half wing, with a root moment near 4 N·m', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(result.error).toBeUndefined()
    const lift = 4 * 1 * STANDARD_GRAVITY
    expect(result.lift.totalN).toBeCloseTo(lift, 1)
    expect(result.lift.halfWingN).toBeCloseTo(lift / 2, 1)
    // The root shear carries the whole half wing's lift.
    expect(result.root.shearN).toBeCloseTo(lift / 2, 0)
    // The centre of lift of a tapered 500 mm half wing sits about 0.2 m out: 19.6 N × ~0.22 m.
    expect(result.root.bendingMomentNm).toBeGreaterThan(3.5)
    expect(result.root.bendingMomentNm).toBeLessThan(5)
    expect(result.loadFactor).toBe(4)
  })

  it('gives the lift distribution along the span, root to tip, falling to nothing at the tip', () => {
    const { document, id } = wing()
    const { distribution } = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(distribution.positionMm.length).toBe(distribution.shearN.length)
    expect(distribution.positionMm.length).toBe(distribution.bendingMomentNm.length)
    expect(distribution.positionMm[0]).toBeCloseTo(0, 6)
    expect(distribution.positionMm.at(-1)).toBeCloseTo(500, 3)
    expect(distribution.shearN[0]).toBeCloseTo(19.6, 0)
    expect(distribution.shearN.at(-1)).toBeCloseTo(0, 3)
    expect(distribution.bendingMomentNm.at(-1)).toBeCloseTo(0, 3)
    for (let i = 1; i < distribution.shearN.length; i++) expect(distribution.shearN[i]).toBeLessThanOrEqual(distribution.shearN[i - 1] + 1e-9)
  })

  it('estimates the stall speed from m, g, density, area and an assumed C_Lmax, and says it is an estimate', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    const { stall } = result
    expect(stall.maxLiftCoefficient).toBe(1.2)
    expect(stall.maxLiftCoefficientAssumed).toBe(true)
    // S is the stretched planform's own area: the panel's stations stretched to a 1 m span.
    const read = /** @type {any} */ (planformFromSketchParams(/** @type {any} */ (document.bodies()[0].params)))
    const stretched = { stations: read.planform.stations.map((/** @type {any} */ s) => ({ ...s, yM: s.yM * 2.5 })) }
    const area = planformReference(stretched).areaM2
    expect(stall.referenceAreaM2).toBeCloseTo(area, 6)
    const expected = Math.sqrt((2 * 1 * STANDARD_GRAVITY) / (1.225 * area * 1.2))
    expect(stall.levelSpeedMPerS).toBeCloseTo(expected, 2)
    expect(stall.atLoadFactorMPerS).toBeCloseTo(expected * 2, 2)
    expect(stall.note).toMatch(/estimate/i)
  })

  it('states the span it used and why, since the body is one printed panel (Q286)', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(result.wing.spanMm).toBeCloseTo(1000, 6)
    expect(result.wing.bodySpanMm).toBeCloseTo(400, 3)
    expect(result.wing.spanSource).toBe('given')
    const text = result.assumptions.join(' ')
    expect(text).toMatch(/right half/i)
    expect(text).toMatch(/1000 mm/)
    expect(text).toMatch(/stretched/i)
  })

  it('with no spanMm, reads the body as one half wing and says the span is the body’s own, asking for the real one', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4 })
    expect(result.error).toBeUndefined()
    expect(result.wing.spanMm).toBeCloseTo(400, 3)
    expect(result.wing.spanSource).toBe('body')
    expect(result.assumptions.join(' ')).toMatch(/pass spanMm/i)
    // A shorter wing has a shorter arm: the root moment is lower than the 1 m wing's.
    const longer = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(result.root.bendingMomentNm).toBeLessThan(longer.root.bendingMomentNm)
  })

  it('assumes an airspeed when none is given and says so; uses the one given and says that', () => {
    const { document, id } = wing()
    const assumed = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(assumed.flight.airspeedAssumed).toBe(true)
    expect(assumed.flight.airspeedMPerS).toBeGreaterThan(5)
    expect(assumed.assumptions.join(' ')).toMatch(/airspeed.*assum/i)
    const given = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE, airspeedMPerS: 20 })
    expect(given.flight.airspeedAssumed).toBe(false)
    expect(given.flight.airspeedMPerS).toBe(20)
    // Lift is n·m·g whatever the speed.
    expect(given.lift.totalN).toBeCloseTo(assumed.lift.totalN, 1)
  })

  it('says what it is: inviscid, no stall modelling, no flutter, no wing weight relief', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    const text = [...result.assumptions, ...result.notChecked].join(' ')
    expect(text).toMatch(/inviscid/i)
    expect(text).toMatch(/stall/i)
    expect(text).toMatch(/flutter/i)
    expect(result.safetyFactorApplied).toBe(false)
    expect(JSON.stringify(result)).not.toMatch(/\b(is|are) safe\b|will hold|passes/i)
  })

  it('never writes the document', () => {
    const { document, id } = wingAndSpar()
    const before = JSON.stringify(document.bodies().map((body) => [body.id, body.params]))
    const entries = document.entries.length
    call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(document.entries.length).toBe(entries)
    expect(JSON.stringify(document.bodies().map((body) => [body.id, body.params]))).toBe(before)
  })
})

describe('analyse_wing — a wing with no spar body', () => {
  it('returns the loads and the stall speed, no spar section, and says the spar was not checked', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    expect(result.spar).toBeUndefined()
    expect(result.notChecked.join(' ')).toMatch(/no spar body/i)
    expect(result.summary).toMatch(/N·m/)
    expect(result.summary).not.toMatch(/spar peak/i)
  })
})

describe('analyse_wing — the spar, through check_strength’s section check', () => {
  it('checks a square spar as a cantilever carrying the root moment: σ = M·c / I at the root', () => {
    const { document, id, spar } = wingAndSpar()
    const result = call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE })
    expect(result.error).toBeUndefined()
    const momentNmm = result.root.bendingMomentNm * 1000
    const expected = (momentNmm * 4) / ((8 * 8 ** 3) / 12)
    expect(result.spar.peak.stressMPa).toBeGreaterThan(expected * 0.97)
    expect(result.spar.peak.stressMPa).toBeLessThan(expected * 1.03)
    expect(result.spar.peak.where).toMatch(/held end/i)
    // The same card fields check_strength carries (ui-205): the body, the load in newtons and the peak's point.
    expect(result.spar.body.id).toBe(spar)
    expect(result.spar.load.newtons).toBeCloseTo(result.root.shearN, 1)
    expect(result.spar.peak.atMm).toHaveLength(3)
    // The load is the lift, towards the sketch's +Y, and the peak is on the tension (lower) fibre.
    expect(result.spar.peak.atMm[1]).toBeCloseTo(-4, 1)
    expect(result.spar.peak.atMm[2]).toBeCloseTo(0, 0)
  })

  it('gives the g at which each material gives up: the load factor times the margin', () => {
    const { document, id, spar } = wingAndSpar()
    const result = call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE })
    const pla = result.spar.materials.find((/** @type {any} */ row) => row.id === 'pla')
    const recommended = result.spar.orientation.recommended
    const row = pla.orientations.find((/** @type {any} */ entry) => entry.orientation === recommended)
    const rows = result.failsAtLoadFactor
    const plaRow = rows.find((/** @type {any} */ entry) => entry.material === 'pla')
    expect(plaRow.orientation).toBe(recommended)
    expect(plaRow.value).toBeCloseTo(4 * row.margin.value, 1)
    expect(plaRow.min).toBeCloseTo(4 * row.margin.min, 1)
    expect(plaRow.max).toBeCloseTo(4 * row.margin.max, 1)
    expect(result.summary).toMatch(/\d(\.\d+)? g/)
  })

  it('a thin spar gives up before 4 g and a stout one does not', () => {
    const { document, id } = wing()
    const thin = create(document, { op: 'primitive.cuboid', positionMm: [30, 0, 0], params: { size: [5, 5, 500] } })
    const stout = create(document, { op: 'primitive.cuboid', positionMm: [30, 0, 0], params: { size: [14, 14, 500] } })
    const fails = (/** @type {string} */ spar) => call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE }).failsAtLoadFactor.find((/** @type {any} */ row) => row.material === 'pla').value
    expect(fails(thin)).toBeLessThan(1)
    expect(fails(stout)).toBeGreaterThan(4)
  })

  it('a stiffer, bigger spar takes more g', () => {
    const { document, id } = wingAndSpar()
    const big = create(document, { op: 'primitive.cuboid', positionMm: [30, 0, 0], params: { size: [16, 16, 500] } })
    const small = call(document, 'analyse_wing', { ids: [id], sparId: document.bodies()[1].id, ...EXAMPLE })
    const large = call(document, 'analyse_wing', { ids: [id], sparId: big, ...EXAMPLE })
    expect(large.spar.peak.stressMPa).toBeLessThan(small.spar.peak.stressMPa / 7)
  })

  it('a spar shorter than the centre of lift keeps the root moment by loading its tip harder, and says so', () => {
    const { document, id } = wing()
    const stub = create(document, { op: 'primitive.cuboid', positionMm: [30, 0, 0], params: { size: [8, 8, 100] } })
    const result = call(document, 'analyse_wing', { ids: [id], sparId: stub, ...EXAMPLE })
    expect(result.error).toBeUndefined()
    expect(result.spar.load.newtons).toBeGreaterThan(result.root.shearN)
    expect(result.spar.note).toMatch(/shorter/i)
    const momentNmm = result.root.bendingMomentNm * 1000
    expect(result.spar.peak.stressMPa).toBeGreaterThan(((momentNmm * 4) / ((8 * 8 ** 3) / 12)) * 0.97)
  })

  it('adds the temperature note for PLA (the default, assumed), and not for PETG', () => {
    const { document, id, spar } = wingAndSpar()
    const pla = call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE })
    expect(pla.spar.material).toEqual({ id: 'pla', assumed: true })
    expect(pla.temperatureNote).toMatch(/PLA/)
    expect(pla.temperatureNote).toMatch(/°C/)
    expect(pla.temperatureNote).toMatch(/car|sun/i)
    const petg = call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE, material: 'petg' })
    expect(petg.spar.material).toEqual({ id: 'petg', assumed: false })
    expect(petg.temperatureNote).toBeUndefined()
    expect(petg.summary).toMatch(/PETG/)
  })

  it('reads the spar in the print orientation it is given', () => {
    const { document, id, spar } = wingAndSpar()
    const result = call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE, buildDirection: [0, 1, 0] })
    expect(result.error).toBeUndefined()
    expect(result.spar.orientation.recommended).toMatch(/placed|turned/)
  })
})

describe('analyse_wing — a body that is not an airfoil sketch is read from sections cut through it', () => {
  it('a 400 x 60 x 6 mm plank lying along x is read as a half wing: lift is still n·m·g', () => {
    const document = createDocument()
    const id = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [400, 60, 6] } })
    const result = call(document, 'analyse_wing', { ids: [id], massKg: 0.5, loadFactor: 3 })
    expect(result.error).toBeUndefined()
    expect(result.lift.totalN).toBeCloseTo(0.5 * 3 * STANDARD_GRAVITY, 1)
    expect(result.wing.reader).toBe('sections')
    // Read as the right half: the plank is one half of an 800 mm wing.
    expect(result.wing.spanMm).toBeCloseTo(800, 3)
    expect(result.assumptions.join(' ')).toMatch(/sections/i)
    expect(result.assumptions.join(' ')).toMatch(/span along X/)
  })
})

describe('analyse_wing — it refuses with a sentence', () => {
  it('no body, or more than one', () => {
    const { document, id, spar } = wingAndSpar()
    expect(call(document, 'analyse_wing', { ids: [], ...EXAMPLE }).error).toMatch(/one wing body/i)
    expect(call(document, 'analyse_wing', { ids: [id, spar], ...EXAMPLE }).error).toMatch(/one wing body/i)
  })

  it('a body that is not there, and a spar that is not there', () => {
    const { document, id } = wing()
    expect(call(document, 'analyse_wing', { ids: ['nope-1'], ...EXAMPLE }).error).toMatch(/describe_scene/)
    expect(call(document, 'analyse_wing', { ids: [id], sparId: 'nope-2', ...EXAMPLE }).error).toMatch(/spar/i)
  })

  it('the wing named as its own spar', () => {
    const { document, id } = wing()
    expect(call(document, 'analyse_wing', { ids: [id], sparId: id, ...EXAMPLE }).error).toMatch(/own spar|different body/i)
  })

  it('a mass or load factor that is missing or not a number, and a span, speed or lift coefficient that is not positive', () => {
    const { document, id } = wing()
    const said = (/** @type {any} */ result) => `${result.error} ${result.reason ?? ''}`
    expect(said(call(document, 'analyse_wing', { ids: [id], loadFactor: 4 }))).toMatch(/massKg/)
    expect(call(document, 'analyse_wing', { ids: [id], massKg: 0, loadFactor: 4 }).error).toMatch(/massKg/)
    expect(said(call(document, 'analyse_wing', { ids: [id], massKg: 1 }))).toMatch(/loadFactor/)
    expect(call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4, spanMm: -5 }).error).toMatch(/spanMm/)
    expect(call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4, airspeedMPerS: 0 }).error).toMatch(/airspeedMPerS/)
    expect(call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4, maxLiftCoefficient: 0 }).error).toMatch(/maxLiftCoefficient/)
  })

  it('an unknown material, naming the known ones', () => {
    const { document, id, spar } = wingAndSpar()
    expect(call(document, 'analyse_wing', { ids: [id], sparId: spar, ...EXAMPLE, material: 'balsa' }).error).toMatch(/pla/i)
  })

  it('a body too short and fat to be a wing', () => {
    const document = createDocument()
    const cube = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [30, 30, 30] } })
    expect(call(document, 'analyse_wing', { ids: [cube], ...EXAMPLE }).error).toMatch(/not long and thin/i)
  })

  it('a sketch that is not an airfoil loft is read from sections instead, and says why', () => {
    const document = createDocument()
    const plain = create(document, {
      op: 'primitive.sketch',
      positionMm: [0, 0, 0],
      params: { slices: [{ id: 's1', zMm: 0, profiles: [{ id: 'p', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [40, 0], [40, 10], [0, 10]] }] }], extrusion: { method: 'linear', heightMm: 100 } },
    })
    const result = call(document, 'analyse_wing', { ids: [plain], massKg: 1, loadFactor: 2 })
    expect(result.error).toBeUndefined()
    expect(result.wing.reader).toBe('sections')
    expect(result.assumptions.join(' ')).toMatch(/airfoil outline/i)
  })

  it('a spar that does not run along the wing’s span', () => {
    const { document, id } = wing()
    const across = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [500, 8, 8] } })
    expect(call(document, 'analyse_wing', { ids: [id], sparId: across, ...EXAMPLE }).error).toMatch(/along the span/i)
  })
})

describe('analyse_wing — the registry', () => {
  it('is offered on the ai, mcp and webmcp transports, read-only', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp', 'webmcp'])) {
      expect(tools.toolsFor(transport).map((tool) => tool.name)).toContain('analyse_wing')
    }
  })

  it('names the unit in every numeric property’s description (ai-053)', () => {
    const definition = /** @type {any} */ (tools.definitions('mcp').find((entry) => entry.name === 'analyse_wing'))
    const properties = definition.inputSchema.properties
    expect(properties.massKg.description).toMatch(/kilogram/i)
    expect(properties.loadFactor.description).toMatch(/\bg\b|times/i)
    expect(properties.spanMm.description).toMatch(/millimetre/i)
    expect(properties.airspeedMPerS.description).toMatch(/metres per second/i)
    expect(properties.maxLiftCoefficient.description).toMatch(/dimensionless|no unit|ratio|coefficient/i)
    expect(properties.buildDirection.description).toMatch(/world axes/i)
    expect(definition.description).toMatch(/newtons/i)
    expect(definition.description).toMatch(/N·m|newton-metres|newton metres/i)
  })
})

describe('analyse_wing — the root point and the panel’s default span (TODO/ui-211)', () => {
  it('gives the root’s mid-chord in world millimetres, for a marker when there is no spar', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], ...EXAMPLE })
    const [x, y, z] = result.wing.rootMidChordMm
    expect(x).toBeCloseTo(60, 0)
    expect(Math.abs(y)).toBeLessThan(8)
    expect(z).toBeCloseTo(0, 3)
  })

  it('gives the span the tool assumes without spanMm, and none for a body that is no wing', () => {
    const { document, id } = wing()
    const assumed = call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4 })
    expect(wingDefaultSpanMm(document, id)).toBeCloseTo(assumed.wing.spanMm, 3)
    const block = create(document, { op: 'primitive.cuboid', positionMm: [300, 0, 0], params: { size: [20, 20, 20] } })
    expect(wingDefaultSpanMm(document, block)).toBeNull()
    expect(wingDefaultSpanMm(document, 'gone')).toBeNull()
  })
})

describe('analyse_wing — run by a person from the Analyse panel (TODO/ui-211)', () => {
  /** @param {import('../../core/document.js').WarpDocument} document @param {any} input */
  const byHand = (document, input) => /** @type {any} */ (createWingTool().run(/** @type {any} */ ({ document, byHand: true }), input))
  const AGENT = /describe_scene|analyse_wing|spanMm|sparId|airspeedMPerS|list_print_materials|massKg/

  it('advises nothing the panel has no control for, in the result', () => {
    const { document, id, spar } = wingAndSpar()
    for (const input of [{ ids: [id], massKg: 1, loadFactor: 4 }, { ids: [id], sparId: spar, ...EXAMPLE }]) {
      const result = byHand(document, input)
      expect(result.error).toBeUndefined()
      const words = [result.summary, result.temperatureNote ?? '', ...result.assumptions, ...result.notChecked].join(' ')
      expect(words).not.toMatch(AGENT)
    }
    expect(byHand(document, { ids: [id], massKg: 1, loadFactor: 4 }).assumptions.join(' ')).toContain('Real span')
    expect(byHand(document, { ids: [id], ...EXAMPLE }).notChecked.join(' ')).toContain('under Spar')
  })

  it('refuses a body that is no wing, and a spar across the span, in words for a person', () => {
    const { document, id } = wing()
    const block = create(document, { op: 'primitive.cuboid', positionMm: [300, 0, 0], params: { size: [20, 20, 20] } })
    const notWing = byHand(document, { ids: [block], massKg: 1, loadFactor: 4 })
    expect(notWing.error).toContain('not long and thin')
    expect(notWing.error).not.toMatch(AGENT)
    const across = byHand(document, { ids: [id], sparId: block, ...EXAMPLE })
    expect(across.error).toContain('under Spar')
    expect(across.error).not.toMatch(AGENT)
  })

  it('leaves the Assistant’s sentences as they were', () => {
    const { document, id } = wing()
    const result = call(document, 'analyse_wing', { ids: [id], massKg: 1, loadFactor: 4 })
    expect(result.assumptions.join(' ')).toMatch(/pass spanMm/)
    expect(result.notChecked.join(' ')).toMatch(/sparId/)
  })
})

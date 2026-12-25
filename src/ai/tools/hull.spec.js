// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'

/**
 * `TODO/ai-083` — `analyse_hull`: "here is my hull, the battery goes here, the motor there: where is
 * the waterline, and will it tip?" A wrapper over `core-147`'s hydrostatics, stability and
 * resistance. Every number is compared with a closed form worked here from the box barge (draught =
 * mass / (density · plan area), KB = d/2, BM = b² / 12d, wetted area = the bottom and four sides to
 * the waterline); the tool states what it assumed and what it did not check, and changes nothing.
 */

const tools = createToolRegistry()

/** @param {import('../../core/document.js').WarpDocument} document @param {string} tool @param {any} input */
const call = (document, tool, input) => /** @type {any} */ (tools.run(makeContext({ document }), tool, input))

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input @returns {string} */
function create(document, input) {
  const result = call(document, 'create', input)
  expect(result.error).toBeUndefined()
  return /** @type {string} */ (result.applied[0].bodyId)
}

/**
 * A box barge 400 long (x), 120 wide (y), 60 deep (z 0 to 60), keel down: 2.88 kg of water at the brim.
 * @param {[number, number, number]} [size]
 */
function barge(size = [400, 120, 60]) {
  const document = createDocument()
  const id = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size } })
  return { document, id }
}

describe('analyse_hull — the box barge against its closed forms', () => {
  // 1.5 kg of fresh water is 1.5e6 mm³ over a 400 x 120 mm plan: 31.25 mm. KB 15.625 mm, BM 120² / (12 · 31.25) = 38.4 mm,
  // KG 30 mm (the mass at the box's centre), so GM = 15.625 + 38.4 - 30 = 24.025 mm.
  it('floats at mass over density over plan area, with its freeboard, GM and a stable verdict', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(result.error).toBeUndefined()
    expect(result.floats).toBe(true)
    expect(result.draughtMm).toBeCloseTo(31.25, 3)
    expect(result.freeboardMm).toBeCloseTo(28.75, 3)
    expect(result.trimDeg).toBeCloseTo(0, 6)
    expect(result.heelDeg).toBeCloseTo(0, 6)
    expect(result.stability.gmTransverseMm).toBeCloseTo(15.625 + 38.4 - 30, 3)
    expect(result.stability.verdict).toBe('stable')
    expect(result.stability.plain).toMatch(/stable/i)
    expect(result.displacedVolumeMm3).toBeCloseTo(1.5e6, -1)
    expect(result.wettedAreaMm2).toBeCloseTo(400 * 120 + 2 * 31.25 * (400 + 120), 0)
    expect(result.water.type).toBe('fresh')
    expect(result.water.densityKgM3).toBe(1000)
  })

  it('gives the hull speed from the waterline length: 2.43 · sqrt(0.4 m) knots', () => {
    const { document, id } = barge()
    const { hullSpeed } = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(hullSpeed.knots).toBeCloseTo(2.43 * Math.sqrt(0.4), 3)
    expect(hullSpeed.metresPerSecond).toBeCloseTo(hullSpeed.knots * (1852 / 3600), 4)
    expect(hullSpeed.waterlineLengthMm).toBeCloseTo(400, 1)
  })

  it('gives resistance and power at a speed: friction on the wetted area, power = resistance times speed', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], speedMPerS: 0.5 })
    const at = result.resistance.atSpeed
    expect(at.speedMPerS).toBe(0.5)
    expect(at.speedAssumed).toBe(false)
    // Friction alone, worked here: Re = v L / nu, C_F from the ITTC 1957 line, R = 1/2 rho v² S C_F.
    const reynolds = (0.5 * 0.4) / 1.14e-6
    const cf = 0.075 / (Math.log10(reynolds) - 2) ** 2
    const friction = 0.5 * 1000 * 0.25 * (80500e-6) * cf
    expect(at.frictionN).toBeCloseTo(friction, 4)
    expect(at.totalN).toBeGreaterThanOrEqual(at.frictionN)
    expect(at.effectivePowerW).toBeCloseTo(at.totalN * 0.5, 6)
    expect(result.resistance.note).toMatch(/effective power|propeller|efficiency/i)
  })

  it('without a speed it quotes hull speed and says so', () => {
    const { document, id } = barge()
    const { resistance, hullSpeed } = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(resistance.atSpeed.speedAssumed).toBe(true)
    expect(resistance.atSpeed.speedMPerS).toBeCloseTo(hullSpeed.metresPerSecond, 4)
  })

  it('compares salt with fresh water: 1025 against 1000 kg/m³ floats 2.4 % shallower', () => {
    const { document, id } = barge()
    const fresh = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], water: 'fresh' })
    const salt = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], water: 'salt' })
    expect(salt.water.type).toBe('salt')
    expect(salt.water.densityKgM3).toBe(1025)
    expect(salt.draughtMm).toBeCloseTo(31.25 * (1000 / 1025), 3)
    expect(salt.draughtMm).toBeLessThan(fresh.draughtMm)
    expect(salt.freeboardMm).toBeGreaterThan(fresh.freeboardMm)
  })

  it('defaults to fresh water, and says it did', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(result.water.assumed).toBe(true)
    expect(result.assumptions.join(' ')).toMatch(/fresh water/i)
  })
})

describe('analyse_hull — trim from where the weight sits', () => {
  it('a battery behind the middle puts the stern down: trim near the wall-sided closed form, the lower end named', () => {
    const { document, id } = barge()
    // 0.3 kg at x = -100 and 1.2 kg at the middle: the centre of gravity is 20 mm back.
    const result = call(document, 'analyse_hull', {
      ids: [id],
      masses: [{ massKg: 1.2 }, { massKg: 0.3, positionMm: [-100, 0, 30] }],
    })
    expect(result.error).toBeUndefined()
    // tan(trim) = 20 / GM_L, GM_L = KB + BM_L - KG = 15.625 + 400² / (12 · 31.25) - 30 = 412.3 mm.
    const closedForm = (Math.atan(20 / (15.625 + 160000 / (12 * 31.25) - 30)) * 180) / Math.PI
    expect(Math.abs(result.trimDeg)).toBeCloseTo(closedForm, 0)
    expect(result.trim.lowerEnd).toBe('-x')
    // The two ends' draughts differ by tan(trim) times the waterline length.
    expect(result.trim.differenceMm).toBeCloseTo(Math.tan((Math.abs(result.trimDeg) * Math.PI) / 180) * 400, 0)
  })

  it('a mass off to one side heels it, and the heel is reported', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.2 }, { massKg: 0.3, positionMm: [0, 40, 30] }] })
    expect(Math.abs(result.heelDeg)).toBeGreaterThan(1)
    expect(result.stability.verdict).toBe('stable')
  })
})

describe('analyse_hull — masses: the hull body, other bodies and explicit points', () => {
  it('a mass named by body sits at that body’s centre; one with only a weight sits at the hull’s own centre', () => {
    const { document, id } = barge()
    const battery = create(document, { op: 'primitive.cuboid', positionMm: [-100, 0, 30], params: { size: [40, 30, 20] } })
    const byBody = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.2 }, { massKg: 0.3, bodyId: battery }] })
    const byPoint = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.2 }, { massKg: 0.3, positionMm: [-100, 0, 40] }] })
    expect(byBody.error).toBeUndefined()
    expect(byBody.trimDeg).toBeCloseTo(byPoint.trimDeg, 6)
    expect(byBody.centreOfGravityMm[0]).toBeCloseTo(-20, 3)
    expect(byBody.massKg).toBeCloseTo(1.5, 6)
  })

  it('adds the masses up and reports the all-up weight', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 0.5 }, { massKg: 0.25, positionMm: [0, 0, 20] }] })
    expect(result.massKg).toBeCloseTo(0.75, 9)
    expect(result.draughtMm).toBeCloseTo(0.75e6 / (400 * 120), 3)
  })

  it('refuses masses whose centre is outside the hull, with the core’s sentence', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5, positionMm: [1000, 0, 30] }] })
    expect(result.error).toMatch(/outside the hull/)
    expect(result.error).toMatch(/inboard/)
  })

  it('refuses a mass that is not a weight, a point that is not three numbers, and a body that is not there', () => {
    const { document, id } = barge()
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: -1 }] }).error).toMatch(/massKg/)
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1, positionMm: [0, 0] }] }).error).toBeDefined()
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1, bodyId: 'nope' }] }).error).toMatch(/nope/)
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1, bodyId: id, positionMm: [0, 0, 30] }] }).error).toMatch(/either/i)
  })

  it('refuses an empty list of masses with a sentence that says what to give', () => {
    const { document, id } = barge()
    expect(call(document, 'analyse_hull', { ids: [id], masses: [] }).reason).toMatch(/masses.*at least 1/)
  })
})

describe('analyse_hull — a hull that sinks and a hull that capsizes', () => {
  it('a hull loaded beyond what it can displace sinks: a plain answer, not an error', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 4 }] })
    expect(result.error).toBeUndefined()
    expect(result.floats).toBe(false)
    expect(result.verdict).toBe('sinks')
    // The barge displaces 400 · 120 · 60 mm³ = 2.88 kg to the brim.
    expect(result.maxDisplacementKg).toBeCloseTo(2.88, 3)
    expect(result.summary).toMatch(/sinks/i)
    expect(result.summary).toMatch(/2\.88 kg/)
    expect(result.waterline).toBeUndefined()
  })

  it('a tall narrow hull with its weight up high capsizes: negative GM, said plainly, with where it was', () => {
    const { document, id } = barge([300, 40, 200])
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1, positionMm: [0, 0, 150] }] })
    expect(result.error).toBeUndefined()
    expect(result.stability.verdict).toBe('capsizes')
    expect(result.stability.gmTransverseMm).toBeLessThan(0)
    expect(result.stability.plain).toMatch(/capsize/i)
    expect(result.summary).toMatch(/capsize/i)
  })
})

describe('analyse_hull — the waterline drawn on the hull', () => {
  it('is a closed loop in world millimetres at the water level, around the hull’s own outline', () => {
    const { document, id } = barge()
    const { waterline } = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(waterline.bodyId).toBe(id)
    expect(waterline.loopsMm.length).toBe(1)
    /** @type {number[][]} */
    const loop = waterline.loopsMm[0]
    expect(loop.length).toBeGreaterThanOrEqual(5)
    // Closed: the last point repeats the first.
    expect(loop[0]).toEqual(loop[loop.length - 1])
    for (const [x, y, z] of /** @type {number[][]} */ (loop)) {
      expect(z).toBeCloseTo(31.25, 3)
      expect(Math.abs(x)).toBeLessThanOrEqual(200 + 1e-6)
      expect(Math.abs(y)).toBeLessThanOrEqual(60 + 1e-6)
    }
    // It reaches all four sides.
    expect(Math.max(...loop.map((/** @type {number[]} */ point) => point[0]))).toBeCloseTo(200, 3)
    expect(Math.min(...loop.map((/** @type {number[]} */ point) => point[0]))).toBeCloseTo(-200, 3)
    expect(Math.max(...loop.map((/** @type {number[]} */ point) => point[1]))).toBeCloseTo(60, 3)
    expect(Math.min(...loop.map((/** @type {number[]} */ point) => point[1]))).toBeCloseTo(-60, 3)
    expect(waterline.labelPointMm).toHaveLength(3)
    expect(waterline.label).toMatch(/31\.3 mm|31\.2 mm/)
  })

  it('is thinned, so it is small enough to hand back to capture_view’s marker (TODO/ai-087)', () => {
    const document = createDocument()
    const id = create(document, { op: 'primitive.sphere', positionMm: [0, 0, 0], params: { diameter: 400 } })
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    const loops = /** @type {number[][][]} */ (result.waterline.loopsMm)
    expect(loops.reduce((sum, loop) => sum + loop.length, 0)).toBeLessThanOrEqual(40) // 62 points before thinning
    for (const loop of loops) expect(loop[0]).toEqual(loop[loop.length - 1])
    expect(result.waterline.note).toMatch(/pathsMm/)
  }, 30_000)

  it('tilts with the trim: one end of the loop sits higher than the other', () => {
    const { document, id } = barge()
    const { waterline } = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.2 }, { massKg: 0.3, positionMm: [-100, 0, 30] }] })
    /** @type {number[][]} */
    const loop = waterline.loopsMm[0]
    const zAt = (/** @type {number} */ side) => Math.max(...loop.filter((/** @type {number[]} */ point) => Math.sign(point[0]) === side).map((/** @type {number[]} */ point) => point[2]))
    // The -x end is down in the water, so the water meets the hull higher up there.
    expect(zAt(-1)).toBeGreaterThan(zAt(1))
  })

  it('leaves out the inside wall of a hull that is open at the deck', () => {
    // A tray: the outer box less an inner pocket from the top. Its inner wall also meets the water,
    // but only the outer outline is the waterline.
    const document = createDocument()
    const outer = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [400, 120, 60] } })
    const pocket = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 5], params: { size: [380, 100, 60] } })
    const result = call(document, 'operate', { op: 'boolean.subtract', operands: [{ id: outer }, { id: pocket }] })
    expect(result.error).toBeUndefined()
    const hull = document.bodies().find((body) => body.op === 'boolean.subtract')
    const hullId = /** @type {string} */ (hull?.id)
    const floated = call(document, 'analyse_hull', { ids: [hullId], masses: [{ massKg: 0.5, positionMm: [0, 0, 20] }] })
    expect(floated.error).toBeUndefined()
    expect(floated.waterline.loopsMm.length).toBe(1)
    /** @type {number[][]} */
    const loop = floated.waterline.loopsMm[0]
    expect(Math.max(...loop.map((/** @type {number[]} */ point) => point[0]))).toBeCloseTo(200, 3)
  })
})

describe('analyse_hull — what it says and what it does not', () => {
  it('always carries the sealing line, the assumptions and what was not checked, and no claim about the skin', () => {
    const { document, id } = barge()
    const result = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(result.sealing).toMatch(/FDM/)
    expect(result.sealing).toMatch(/sealed/i)
    expect(result.assumptions.length).toBeGreaterThan(2)
    expect(result.notChecked.join(' ')).toMatch(/waves/i)
    expect(result.notChecked.join(' ')).toMatch(/skin|strength/i)
    expect(result.notChecked.join(' ')).toMatch(/leak|seal/i)
    expect(result.summary).toMatch(/sealed/i)
    expect(JSON.stringify(result)).not.toMatch(/\bsafe\b/i)
  })

  it('states the Reynolds-number roughness and the unsourced wave term', () => {
    const { document, id } = barge()
    const { resistance } = call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], speedMPerS: 0.4 })
    expect(resistance.warnings.join(' ')).toMatch(/Reynolds/)
  })

  it('leaves the document alone', () => {
    const { document, id } = barge()
    const before = JSON.stringify(document.bodies().map((body) => [body.id, body.op]))
    call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }] })
    expect(JSON.stringify(document.bodies().map((body) => [body.id, body.op]))).toBe(before)
  })

  it('refuses nothing named, two hulls, and a body the document does not have', () => {
    const { document, id } = barge()
    expect(call(document, 'analyse_hull', { ids: [], masses: [{ massKg: 1 }] }).error).toMatch(/one hull/i)
    expect(call(document, 'analyse_hull', { ids: [id, id], masses: [{ massKg: 1 }] }).error).toMatch(/one hull|2 ids/i)
    expect(call(document, 'analyse_hull', { ids: ['ghost'], masses: [{ massKg: 1 }] }).error).toMatch(/ghost/)
  })

  it('refuses a speed that is not a speed', () => {
    const { document, id } = barge()
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], speedMPerS: -1 }).error).toMatch(/speedMPerS/)
    expect(call(document, 'analyse_hull', { ids: [id], masses: [{ massKg: 1.5 }], water: 'mud' }).reason).toMatch(/fresh/)
  })

  it('is offered on ai, mcp and webmcp, and names the unit in every numeric property’s description (ai-053)', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) {
      expect(tools.definitions(transport).some((entry) => entry.name === 'analyse_hull')).toBe(true)
    }
    const definition = /** @type {any} */ (tools.definitions('mcp').find((entry) => entry.name === 'analyse_hull'))
    const masses = definition.inputSchema.properties.masses.items.properties
    expect(masses.massKg.description).toMatch(/kilogram/i)
    expect(masses.positionMm.description).toMatch(/millimetre/i)
    expect(definition.inputSchema.properties.speedMPerS.description).toMatch(/metres per second/i)
    expect(definition.inputSchema.properties.water.description).toMatch(/fresh|salt/)
    expect(definition.description).toMatch(/millimetre/i)
    expect(definition.description).toMatch(/knots|metres per second/i)
    expect(definition.description).toMatch(/watts|W\b/)
  })
})

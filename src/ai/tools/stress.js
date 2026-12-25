// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `analyse_stress` (`TODO/ai-080`): a full analysis of one body on a voxel mesh, run from the
 * Assistant, the MCP server or WebMCP. "Show me where this bracket is stressed": the body is cut into
 * cubes (`core-140`, `mesh/voxelize.js`), held and loaded where the model says, and solved in the
 * analysis worker (`analysisClient.js`) by `core-141`'s static solver or `core-142`'s modal one.
 *
 * Modes: `static` (the peak von Mises stress, where it is, how far the body moves, the stress across
 * the print layers) and `modal` (the lowest natural frequencies and where each moves most). There is
 * no `thermal` mode: no heat solver is built yet (`core-145`), and a mode that cannot run is not
 * offered.
 *
 * ## What comes back
 *
 * The numbers with their units, where the peak is (a point in world millimetres and in words), the
 * mesh used, the accuracy the result is stated to, the solver's assumptions and what it did not
 * check. A static result also carries the **hand-formula cross-check** when one of `check_strength`'s
 * load cases fits (one load, held at one place or resting on two), and says when the two disagree by
 * more than {@link CROSS_CHECK_TOLERANCE}.
 *
 * The field for the viewport is registered with `render-012`'s registry
 * (`core/analysis/resultField.js`) and only its **handle** goes in the result, as `field`: the
 * Assistant's **Show on part** and `capture_view`'s `field` draw it. The arrays never go to the
 * model. Over MCP on a closed file there is no viewport, so there is no field: the numbers stand alone.
 *
 * ## By hand
 *
 * The Analyse panel runs this `run()` with `byHand` on the context (`TODO/ui-212`): a person there has no
 * `cellCount` to change and calls no tool, so the refusals they can reach name the panel's own controls.
 *
 * ## A long read
 *
 * A refusal it can give at once (not one body, nothing fixed, no load, over the cell cap) comes back
 * synchronously. Otherwise `run` returns `{ pending }` (`./index.js`, "Running a tool"): the meshing
 * and the solve run while the turn waits, with progress (`ctx.onProgress`), Stop (`ctx.signal`) and a
 * time cap ({@link LIMITS}`.stressSolveMs`). A body edited while it solves (in the document it reads,
 * or in the live project behind the Assistant's fork, `ctx.liveGeometryOf`) makes the answer stale:
 * it is discarded with a sentence, never drawn on a shape it was not computed for (ACCEPTANCE 24).
 *
 * ## Safety, as `check_strength`
 *
 * No margin is a pass and no safety factor is applied. A pressure part gets `check_strength`'s
 * {@link PRESSURE_WARNING} word for word and no margin at all: a full analysis does not make a
 * pressure part approvable. A part that holds a person or hangs over one gets {@link LOAD_TEST_LINE}.
 *
 * Read-only; no document write. Units: N, mm, MPa, g, Hz; world millimetres, Z up.
 *
 * @module ai/tools/stress
 */

import { checkLoadCase } from '../../core/analysis/loadCases.js'
import { knownMaterials, materialOf } from '../../core/analysis/materials.js'
import { createResultField, registerResultField } from '../../core/analysis/resultField.js'
import { LIMITS } from './limits.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'
import { LOAD_TEST_LINE, PRESSURE_WARNING } from './strength.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {import('./index.js').ToolContext} ToolContext */
/** @typedef {import('../../core/analysis/mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {'minusX' | 'plusX' | 'minusY' | 'plusY' | 'minusZ' | 'plusZ'} Side */

/**
 * How far a static peak may be from the hand formula's and still be said to agree, relative. The
 * voxel stress is read at cell centres, half a cell in from a smooth face: a bending peak reads low by
 * about h / d (one cell over the depth, 14 % at seven cells through it; a 100 × 10 × 10 mm cantilever
 * at 1.43 mm cells reads 17.6 % low in `stress.spec.js`), and the clamp's hold on the Poisson
 * contraction raises it where the body is held. core-141's own checks put the movement within 5 %.
 */
const CROSS_CHECK_TOLERANCE = 0.2

/** Standard gravity, m/s²: a mass's weight in newtons is its kilograms times this. */
const STANDARD_GRAVITY = 9.80665
/** The international avoirdupois pound, kg. */
const POUND_KG = 0.45359237
/** Newtons per unit of load (a mass is read as its weight under standard gravity). Also `lighten_part`'s (`./lighten.js`). */
export const LOAD_UNITS = Object.freeze({ N: 1, kg: STANDARD_GRAVITY, lb: POUND_KG * STANDARD_GRAVITY })
/** Grams per unit of mass. Also `lighten_part`'s mass target (`./lighten.js`). */
export const MASS_UNITS = Object.freeze({ g: 1, kg: 1000, lb: POUND_KG * 1000 })

/** The material read when none is named. */
const DEFAULT_MATERIAL = 'pla'
/** Solid cells a modal mesh aims for when none is asked: each step is several solves. */
const DEFAULT_MODAL_CELLS = 8000
/** Modes given when none is asked for, and the most that may be. */
const DEFAULT_MODES = 6
const MAX_MODES = 12

/** Each side: the axis it looks along and which way. */
export const SIDES = /** @type {Readonly<Record<Side, [0 | 1 | 2, 1 | -1]>>} */ (
  Object.freeze({ minusX: [0, -1], plusX: [0, 1], minusY: [1, -1], plusY: [1, 1], minusZ: [2, -1], plusZ: [2, 1] })
)
/** A side in words. */
export const SIDE_WORDS = Object.freeze({ minusX: 'left (−x)', plusX: 'right (+x)', minusY: 'front (−y)', plusY: 'back (+y)', minusZ: 'bottom (−z)', plusZ: 'top (+z)' })

const AXES = /** @type {const} */ (['x', 'y', 'z'])

/** @param {number} value @returns {number} Five significant figures, negative zero cleaned. */
const sig = (value) => Number(value.toPrecision(5)) + 0
/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))
/** @param {ArrayLike<number>} p @returns {string} */
export const pointText = (p) => `(${text(p[0])}, ${text(p[1])}, ${text(p[2])}) mm`

/**
 * Every number rounded for the model: points (`…Mm` triples) to 0.001 mm, the rest to five
 * significant figures.
 *
 * @param {any} value
 * @param {string} [key]
 * @returns {any}
 */
export function rounded(value, key = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) : value
  if (Array.isArray(value)) {
    if (/Mm$|N$/.test(key) && value.length === 3 && value.every((entry) => typeof entry === 'number')) {
      return value.map((entry) => Math.round(entry * 1000) / 1000 + 0)
    }
    return value.map((entry) => rounded(entry))
  }
  if (value && typeof value === 'object') {
    /** @type {Record<string, any>} */
    const out = {}
    for (const [name, entry] of Object.entries(value)) out[name] = rounded(entry, name)
    return out
  }
  return value
}

/**
 * Where a support, a load or a point mass sits: a whole side of the body, or near a point on it.
 * `lighten_part` (`./lighten.js`) takes its supports, loads and kept faces the same way.
 *
 * @type {Record<string, import('./schema.js').JsonSchema>}
 */
export const REGION = {
  side: {
    type: 'string',
    enum: Object.keys(SIDES),
    description:
      'A whole side of the body: the faces at its outermost extent looking that way. minusZ is the bottom, plusZ the top, minusX the left, plusX the right, minusY the front, plusY the back.',
  },
  atMm: vectorSchema(3, 'Instead of a side: a point [x, y, z] in world millimetres on the body’s surface; the surface within radiusMm of it is taken.'),
  normal: vectorSchema(3, 'With atMm: the outward direction of the face there, any length, so a point on a thin wall takes only that face.'),
  radiusMm: { type: 'number', description: 'With atMm: how far round the point, in millimetres. Default two mesh cells.' },
}

/** @returns {Tool} */
export function createStressTool() {
  return {
    name: 'analyse_stress',
    description:
      'Read-only full analysis of ONE body on a voxel mesh (TODO/ai-080), for a shape no hand formula fits; it takes seconds. ' +
      'mode static: where it is most stressed under the loads — the peak von Mises stress in MPa and where it is (a point in mm and in words), the largest movement in mm, the stress across the print layers against its allowable, ' +
      'and, when one load is held at one place or rests on two, the check_strength hand formula for comparison, saying when the two disagree. mode modal: the lowest natural frequencies in Hz and where each mode moves most. ' +
      'Give fixed (where it is held: a side, or a point on the body in world millimetres) and, for static, loads (a force in N, kg or lb on a side or a point, default straight down). ' +
      'If the user has not said where it is held or loaded, ask them; do not guess. Returns the mesh used, the stated accuracy, assumptions, notChecked, and field: a handle the Assistant’s Show on part and capture_view draw. ' +
      'No safety factor; it never says a part is safe. A pressure part carries the fixed warning to quote word for word, and no margin.',
    inputSchema: objectSchema(
      {
        ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one body id from describe_scene.' },
        mode: { type: 'string', enum: ['static', 'modal'], description: 'static: stress and movement under the loads. modal: natural frequencies (Hz) and mode shapes.' },
        fixed: {
          type: 'array',
          description: 'Where the body is held, at least one: each a side or a point on it. Held in all three axes unless fix names fewer.',
          items: objectSchema({ ...REGION, fix: { type: 'array', items: { type: 'string', enum: [...AXES] }, description: 'The axes held, default all three (a clamp). ["z"] is a body resting on a surface.' } }),
        },
        loads: {
          type: 'array',
          description: 'static: the forces, at least one, each on a side or a point of the body.',
          items: objectSchema(
            {
              ...REGION,
              force: objectSchema(
                {
                  value: { type: 'number', description: 'The size of the force, in the unit below.' },
                  unit: { type: 'string', enum: Object.keys(LOAD_UNITS), description: 'N (newtons), kg or lb; a mass is read as its weight under standard gravity, restated in N.' },
                },
                ['value', 'unit'],
                'The force, in N, kg or lb.',
              ),
              direction: vectorSchema(3, 'The way the force acts, any length, in world axes. Default [0, 0, -1]: straight down, a weight.'),
            },
            ['force'],
          ),
        },
        pointMasses: {
          type: 'array',
          description: 'modal only: masses the body carries (a motor, a battery), each on a side or a point of it.',
          items: objectSchema(
            {
              ...REGION,
              mass: objectSchema(
                {
                  value: { type: 'number', description: 'The mass, in the unit below.' },
                  unit: { type: 'string', enum: Object.keys(MASS_UNITS), description: 'g, kg or lb.' },
                },
                ['value', 'unit'],
                'The mass, in g, kg or lb.',
              ),
            },
            ['mass'],
          ),
        },
        modeCount: { type: 'integer', minimum: 1, maximum: MAX_MODES, description: `modal only: how many of the lowest modes, default ${DEFAULT_MODES}.` },
        material: { type: 'string', description: `A material id from list_print_materials (${knownMaterials().join(', ')}); default ${DEFAULT_MATERIAL}.` },
        buildDirection: vectorSchema(3, 'The printer’s up for the body as placed, in world axes, any length. Default [0, 0, 1]: printed as it sits.'),
        cellCount: {
          type: 'integer',
          minimum: 100,
          description: `How many cubes to cut the body into (finer is slower), at most ${LIMITS.stressCells.toLocaleString('en-US')}. Default 30,000 for static, ${DEFAULT_MODAL_CELLS.toLocaleString('en-US')} for modal.`,
        },
        holdsPressure: { type: 'boolean', description: 'True when the part holds a fluid or gas under pressure (a tube, a tank, a fitting).' },
        holdsPerson: { type: 'boolean', description: 'True when the part holds a person’s weight (a stool, a step, a handle).' },
        overhead: { type: 'boolean', description: 'True when the part hangs over a person (a shelf, a ceiling mount).' },
      },
      // fixed is checked in run, so a missing one is refused with the sentence that says why.
      ['ids', 'mode'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const ids = Array.isArray(input.ids) ? input.ids : []
      if (ids.length !== 1) {
        return {
          error:
            ids.length === 0
              ? 'Name exactly one body: analyse_stress analyses one body id. Call describe_scene for the ids there are.'
              : `analyse_stress analyses one body at a time; ${ids.length} ids were given. Call it once for each body.`,
        }
      }
      const found = findBody(ctx.document, ids[0])
      if (found.reason !== undefined) return { error: found.reason }
      const body = found.body

      const materialId = input.material ?? DEFAULT_MATERIAL
      const material = materialOf(materialId)
      if (!material.ok) return { error: material.reason }

      const fixed = Array.isArray(input.fixed) ? input.fixed : []
      if (fixed.length === 0) {
        return {
          error:
            'Say where the body is held (fixed): with nothing fixed it would fly away under any load, so there is no answer to find. ' +
            'Give a side (minusX … plusZ) or a point on the body for each support, and ask the user if they have not said.',
        }
      }
      const loads = input.mode === 'static' ? (Array.isArray(input.loads) ? input.loads : []) : []
      if (input.mode === 'static' && loads.length === 0) {
        return { error: 'There is no load to analyse: give at least one in loads (a force in N, kg or lb on a side or a point of the body), and ask the user if they have not said.' }
      }
      if (input.cellCount !== undefined && input.cellCount > LIMITS.stressCells) {
        return {
          error: `analyse_stress meshes at most ${LIMITS.stressCells.toLocaleString('en-US')} cells; ${input.cellCount} were asked for. Ask for fewer, or leave cellCount out (the default solves in seconds).`,
        }
      }
      for (const [index, region] of [...fixed, ...loads, ...(input.pointMasses ?? [])].entries()) {
        if (region.side === undefined && region.atMm === undefined) {
          return { error: `Each support, load and point mass needs a side or a point (atMm); entry ${index + 1} has neither.` }
        }
      }
      const forces = forcesOf(loads)
      if (!Array.isArray(forces)) return forces
      return { pending: analyse(ctx, input, body, { id: material.material.id, name: material.material.name }, fixed, loads, forces) }
    },
  }
}

/**
 * A solver's refusal as a person at the Analyse panel reads it (`TODO/ui-212`): neither Stress analysis
 * nor Lighten has a control for the cell size, so that advice is left off. `lighten_part`'s too.
 *
 * @param {string} reason
 * @returns {string}
 */
export function byHandReason(reason) {
  return reason.replace(/(?:, or|;) use larger cells(?=\.)/, '')
}

/**
 * Each load's force in newtons, as a vector and as a sentence, or the refusal for a zero direction.
 * Also `lighten_part`'s (`./lighten.js`).
 *
 * @param {any[]} loads `{ force: { value, unit }, direction? }` each, as the schema takes them.
 * @returns {{ newtons: number, forceN: Vec3, stated: string }[] | { error: string }}
 */
export function forcesOf(loads) {
  /** @type {{ newtons: number, forceN: Vec3, stated: string }[]} */
  const forces = []
  for (const load of loads) {
    const direction = load.direction ?? [0, 0, -1]
    const length = Math.hypot(direction[0], direction[1], direction[2])
    if (!(length > 0)) return { error: 'A load’s direction must not be zero: give the way it acts, such as [0, 0, -1] for straight down.' }
    const newtons = load.force.value * LOAD_UNITS[/** @type {keyof typeof LOAD_UNITS} */ (load.force.unit)]
    forces.push({
      newtons,
      forceN: /** @type {Vec3} */ (direction.map((/** @type {number} */ c) => (c / length) * newtons)),
      stated:
        load.force.unit === 'N'
          ? `${text(load.force.value)} N.`
          : `${text(load.force.value)} ${load.force.unit} is ${text(newtons)} N (its weight under standard gravity, 9.80665 m/s²).`,
    })
  }
  return forces
}

/**
 * The long part: mesh, solve in the worker, check the body did not change, shape the answer.
 *
 * @param {ToolContext} ctx
 * @param {any} input
 * @param {import('../../core/document.js').Body} body
 * @param {{ id: string, name: string }} material
 * @param {any[]} fixed
 * @param {any[]} loads
 * @param {{ newtons: number, forceN: Vec3, stated: string }[]} forces
 * @returns {Promise<Record<string, any>>}
 */
async function analyse(ctx, input, body, material, fixed, loads, forces) {
  const id = body.id
  const before = { document: body.geometry, live: ctx.liveGeometryOf?.(id) }
  const stale = () =>
    findBody(ctx.document, id).body?.geometry !== before.document || (ctx.liveGeometryOf !== undefined && ctx.liveGeometryOf(id) !== before.live)
  let reached = 0
  /** @param {number} fraction */
  const progress = (fraction) => {
    reached = Math.max(reached, Math.min(1, fraction))
    ctx.onProgress?.(reached)
  }
  progress(0)

  // The solver and the mesher are loaded on first use, so the registry's chunk does not carry them.
  const [{ voxelize }, gridModule, client] = await Promise.all([
    import('../../core/analysis/mesh/voxelize.js'),
    import('../../core/analysis/mesh/grid.js'),
    import('../../core/analysis/analysisClient.js'),
  ])
  if (ctx.signal?.aborted) return cancelled()

  const modal = input.mode === 'modal'
  const cellCount = input.cellCount ?? (modal ? DEFAULT_MODAL_CELLS : undefined)
  const cut = voxelize(body.geometry, cellCount === undefined ? {} : { cellCount })
  if (!cut.ok) return { error: `This body cannot be meshed for analysis: ${cut.reason}` }
  const grid = cut.grid
  progress(0.1)

  /** @type {any[]} */
  const supports = []
  for (const [index, region] of fixed.entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Support ${index + 1}`, region, grid) }
    supports.push({ nodes, label: `support ${index + 1}`, ...(Array.isArray(region.fix) && region.fix.length > 0 ? { fix: region.fix } : {}) })
  }
  /** @type {any[]} */
  const loadInputs = []
  for (const [index, region] of loads.entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Load ${index + 1}`, region, grid) }
    loadInputs.push({ nodes, forceN: forces[index].forceN, label: `load ${index + 1}` })
  }
  /** @type {any[]} */
  const masses = []
  for (const [index, region] of (modal ? input.pointMasses ?? [] : []).entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Point mass ${index + 1}`, region, grid) }
    masses.push({ nodes, massG: region.mass.value * MASS_UNITS[/** @type {keyof typeof MASS_UNITS} */ (region.mass.unit)], label: `point mass ${index + 1}` })
  }

  // Stop (the turn's signal) and the time cap both stop the solve; which one is said.
  const controller = new AbortController()
  const stop = () => controller.abort()
  ctx.signal?.addEventListener('abort', stop)
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, LIMITS.stressSolveMs)
  const options = { signal: controller.signal, onProgress: (/** @type {number} */ fraction) => progress(0.1 + 0.9 * fraction) }
  /** @type {any} */
  let solution
  try {
    const buildDirection = input.buildDirection ?? [0, 0, 1]
    solution = modal
      ? await client.solveModalOffThread({ grid, material: { id: material.id }, supports, pointMasses: masses, modeCount: input.modeCount ?? DEFAULT_MODES }, options)
      : await client.solveStaticOffThread({ grid, material: { id: material.id }, supports, loads: loadInputs, buildDirection }, options)
  } finally {
    clearTimeout(timer)
    ctx.signal?.removeEventListener('abort', stop)
  }
  // `TODO/ui-212`: a person at the Analyse panel is told what they can do there.
  const byHand = /** @type {any} */ (ctx).byHand === true
  if (!solution.ok) {
    if (timedOut) {
      const advice = byHand ? 'Try a simpler body, or try again with fewer other programs busy.' : 'Ask for a coarser mesh (a smaller cellCount), or analyse a simpler body.'
      return {
        error: `The solve ran for more than ${LIMITS.stressSolveMs / 60_000} minutes, so it was stopped and nothing was kept. ${advice}`,
      }
    }
    if (ctx.signal?.aborted || solution.cancelled === true) return cancelled()
    return { error: byHand ? byHandReason(solution.reason) : solution.reason }
  }
  if (stale()) {
    return {
      error: `The body changed while the analysis ran, so its result was discarded: it described the shape before the edit. ${byHand ? 'Press Run to analyse' : 'Run analyse_stress again on'} the body as it is now.`,
      stale: true,
    }
  }
  progress(1)

  const where = whereIn(gridModule, grid, supports)
  const shared = {
    body: { id, op: body.op },
    mode: input.mode,
    material,
  }
  const mesh = {
    cellSizeMm: cut.cellSizeMm,
    cells: cut.cellCount,
    nodes: grid.nodeCount,
    unknowns: solution.unknowns,
    volumeErrorPercent: cut.volumeError * 100,
    refinements: cut.refinements,
    capped: cut.capped,
    ...(cut.notes.length > 0 ? { notes: cut.notes } : {}),
  }
  const toolAssumptions = [
    `Material ${material.name}${input.material === undefined ? ' (none was named, so PLA is assumed; ask which plastic it is)' : ''}, from the material table.`,
    'Each support holds the surface it names rigidly in the axes given: stiffer than a real screw, clip or hand, which raises the stress right where it is held.',
  ]

  /** @type {Record<string, any>} */
  let out
  if (modal) {
    const modes = solution.result.modes
    if (modes.length === 0) return { error: 'No elastic mode was found: the supports leave the body free to move as a whole. Hold it in more places.' }
    const first = modes[0]
    const fieldOut = fieldFor(ctx, () =>
      registerResultField(createResultField({ bodyId: id, quantity: 'mode 1 shape (relative movement)', unit: 'relative', ...cellFieldFromNodes(grid, first.shape, true) })),
    )
    out = {
      ...shared,
      peak: { quantity: 'lowest natural frequency', frequencyHz: first.frequencyHz, unit: 'Hz', mode: 1, atMm: first.peakAtMm, where: where(first.peakAtMm) },
      modes: modes.map((/** @type {any} */ mode) => ({ number: mode.number, frequencyHz: mode.frequencyHz, atMm: mode.peakAtMm, where: where(mode.peakAtMm) })),
      freeMotions: solution.result.rigidBodyModes.map((/** @type {any} */ mode) => mode.motion),
      massG: solution.massG,
      converged: solution.result.converged,
      crossCheck: {
        fits: false,
        reason: 'check_strength has no vibration case, so there is no hand formula to compare with here; a straight bar held at one end has a first frequency of (1.875²/2π)·√(E·I / (ρ·A·L⁴)).',
      },
      mesh,
      accuracy: {
        statement:
          'On core-142’s checks, a clamped bar’s first frequency is within 5 % of Euler–Bernoulli at four cells through its depth. A part held rigidly vibrates higher than one held by screws or a hand; the shapes are relative, scaled so the largest movement is 1.',
      },
      ...fieldOut,
      summary: `Lowest natural frequency ${text(first.frequencyHz)} Hz (mode 1); it moves most ${where(first.peakAtMm)}.`,
      method: solution.method,
      assumptions: [...solution.assumptions, ...toolAssumptions],
      notChecked: [...cut.notChecked, ...solution.notChecked],
      safetyFactorApplied: false,
    }
  } else {
    const result = solution.result
    const vonMises = result.peak.vonMises
    const pressure = input.holdsPressure === true
    const fieldOut = fieldFor(ctx, () => registerResultField(createResultField({ bodyId: id, quantity: 'von Mises stress', unit: 'MPa', ...cellFieldFromCells(grid, result.vonMisesMpa, result.displacementMm) })))
    const peakWhere = where(vonMises.atMm)
    const layer = result.layerCheck
    const crossCheck = crossCheckOf(gridModule, body, grid, supports, loadInputs, forces, input.buildDirection, vonMises.valueMpa)
    out = {
      ...shared,
      ...(forces.length === 1 ? { load: { newtons: forces[0].newtons, stated: forces[0].stated } } : {}),
      loads: forces.map((force) => ({ newtons: force.newtons, forceN: force.forceN, stated: force.stated })),
      peak: { quantity: 'von Mises stress', stressMPa: vonMises.valueMpa, unit: 'MPa', atMm: vonMises.atMm, where: peakWhere },
      peakDisplacement: { valueMm: result.peak.displacement.valueMm, atMm: result.peak.displacement.atMm, where: where(result.peak.displacement.atMm) },
      peaks: {
        maxPrincipalMPa: { value: result.peak.maxPrincipal.valueMpa, atMm: result.peak.maxPrincipal.atMm },
        acrossLayersMPa: { value: result.peak.layerNormal.valueMpa, atMm: result.peak.layerNormal.atMm },
        layerShearMPa: { value: result.peak.layerShear.valueMpa, atMm: result.peak.layerShear.atMm },
      },
      layerCheck:
        layer === null
          ? null
          : {
              allowableMPa: { value: layer.allowableMpa.value, min: layer.allowableMpa.min, max: layer.allowableMpa.max },
              peakMPa: layer.peakMpa,
              ...(pressure ? {} : { margin: layer.margin }),
            },
      reactionN: result.reactionN,
      crossCheck,
      mesh,
      accuracy: {
        statement:
          'On core-141’s checks, the movement is within 5 % of beam theory with two or more cells through a section. Stress is read at cell centres on a stair-stepped surface: a bending peak on a smooth face reads low by about one cell over the depth (14 % at seven cells through it), ' +
          'and at a sharp inside corner or where the body is held it grows as the cells shrink, so read the peak as a place and a size, not a precise figure; a finer mesh (cellCount) narrows it.',
        crossCheckTolerancePercent: CROSS_CHECK_TOLERANCE * 100,
      },
      ...fieldOut,
      summary:
        `Peak von Mises ${text(vonMises.valueMpa)} MPa, ${peakWhere}; largest movement ${text(result.peak.displacement.valueMm)} mm.` +
        (pressure ? ' Not a pass: see the warning.' : layer !== null && layer.margin !== null ? ` Across-layer margin ${text(layer.margin)}, no safety factor.` : ''),
      method: solution.method,
      assumptions: [...solution.assumptions, ...toolAssumptions, 'Each load is spread over the surface it names by area.'],
      notChecked: [...cut.notChecked, ...solution.notChecked],
      safetyFactorApplied: false,
    }
    if (pressure) out.warning = PRESSURE_WARNING
  }
  if (input.holdsPerson === true || input.overhead === true) out.loadTest = LOAD_TEST_LINE
  return rounded(out)
}

/** @returns {Record<string, any>} */
function cancelled() {
  return { error: 'The analysis was cancelled (Stop) before it finished. Nothing was changed.', cancelled: true }
}

/**
 * The field handle and how to see it, or, with no viewport on this path, why there is none.
 *
 * @param {ToolContext} ctx
 * @param {() => string} register
 * @returns {{ field?: string, view: string }}
 */
function fieldFor(ctx, register) {
  if (ctx.origin === 'mcp' && ctx.live !== true) {
    return {
      view: 'No viewport on this path (MCP on a closed file): these numbers stand alone and no field was kept. Run it from the open app (the Assistant, or the live bridge) to colour the part; there capture_view with field draws it.',
    }
  }
  const field = register()
  return { field, view: `Show on part, on the Assistant’s result card, colours the body by this field with a legend; capture_view with field "${field}" draws it in a picture.` }
}

/**
 * The nodes a support, load or point mass lands on. Also `lighten_part`'s (`./lighten.js`).
 *
 * @param {typeof import('../../core/analysis/mesh/grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {any} region
 * @returns {Int32Array}
 */
export function regionNodes(gridModule, grid, region) {
  if (region.side !== undefined) return sideNodes(gridModule, grid, region.side)
  return gridModule.surfaceNodesNearPoint(grid, region.atMm, {
    ...(region.radiusMm === undefined ? {} : { radiusMm: region.radiusMm }),
    ...(region.normal === undefined ? {} : { normal: region.normal }),
  })
}

/**
 * The surface nodes on a side: those whose cell faces look that way, at the body's outermost
 * extent along it (a quarter of a cell's slack, since nodes sit on the lattice).
 *
 * @param {typeof import('../../core/analysis/mesh/grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {Side} side
 * @returns {Int32Array}
 */
function sideNodes(gridModule, grid, side) {
  const { nodes, outward } = gridModule.surfaceNodesOf(grid)
  const [axis, sign] = SIDES[side]
  const bit = gridModule.OUTWARD[side]
  const position = new Float64Array(3)
  let extreme = -Infinity
  for (let slot = 0; slot < nodes.length; slot += 1) {
    if ((outward[slot] & bit) === 0) continue
    gridModule.nodePositionMm(grid, nodes[slot], position)
    extreme = Math.max(extreme, sign * position[axis])
  }
  /** @type {number[]} */
  const found = []
  const slack = 0.25 * grid.cellSizeMm
  for (let slot = 0; slot < nodes.length; slot += 1) {
    if ((outward[slot] & bit) === 0) continue
    gridModule.nodePositionMm(grid, nodes[slot], position)
    if (sign * position[axis] >= extreme - slack) found.push(nodes[slot])
  }
  return Int32Array.from(found).sort()
}

/**
 * The sentence for a point that lands on no surface.
 *
 * @param {string} what
 * @param {any} region
 * @param {VoxelGrid} grid
 * @returns {string}
 */
export function offBody(what, region, grid) {
  const radius = region.radiusMm ?? 2 * grid.cellSizeMm
  return `${what} at ${pointText(region.atMm)} is not on the body: no surface${region.normal === undefined ? '' : ' facing that way'} lies within ${text(radius)} mm of it. Give a point on the body’s surface (describe_body gives its bounds), or a side.`
}

/**
 * The mean position of a set of nodes.
 *
 * @param {typeof import('../../core/analysis/mesh/grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes
 * @returns {Vec3}
 */
function centroidOf(gridModule, grid, nodes) {
  const position = new Float64Array(3)
  /** @type {Vec3} */
  const sum = [0, 0, 0]
  for (let i = 0; i < nodes.length; i += 1) {
    gridModule.nodePositionMm(grid, nodes[i], position)
    sum[0] += position[0]
    sum[1] += position[1]
    sum[2] += position[2]
  }
  return [sum[0] / nodes.length, sum[1] / nodes.length, sum[2] / nodes.length]
}

/**
 * A describer for points on this body: how far from where it is held, and which of the body's
 * outer sides it is on.
 *
 * @param {typeof import('../../core/analysis/mesh/grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {{ nodes: Int32Array }[]} supports
 * @returns {(pointMm: ArrayLike<number> | null) => string}
 */
export function whereIn(gridModule, grid, supports) {
  const position = new Float64Array(3)
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let node = 0; node < grid.nodeCount; node += 1) {
    gridModule.nodePositionMm(grid, node, position)
    for (let axis = 0; axis < 3; axis += 1) {
      low[axis] = Math.min(low[axis], position[axis])
      high[axis] = Math.max(high[axis], position[axis])
    }
  }
  const h = grid.cellSizeMm
  return (pointMm) => {
    if (pointMm === null) return 'nowhere: the field is zero everywhere'
    let nearest = Infinity
    for (const support of supports) {
      for (let i = 0; i < support.nodes.length; i += 1) {
        gridModule.nodePositionMm(grid, support.nodes[i], position)
        nearest = Math.min(nearest, Math.hypot(position[0] - pointMm[0], position[1] - pointMm[1], position[2] - pointMm[2]))
      }
    }
    /** @type {string[]} */
    const sides = []
    for (const [side, [axis, sign]] of /** @type {[Side, [number, number]][]} */ (Object.entries(SIDES))) {
      const edge = sign > 0 ? high[axis] : low[axis]
      if (Math.abs(edge - pointMm[axis]) <= 1.5 * h) sides.push(SIDE_WORDS[side])
    }
    const held = nearest <= 2 * h ? 'right next to where it is held' : `${text(nearest)} mm from where it is held`
    const at = sides.length === 0 ? 'inside the body' : `on its ${sides.join(' and ')} side${sides.length > 1 ? 's' : ''}`
    return `${held}, ${at}, at ${pointText(pointMm)}`
  }
}

/**
 * The hand-formula cross-check, when one of `check_strength`'s load cases fits: one load, held at
 * one place (a cantilever) or resting on two (a beam).
 *
 * @param {typeof import('../../core/analysis/mesh/grid.js')} gridModule
 * @param {import('../../core/document.js').Body} body
 * @param {VoxelGrid} grid
 * @param {{ nodes: Int32Array }[]} supports
 * @param {{ nodes: Int32Array }[]} loads
 * @param {{ newtons: number, forceN: Vec3 }[]} forces
 * @param {Vec3 | undefined} buildDirection
 * @param {number} analysisPeakMPa
 * @returns {Record<string, any>}
 */
function crossCheckOf(gridModule, body, grid, supports, loads, forces, buildDirection, analysisPeakMPa) {
  if (loads.length !== 1 || (supports.length !== 1 && supports.length !== 2)) {
    return {
      fits: false,
      reason: `No hand formula of check_strength fits: it reads one load, held at one place (cantilever) or resting on two (beam); this has ${loads.length} loads and ${supports.length} supports.`,
    }
  }
  const loadCase = supports.length === 1 ? 'cantilever' : 'beam'
  const formula = checkLoadCase(body.geometry, {
    loadCase,
    heldAtMm: supports.map((support) => centroidOf(gridModule, grid, support.nodes)),
    loadAtMm: centroidOf(gridModule, grid, loads[0].nodes),
    loadN: forces[0].newtons,
    loadDirection: forces[0].forceN,
    ...(buildDirection === undefined ? {} : { buildDirection }),
  })
  if (formula.ok !== true || typeof formula.peak.stressMPa !== 'number') {
    return { fits: false, loadCase, reason: `The ${loadCase} hand formula does not fit this body: ${formula.ok === true ? 'it gives no stress' : formula.reason}` }
  }
  const formulaPeakMPa = formula.peak.stressMPa
  const difference = Math.abs(analysisPeakMPa - formulaPeakMPa) / formulaPeakMPa
  const agree = difference <= CROSS_CHECK_TOLERANCE
  const tolerance = CROSS_CHECK_TOLERANCE * 100
  return {
    fits: true,
    loadCase,
    formula: formula.formula.name,
    formulaPeakMPa,
    formulaWhere: formula.peak.where,
    analysisPeakMPa,
    differencePercent: difference * 100,
    tolerancePercent: tolerance,
    agree,
    sentence: agree
      ? `The full analysis and the ${loadCase} hand formula agree: ${text(analysisPeakMPa)} MPa against ${text(formulaPeakMPa)} MPa, ${text(difference * 100)} % apart, inside the ${tolerance} % this mesh is stated to.`
      : `The full analysis and the ${loadCase} hand formula disagree: ${text(analysisPeakMPa)} MPa against ${text(formulaPeakMPa)} MPa, ${text(difference * 100)} % apart, more than the ${tolerance} % this mesh is stated to. ` +
        'Say so, and do not pick one: the formula assumes a straight bar with the load where it says, and the mesh is coarse at corners and supports.',
  }
}

/**
 * A field's grid and arrays from one value a cell and the nodes' displacement (the cell's is the
 * mean of its eight corners). Cells with no material hold `NaN`.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} cellValues One an element.
 * @param {Float64Array} nodeDisplacementMm Three a node.
 * @returns {{ originMm: number[], cellMm: number, dims: number[], values: Float32Array, displacementMm: Float32Array }}
 */
function cellFieldFromCells(grid, cellValues, nodeDisplacementMm) {
  const cells = grid.dims[0] * grid.dims[1] * grid.dims[2]
  const values = new Float32Array(cells).fill(Number.NaN)
  const displacementMm = new Float32Array(cells * 3).fill(Number.NaN)
  for (let e = 0; e < grid.elementCount; e += 1) {
    const cell = grid.elementCell[e]
    values[cell] = cellValues[e]
    writeMeanDisplacement(grid, e, nodeDisplacementMm, displacementMm, cell)
  }
  return { originMm: [...grid.originMm], cellMm: grid.cellSizeMm, dims: [...grid.dims], values, displacementMm }
}

/**
 * A field from a node vector (a mode shape): each cell's value is the length of its mean movement.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} nodeVector Three a node.
 * @param {boolean} withDisplacement
 * @returns {{ originMm: number[], cellMm: number, dims: number[], values: Float32Array, displacementMm: Float32Array | null }}
 */
function cellFieldFromNodes(grid, nodeVector, withDisplacement) {
  const cells = grid.dims[0] * grid.dims[1] * grid.dims[2]
  const values = new Float32Array(cells).fill(Number.NaN)
  const displacementMm = new Float32Array(cells * 3).fill(Number.NaN)
  for (let e = 0; e < grid.elementCount; e += 1) {
    const cell = grid.elementCell[e]
    writeMeanDisplacement(grid, e, nodeVector, displacementMm, cell)
    values[cell] = Math.hypot(displacementMm[cell * 3], displacementMm[cell * 3 + 1], displacementMm[cell * 3 + 2])
  }
  return { originMm: [...grid.originMm], cellMm: grid.cellSizeMm, dims: [...grid.dims], values, displacementMm: withDisplacement ? displacementMm : null }
}

/**
 * @param {VoxelGrid} grid
 * @param {number} element
 * @param {Float64Array} nodeVector
 * @param {Float32Array} out
 * @param {number} cell
 * @returns {void}
 */
function writeMeanDisplacement(grid, element, nodeVector, out, cell) {
  let x = 0
  let y = 0
  let z = 0
  for (let corner = 0; corner < 8; corner += 1) {
    const node = grid.elementNodes[element * 8 + corner]
    x += nodeVector[node * 3]
    y += nodeVector[node * 3 + 1]
    z += nodeVector[node * 3 + 2]
  }
  out[cell * 3] = x / 8
  out[cell * 3 + 1] = y / 8
  out[cell * 3 + 2] = z / 8
}

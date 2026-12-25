// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `lighten_part` (`TODO/ai-081`): "make this bracket as light as you can while it still holds 50 lb".
 * The body is cut into cubes (`core-140`), and `core-143`'s topology optimisation
 * (`core/analysis/topopt/simp.js`) removes the material the loads do not need, down to a target
 * share of its volume or a target mass, with no overhang past the printer's limit and no member
 * thinner than a printable wall. The result lands as **one new body** at the original's place; the
 * original is **hidden, not deleted**, so **Undo AI turn** restores everything.
 *
 * ## The result is a mesh asset (the reversible default)
 *
 * An optimised layout is a surface around voxels: it has no sketch, dimensions or history to
 * re-express as features. It enters the document the way a mesh already does, as an import
 * (`docs/decisions/mesh-import.md`): a project part `user.<slug>` whose records are
 * `[asset.mesh, import.mesh]`, placed by one instance record and its translate. The document still
 * persists no derived mesh as state of its own: the asset is source data, like an imported STL.
 * Whether a *generated* mesh asset is acceptable, or the result must be re-expressed as features,
 * is the owner's open question; this takes the mesh asset, which Undo AI turn removes whole, and
 * says so in every result's `assumptions`.
 *
 * ## Size
 *
 * The extracted surface has several triangles on every cell face. It is decimated in the analysis
 * worker before it is stored (`topopt/decimate.js`: quadric edge collapse, each collapse within
 * {@link DECIMATION_TOLERANCE_CELLS} of a cell of the surface it came from), and the encoded mesh is
 * held to {@link LIMITS}`.lightenAssetBytes`; one over it is refused, writing nothing.
 *
 * ## The kept faces
 *
 * A held, loaded or kept face that is flat and square to the world axes lies in the original's own plane
 * (`TODO/FIND-core-153`): the cells are sized to fit the body's box where a size does (`voxelize`'s
 * `fitBox`), and the surface is moved onto the planes before it is decimated, which then keeps it on them
 * (`topopt/keptFaces.js`). A face the cells would miss by more than half a cell is refused before the
 * optimisation. Any other face is stepped by the cells. `keptFaces` gives every one's distance from the
 * original's, measured on the mesh that is stored.
 *
 * ## Landing
 *
 * One synchronous write, through `ctx.landWrite` when the transport hands one over (the live tab
 * diffs exactly that), in one `document.batch` with the call's origin: `importUserPart` (the part
 * definition and the records that place it), the original's colour copied on, and the original
 * hidden (`setViewHidden`). Never the local undo stack. On the Assistant's fork it lands in the
 * turn's `ai` merge, which Undo AI turn takes back (`core/mergeUndo.js` puts the hide back too).
 *
 * The long read and the write are two functions (`TODO/ui-210`): {@link optimiseLighten} writes
 * nothing, and {@link writeLightened} is the write alone. The tool runs one then the other; the
 * Analyse panel previews the first and lands the second as one `local` step when a person says Apply.
 *
 * ## A long write
 *
 * Refusals it can give at once (not one body, nothing fixed, no load, nothing to keep, no target or
 * one that is not lighter, a tilted build direction, over the cell cap) come back synchronously.
 * Otherwise `run` returns `{ pending }` (`./index.js`, "Running a tool"): the optimisation and the
 * stress solve of the result run in the analysis worker with progress, Stop and a time cap
 * ({@link LIMITS}`.lightenSolveMs`). A body edited meanwhile discards the result, writing nothing.
 *
 * Units: N, mm, MPa, g; world millimetres, Z up.
 *
 * @module ai/tools/lighten
 */

import { lookupEntry } from '../../core/kernel/registry.js'
import { composeIntent } from '../../core/intent.js'
import { recordsForDrop } from '../../core/library.js'
import { knownMaterials, materialOf, printedAllowables } from '../../core/analysis/materials.js'
import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { projectImportIdentity } from '../../core/userPartTools.js'
import { buildMeshAsset, encodedByteLength, validateMeshAsset } from '../../io/meshAsset.js'
import { meshPartDefinition } from '../../io/meshPart.js'
import { LIMITS, assertWriteOrigin } from './limits.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema, withRationale } from './schema.js'
import { LOAD_TEST_LINE } from './strength.js'
import { LOAD_UNITS, MASS_UNITS, REGION, SIDES, SIDE_WORDS, byHandReason, forcesOf, offBody, pointText, regionNodes, rounded, whereIn } from './stress.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {import('./index.js').ToolContext} ToolContext */
/** @typedef {import('../../core/analysis/mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */

/** The decimation tolerance, as a share of the design volume's cell size. */
export const DECIMATION_TOLERANCE_CELLS = 0.25

/** Design cells when none is asked: each iteration is a solve. */
const DEFAULT_CELLS = 3000
/** Iterations when none is asked: enough for a load path to settle on the default mesh. */
const DEFAULT_ITERATIONS = 80
/** The optimiser's own cap on iterations (`MAX_ITERATIONS`, `topopt/simp.js`). */
const MAX_ITERATIONS = 300
/** The overhang limit when none is given, degrees from the build direction (`simp.js`'s default). */
const DEFAULT_OVERHANG_DEG = 45
/** The largest the overhang filter takes (`MAX_OVERHANG_DEG`, `topopt/filters.js`). */
const MAX_OVERHANG_DEG = 75
const DEFAULT_MATERIAL = 'pla'
/** A kept face this near the original's plane is said to be in it, mm. */
const IN_PLANE_MM = 1e-3

/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))

/**
 * Whether a direction lies along one axis of the world (the voxel grid's axes), any length.
 *
 * @param {readonly number[]} direction
 * @returns {boolean}
 */
function alongAnAxis(direction) {
  const length = Math.hypot(direction[0], direction[1], direction[2])
  if (!(length > 0)) return false
  return direction.filter((component) => Math.abs(component) / length > 1e-9).length === 1
}

/**
 * @param {{ maxAssetBytes?: number }} [options] `maxAssetBytes`: the asset cap, a seam for the spec;
 *   {@link LIMITS}`.lightenAssetBytes` otherwise.
 * @returns {Tool}
 */
export function createLightenTool(options = {}) {
  const maxAssetBytes = options.maxAssetBytes ?? LIMITS.lightenAssetBytes
  return {
    name: 'lighten_part',
    description:
      'Make ONE body lighter while it still carries its loads (TODO/ai-081): a topology optimisation removes the material the loads do not need, down to a target, ' +
      'with no overhang past the printer’s limit and no member thinner than a printable wall. It takes tens of seconds. ' +
      'It lands one new body at the original’s place, named after it, and hides the original (not deleted); Undo AI turn restores everything. ' +
      'Give fixed (where it is held), loads (forces in N, kg or lb), keep (faces that must stay: screw faces, a shelf face), and target: a share of its volume or a mass. ' +
      'If the user has not said where it is held, loaded, what must stay, or how it prints, ask them; do not guess. ' +
      'Returns the mass before and after in grams, the new part’s peak von Mises stress in MPa with its stated accuracy, assumptions and notChecked. ' +
      'The new body is a mesh, not editable features. No safety factor; it never says a part is safe.',
    inputSchema: withRationale(
      objectSchema(
        {
          ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one body id from describe_scene: a closed (watertight) body.' },
          fixed: {
            type: 'array',
            description: 'Where the body is held, at least one: each a side or a point on it. Held in all three axes unless fix names fewer.',
            items: objectSchema({ ...REGION, fix: { type: 'array', items: { type: 'string', enum: ['x', 'y', 'z'] }, description: 'The axes held, default all three (a clamp).' } }),
          },
          loads: {
            type: 'array',
            description: 'The forces it must carry, at least one, each on a side or a point of the body. The material under a load is always kept.',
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
          keep: {
            type: 'array',
            description: 'The faces that must stay as they are, at least one (mounting faces, screw faces, a face something sits on): each a side or a point on the body. A layer of material is kept under each.',
            items: objectSchema({ ...REGION }),
          },
          target: objectSchema(
            {
              volumeFraction: { type: 'number', description: 'The share of the body’s volume to keep, more than 0 and less than 1 (0.4 keeps 40 %).' },
              mass: objectSchema(
                {
                  value: { type: 'number', description: 'The mass to aim for, in the unit below.' },
                  unit: { type: 'string', enum: Object.keys(MASS_UNITS), description: 'g, kg or lb.' },
                },
                ['value', 'unit'],
                'The mass to aim for, in g, kg or lb; less than the body’s own.',
              ),
            },
            [],
            'Exactly one of volumeFraction or mass.',
          ),
          material: { type: 'string', description: `A material id from list_print_materials (${knownMaterials().join(', ')}); default ${DEFAULT_MATERIAL}.` },
          buildDirection: vectorSchema(3, 'The printer’s up for the body as placed, in world axes, along one axis (±x, ±y or ±z). Default [0, 0, 1]: printed as it sits. A part printed on its back face has the direction out of that face.'),
          maxOverhangDeg: {
            type: 'number',
            minimum: 0,
            maximum: MAX_OVERHANG_DEG,
            description: `How far a downward face may lean from the build direction and still print without support, in degrees; default ${DEFAULT_OVERHANG_DEG}.`,
          },
          cellCount: {
            type: 'integer',
            minimum: 100,
            description: `How many cubes to cut the body into (finer is slower), at most ${LIMITS.lightenCells.toLocaleString('en-US')}. Default ${DEFAULT_CELLS.toLocaleString('en-US')}.`,
          },
          maxIterations: { type: 'integer', minimum: 1, maximum: MAX_ITERATIONS, description: `Optimisation steps, each a solve; default ${DEFAULT_ITERATIONS}.` },
          holdsPerson: { type: 'boolean', description: 'True when the part holds a person’s weight (a stool, a step, a handle).' },
          overhead: { type: 'boolean', description: 'True when the part hangs over a person (a shelf, a ceiling mount).' },
        },
        // fixed, loads and keep are checked in run, so a missing one is refused with the sentence that says why.
        ['ids', 'target'],
      ),
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      assertWriteOrigin(ctx.origin)
      const started = optimiseLighten(ctx.document, input, ctx, { maxAssetBytes })
      if (!('pending' in started)) return started
      return { pending: started.pending.then((outcome) => ('error' in outcome ? outcome : landOutcome(ctx, input, outcome))) }
    },
  }
}

/**
 * @typedef {object} OptimiseContext What the long read needs of its caller; a {@link ToolContext} is one.
 * @property {AbortSignal} [signal] Stop.
 * @property {(fraction: number) => void} [onProgress] 0 to 1, never backwards.
 * @property {(id: string) => unknown} [liveGeometryOf] The body's geometry in the live document, when `document` is a fork of it.
 * @property {boolean} [byHand] A person is running it from the Analyse panel: the sentences name **Undo**, not
 *   Undo AI turn, and a refusal never advises an input the panel has no control for (`cellCount`).
 */

/**
 * @typedef {object} LightenLanding What {@link writeLightened} puts in the document.
 * @property {string} bodyId The original, which is hidden.
 * @property {string} name The new part's name.
 * @property {boolean} [exactName] Name the new body exactly `name`, not numbered as a dropped part is.
 * @property {import('../../io/meshAsset.js').MeshAssetRecord} record
 * @property {number} triangleCount
 * @property {Vec3} placeAt World mm.
 * @property {{ color?: number, colorAlpha?: number }} [colour] The original's own colour.
 */

/**
 * @typedef {object} LightenOutcome A finished optimisation; nothing has been written.
 * @property {Record<string, any>} result The tool's answer, less the `body` that exists only once it lands.
 * @property {{ value: number, min: number, max: number } | null} margin The material's strength across the
 *   layers (its weakest way) over the new peak von Mises stress: a ratio, no safety factor.
 * @property {LightenLanding} landing
 * @property {{ positions: Float32Array, indices: Uint32Array }} mesh The new surface, world mm, to draw.
 * @property {() => { error: string, stale: true } | null} stale The refusal once the original has changed since the run.
 */

/**
 * The long read behind `lighten_part`, writing nothing (`TODO/ui-210`): refusals at once, or a promise of
 * the finished shape with its figures.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {any} input The tool's input.
 * @param {OptimiseContext} [ctx]
 * @param {{ maxAssetBytes?: number }} [options]
 * @returns {{ error: string } | { pending: Promise<LightenOutcome | { error: string, cancelled?: true, stale?: true }> }}
 */
export function optimiseLighten(document, input, ctx = {}, options = {}) {
  const ids = Array.isArray(input.ids) ? input.ids : []
  if (ids.length !== 1) {
    return {
      error:
        ids.length === 0
          ? 'Name exactly one body: lighten_part lightens one body id. Call describe_scene for the ids there are.'
          : `lighten_part lightens one body at a time; ${ids.length} ids were given. Call it once for each body.`,
    }
  }
  const found = findBody(document, ids[0])
  if (found.reason !== undefined) return { error: found.reason }
  const body = found.body

  const material = materialOf(input.material ?? DEFAULT_MATERIAL)
  if (!material.ok) return { error: material.reason }

  const fixed = Array.isArray(input.fixed) ? input.fixed : []
  if (fixed.length === 0) {
    return {
      error:
        'Say where the body is held (fixed): with nothing fixed no load can be carried, so there is nothing to optimise. ' +
        'Give a side (minusX … plusZ) or a point on the body for each support, and ask the user if they have not said.',
    }
  }
  const loads = Array.isArray(input.loads) ? input.loads : []
  if (loads.length === 0) {
    return { error: 'There is no load to carry: give at least one in loads (a force in N, kg or lb on a side or a point of the body). With no load any shape is as good as another; ask the user what it holds.' }
  }
  const keep = Array.isArray(input.keep) ? input.keep : []
  if (keep.length === 0) {
    return {
      error:
        'Say which faces must stay (keep): the mounting or screw faces, a face something rests on. Without them the optimiser may remove the very faces the part is fixed by. Ask the user if they have not said.',
    }
  }
  if (input.cellCount !== undefined && input.cellCount > LIMITS.lightenCells) {
    return {
      error: `lighten_part optimises at most ${LIMITS.lightenCells.toLocaleString('en-US')} cells; ${input.cellCount} were asked for. Ask for fewer, or leave cellCount out (the default takes under a minute).`,
    }
  }
  const buildDirection = input.buildDirection ?? [0, 0, 1]
  if (!alongAnAxis(buildDirection)) {
    return {
      error:
        'The build direction must lie along one axis (±x, ±y or ±z): the overhang check works layer by layer on the grid. Give the printer’s up as an axis of the body as placed, or turn the body first.',
    }
  }
  for (const [index, region] of [...fixed, ...loads, ...keep].entries()) {
    if (region.side === undefined && region.atMm === undefined) {
      return { error: `Each support, load and kept face needs a side or a point (atMm); entry ${index + 1} has neither.` }
    }
  }
  const forces = forcesOf(loads)
  if (!Array.isArray(forces)) return forces

  const target = input.target ?? {}
  const hasFraction = target.volumeFraction !== undefined
  const hasMass = target.mass !== undefined
  if (hasFraction === hasMass) {
    return { error: 'Give one target: volumeFraction (the share of the volume to keep, such as 0.4) or mass (such as { value: 30, unit: "g" }), not both and not neither.' }
  }
  const properties = massPropertiesOf(body.geometry)
  if (!properties.ok) return { error: `This body cannot be lightened: ${properties.reason}` }
  const densityGPerMm3 = material.material.densityGPerCm3.value / 1000
  const massBeforeG = properties.volumeMm3 * densityGPerMm3
  /** @type {number} */
  let fraction
  if (hasFraction) {
    fraction = target.volumeFraction
    if (!(fraction > 0 && fraction < 1)) {
      return { error: `volumeFraction must be more than 0 and less than 1 (a lighter part keeps less than all of it); got ${fraction}.` }
    }
  } else {
    const targetG = target.mass.value * MASS_UNITS[/** @type {keyof typeof MASS_UNITS} */ (target.mass.unit)]
    fraction = targetG / massBeforeG
    if (!(fraction > 0 && fraction < 1)) {
      return {
        error: `A target of ${text(targetG)} g is not lighter than the body: it is ${text(massBeforeG)} g in ${material.material.name}. Give a mass below that, or a volumeFraction.`,
      }
    }
  }
  return {
    pending: optimise(document, ctx, input, body, {
      material: { id: material.material.id, name: material.material.name, densityGPerMm3, named: input.material !== undefined },
      fixed,
      loads,
      keep,
      forces,
      fraction,
      massBeforeG,
      buildDirection: /** @type {Vec3} */ (buildDirection),
      maxAssetBytes: options.maxAssetBytes ?? LIMITS.lightenAssetBytes,
    }),
  }
}

/**
 * The tool's write, once the optimisation has finished: land it and name the new body in the answer.
 *
 * @param {ToolContext} ctx
 * @param {any} input
 * @param {LightenOutcome} outcome
 * @returns {Record<string, any>}
 */
function landOutcome(ctx, input, outcome) {
  if (ctx.signal?.aborted) return cancelled()
  const stale = outcome.stale()
  if (stale !== null) return stale
  const landed = land(ctx, input, outcome.result.original.name, outcome.landing)
  if ('error' in landed) return landed
  ctx.onProgress?.(1)
  return { body: { id: landed.id, name: landed.name, op: landed.op }, ...outcome.result }
}

/**
 * @typedef {object} Plan What {@link optimiseLighten} checked, for the long part.
 * @property {{ id: string, name: string, densityGPerMm3: number, named: boolean }} material
 * @property {any[]} fixed
 * @property {any[]} loads
 * @property {any[]} keep
 * @property {{ newtons: number, forceN: Vec3, stated: string }[]} forces
 * @property {number} fraction The share of the design volume to keep.
 * @property {number} massBeforeG
 * @property {Vec3} buildDirection
 * @property {number} maxAssetBytes
 */

/** @returns {{ error: string, cancelled: true }} */
function cancelled() {
  return { error: 'The lightening was cancelled (Stop) before it finished. Nothing was changed.', cancelled: true }
}

/**
 * The assumption that names the face on the bed (`TODO/ui-214`): the one the build direction points away from.
 *
 * @param {Readonly<number[]>} buildDirection Along one axis, any length.
 */
function printedOn(buildDirection) {
  const axis = buildDirection.findIndex((value) => value !== 0)
  const face = `${buildDirection[axis] > 0 ? '\u2212' : '+'}${'XYZ'[axis]} face on the bed: overhangs are judged from there.`
  return axis === 2 && buildDirection[axis] > 0 ? `Printed as it sits, with its ${face}` : `Printed with its ${face}`
}

/**
 * The long part: mesh, optimise and decimate in the worker, solve the result, check the body did
 * not change, encode it, shape the answer. Writes nothing.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {OptimiseContext} ctx
 * @param {any} input
 * @param {import('../../core/document.js').Body} body
 * @param {Plan} plan
 * @returns {Promise<LightenOutcome | { error: string, cancelled?: true, stale?: true }>}
 */
async function optimise(document, ctx, input, body, plan) {
  const id = body.id
  const before = { document: body.geometry, live: ctx.liveGeometryOf?.(id) }
  const stale = () =>
    findBody(document, id).body?.geometry !== before.document || (ctx.liveGeometryOf !== undefined && ctx.liveGeometryOf(id) !== before.live)
  const staleResult = () => /** @type {const} */ ({
    error: `The body changed while it was being lightened, so the result was discarded and nothing was changed: it was computed for the shape before the edit. ${ctx.byHand === true ? 'Press Lighten to work on' : 'Run lighten_part again on'} the body as it is now.`,
    stale: true,
  })
  let reached = 0
  /** @param {number} fraction */
  const progress = (fraction) => {
    reached = Math.max(reached, Math.min(1, fraction))
    ctx.onProgress?.(reached)
  }
  progress(0)

  // The mesher, the optimiser and the solver are loaded on first use, so the registry's chunk does not carry them.
  const [{ voxelize }, gridModule, client, keptFaces] = await Promise.all([
    import('../../core/analysis/mesh/voxelize.js'),
    import('../../core/analysis/mesh/grid.js'),
    import('../../core/analysis/analysisClient.js'),
    import('../../core/analysis/topopt/keptFaces.js'),
  ])
  if (ctx.signal?.aborted) return cancelled()

  // Cells that fit the body's box, unless they take a count that was within the cap over it.
  const cellCount = input.cellCount ?? DEFAULT_CELLS
  let cut = voxelize(body.geometry, { cellCount, fitBox: true })
  if (cut.ok && cut.cellCount > LIMITS.lightenCells) cut = voxelize(body.geometry, { cellCount })
  if (!cut.ok) return { error: `This body cannot be cut into cells for the optimisation: ${cut.reason}` }
  const grid = cut.grid
  if (grid.elementCount > LIMITS.lightenCells) {
    return { error: `The body was cut into ${grid.elementCount.toLocaleString('en-US')} cells, over the ${LIMITS.lightenCells.toLocaleString('en-US')} an optimisation takes. Ask for fewer cells (cellCount).` }
  }
  progress(0.03)

  /** @type {any[]} */
  const supports = []
  for (const [index, region] of plan.fixed.entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Support ${index + 1}`, region, grid) }
    supports.push({ nodes, label: `support ${index + 1}`, ...(Array.isArray(region.fix) && region.fix.length > 0 ? { fix: region.fix } : {}) })
  }
  /** @type {any[]} */
  const loadInputs = []
  for (const [index, region] of plan.loads.entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Load ${index + 1}`, region, grid) }
    loadInputs.push({ nodes, forceN: plan.forces[index].forceN, label: `load ${index + 1}` })
  }
  // A kept face keeps every cell that touches it: one layer.
  const keptNode = new Uint8Array(grid.nodeCount)
  for (const [index, region] of plan.keep.entries()) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { error: offBody(`Kept face ${index + 1}`, region, grid) }
    for (const node of nodes) keptNode[node] = 1
  }

  // Where those faces are on the original, the ones that must stay first; and the way there from the cells'.
  const original = /** @type {import('../../core/analysis/topopt/keptFaces.js').OriginalSurface} */ (keptFaces.originalSurfaceOf(body.geometry))
  const named = [
    ...plan.keep.map((region, index) => ({ region, what: `kept face ${index + 1}`, nodes: regionNodes(gridModule, grid, region) })),
    ...plan.loads.map((region, index) => ({ region, what: `loaded face ${index + 1}`, nodes: loadInputs[index].nodes })),
    ...plan.fixed.map((region, index) => ({ region, what: `held face ${index + 1}`, nodes: supports[index].nodes })),
  ].map(({ region, what, nodes }) => {
    const [axis, sign] = region.side === undefined ? [] : SIDES[/** @type {keyof typeof SIDES} */ (region.side)]
    return {
      name: `${what}, ${region.side === undefined ? `at ${pointText(region.atMm)}` : `the ${SIDE_WORDS[/** @type {keyof typeof SIDE_WORDS} */ (region.side)]} side`}`,
      face: keptFaces.keptFaceOf(original, grid, axis === undefined || sign === undefined ? { nodes, atMm: region.atMm, normal: region.normal } : { nodes, side: { axis, sign } }),
    }
  })
  const missed = named.find(({ face }) => face.missedMm > 0)
  if (missed !== undefined) {
    const where = Number.isFinite(missed.face.missedMm) ? `the cells put it ${text(missed.face.missedMm)} mm from there, more than half a cell (${text(grid.cellSizeMm / 2)} mm)` : 'no cell has a face there'
    return {
      error:
        `${missed.name[0].toUpperCase()}${missed.name.slice(1)}, cannot be kept where it is: ${where}. The part of the body that carries it is thinner than a cell. ` +
        `${ctx.byHand === true ? 'Choose another face, or lighten the body without that thin part.' : 'Ask for smaller cells (a larger cellCount), or name another face.'} Nothing was changed.`,
    }
  }

  const kept = new Uint8Array(grid.elementCount)
  let keptCells = 0
  for (let e = 0; e < grid.elementCount; e += 1) {
    for (let corner = 0; corner < 8; corner += 1) {
      if (keptNode[grid.elementNodes[e * 8 + corner]] === 1) {
        kept[e] = 1
        keptCells += 1
        break
      }
    }
  }

  // Stop (the turn's signal) and the time cap both stop the work; which one is said.
  const controller = new AbortController()
  const stop = () => controller.abort()
  ctx.signal?.addEventListener('abort', stop)
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, LIMITS.lightenSolveMs)
  const toleranceMm = DECIMATION_TOLERANCE_CELLS * cut.cellSizeMm
  const maxOverhangDeg = input.maxOverhangDeg ?? DEFAULT_OVERHANG_DEG
  /** @type {any} */
  let solution
  /** @type {any} */
  let check
  /** @type {VoxelGrid | null} */
  let printed = null
  /** @type {any[]} */
  let printedSupports = []
  try {
    solution = await client.optimiseOffThread(
      { grid, kept, loads: loadInputs, supports, material: { id: plan.material.id }, volumeFraction: plan.fraction, buildDirection: plan.buildDirection, maxOverhangDeg },
      {
        maxIterations: input.maxIterations ?? DEFAULT_ITERATIONS,
        decimateToleranceMm: toleranceMm,
        faceMaps: keptFaces.axisMapsOf(original, grid, named.map(({ face }) => face)),
        signal: controller.signal,
        onProgress: (/** @type {number} */ fraction) => progress(0.05 + 0.8 * fraction),
      },
    )
    if (solution.ok && solution.surface !== null) {
      // The new part's stress: core-141 on the solid cells the surface was drawn from.
      const lattice = gridModule.createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy: Uint8Array.from(solution.solid) })
      printed = lattice
      /** @param {ArrayLike<number>} nodes */
      const moved = (nodes) => {
        /** @type {number[]} */
        const out = []
        for (let i = 0; i < nodes.length; i += 1) {
          const node = lattice.nodeOfLattice[grid.latticeOfNode[nodes[i]]]
          if (node >= 0) out.push(node)
        }
        return Int32Array.from(out)
      }
      printedSupports = supports.map((support) => ({ ...support, nodes: moved(support.nodes) })).filter((support) => support.nodes.length > 0)
      const printedLoads = loadInputs.map((load) => ({ ...load, nodes: moved(load.nodes) }))
      check = await client.solveStaticOffThread(
        { grid: lattice, material: { id: plan.material.id }, supports: printedSupports, loads: printedLoads, buildDirection: plan.buildDirection },
        { signal: controller.signal, onProgress: (/** @type {number} */ fraction) => progress(0.85 + 0.1 * fraction) },
      )
    }
  } finally {
    clearTimeout(timer)
    ctx.signal?.removeEventListener('abort', stop)
  }
  /** What to try next: the Assistant can change the mesh, a person at the panel cannot. */
  const advice = (/** @type {string} */ forTool, /** @type {string} */ byHand) => (ctx.byHand === true ? byHand : forTool)
  const refused = (/** @type {any} */ outcome, /** @type {string} */ what) => {
    if (timedOut) {
      return {
        error: `The optimisation ran for more than ${LIMITS.lightenSolveMs / 60_000} minutes, so it was stopped and nothing was changed. ${advice('Ask for a coarser mesh (a smaller cellCount) or fewer iterations (maxIterations).', 'Try again with fewer other programs busy, or on a faster computer.')}`,
      }
    }
    if (ctx.signal?.aborted || outcome.cancelled === true) return cancelled()
    return { error: `${what}: ${ctx.byHand === true ? byHandReason(outcome.reason) : outcome.reason}` }
  }
  if (!solution.ok) return refused(solution, 'The part could not be lightened')
  if (solution.surface === null) return { error: 'The optimisation drew no surface, so there is nothing to store. Nothing was changed.' }
  if (!check.ok) return refused(check, 'The lightened part could not be checked for stress, so it was not kept')
  if (solution.surface.openEdges > 0) {
    return { error: `The lightened surface is not closed (${solution.surface.openEdges} open edges), so it was not stored. Nothing was changed; ${advice('try another cellCount.', 'try keeping more of its volume.')}` }
  }
  if (stale()) return staleResult()

  // The asset: the decimated surface, encoded as an imported mesh is.
  const surface = solution.surface
  const positions = Float32Array.from(surface.positions)
  const indices = Uint32Array.from(surface.indices)
  const bytes = encodedByteLength(positions.length / 3, indices.length / 3)
  if (bytes > plan.maxAssetBytes) {
    return {
      error:
        `The lightened part’s mesh is ${bytes.toLocaleString('en-US')} bytes, over the ${plan.maxAssetBytes.toLocaleString('en-US')}-byte size cap for a generated mesh asset, ` +
        `so nothing was stored or changed. ${advice('Ask for a coarser mesh (a smaller cellCount): fewer cells draw fewer triangles.', 'Try a simpler body.')}`,
    }
  }
  const record = await buildMeshAsset({ positions, indices })
  const verdict = validateMeshAsset(record)
  if (!verdict.ok) return { error: `The lightened part’s mesh could not be stored: ${verdict.reason} Nothing was changed.` }
  if (ctx.signal?.aborted) return cancelled()
  if (stale()) return staleResult()

  // Where it goes: the mesh is in world millimetres; the import recentres it, the translate puts it back.
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < positions.length; v += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      low[axis] = Math.min(low[axis], positions[v + axis])
      high[axis] = Math.max(high[axis], positions[v + axis])
    }
  }
  const placeAt = /** @type {Vec3} */ ([(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2]])
  let volumeSix = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    volumeSix +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
  }
  const massAfterG = (volumeSix / 6) * plan.material.densityGPerMm3

  // How far each held, loaded and kept face is from the original's, on the mesh as it is stored.
  const meshTree = keptFaces.meshTreeOf(positions, indices)
  const faces = named.map(({ name, face }) => {
    const offset = keptFaces.keptFaceOffsetMm(face, original, meshTree, grid, /** @type {VoxelGrid} */ (printed))
    return { face: name, squareToAxes: face.squareToAxes, offsetMm: offset === null ? null : Math.round(offset * 1e4) / 1e4 }
  })

  // The new part's peak stress, and where.
  const result = check.result
  const vonMises = result.peak.vonMises
  const where = whereIn(gridModule, /** @type {VoxelGrid} */ (printed), printedSupports)
  const savedG = plan.massBeforeG - massAfterG
  const savedPercent = (savedG / plan.massBeforeG) * 100
  const overhang = solution.overhang
  const decimation = solution.decimation
  /** @type {Record<string, any>} */
  const out = {
    original: { id, name: body.name, hidden: true },
    material: { id: plan.material.id, name: plan.material.name },
    target: input.target.mass !== undefined ? { mass: input.target.mass, volumeFraction: plan.fraction } : { volumeFraction: plan.fraction },
    ...(plan.forces.length === 1 ? { load: { newtons: plan.forces[0].newtons, stated: plan.forces[0].stated } } : {}),
    loads: plan.forces.map((force) => ({ newtons: force.newtons, forceN: force.forceN, stated: force.stated })),
    mass: { unit: 'g', beforeG: plan.massBeforeG, afterG: massAfterG, savedG, savedPercent },
    stress: { quantity: 'von Mises stress', peakMPa: vonMises.valueMpa, unit: 'MPa', atMm: vonMises.atMm, where: where(vonMises.atMm), largestMovementMm: result.peak.displacement.valueMm },
    optimisation: {
      method: solution.method,
      iterations: solution.iterations,
      maxIterations: solution.maxIterations,
      converged: solution.converged,
      solidFraction: solution.solidFraction,
      stiffnessKeptPercent: (solution.solidCompliance / solution.printedCompliance) * 100,
      overhang: overhang === null ? null : { buildDirection: overhang.buildDirection, maxOverhangDeg: overhang.maxOverhangDeg, unsupportedCells: overhang.violations },
      minMemberMm: solution.minMemberMm,
      ...(solution.notes.length > 0 ? { notes: solution.notes } : {}),
    },
    mesh: { cellSizeMm: cut.cellSizeMm, cells: grid.elementCount, keptCells, volumeErrorPercent: cut.volumeError * 100 },
    keptFaces: { worstMm: Math.max(0, ...faces.map((face) => face.offsetMm ?? 0)), faces },
    decimation: { method: decimation.method, toleranceMm: decimation.toleranceMm, trianglesBefore: decimation.trianglesBefore, trianglesAfter: decimation.trianglesAfter },
    accuracy: {
      statement:
        `The peak stress is core-141’s on the solid cells the new surface was drawn from (cells of ${text(cut.cellSizeMm)} mm), at cell centres on a stair-stepped surface: ` +
        'a bending peak on a smooth face reads low by about one cell over the depth, and at a sharp inside corner or where it is held it grows as the cells shrink, so read it as a place and a size, not a precise figure. ' +
        'The stored mesh chamfers every convex edge by half a cell, which this solve does not see; run analyse_stress on the new body for its own figure.',
    },
    summary:
      `${body.name} lightened from ${text(plan.massBeforeG)} g to ${text(massAfterG)} g (${text(savedPercent)} % lighter) in ${plan.material.name}; ` +
      `peak von Mises ${text(vonMises.valueMpa)} MPa, ${where(vonMises.atMm)}. The original is hidden, not deleted.`,
    method: `${solution.method}. Mass after: the stored mesh’s enclosed volume times the material’s density.`,
    assumptions: [
      ...solution.assumptions,
      `Material ${plan.material.name}${plan.material.named ? '' : ' (none was named, so PLA is assumed; ask which plastic it is)'}, from the material table; mass is volume times its density.`,
      'Each support holds the surface it names rigidly in the axes given: stiffer than a real screw, clip or hand.',
      'Each load is spread over the surface it names by area; the material under a load and under each kept face (one layer of cells) is kept.',
      keptFacesSentence(faces),
      printedOn(plan.buildDirection),
      `The result is stored as a mesh asset (an imported mesh, docs/decisions/mesh-import.md), not editable features: it has no sketch, dimensions or history. This is the reversible default while the owner decides whether a generated mesh asset is acceptable; ${ctx.byHand === true ? 'Undo' : 'Undo AI turn'} removes it whole.`,
      `The surface was decimated before storing by ${decimation.method}, each collapse within ${DECIMATION_TOLERANCE_CELLS} of a cell (${text(decimation.toleranceMm)} mm) of the planes of the faces it replaced: ${decimation.trianglesBefore.toLocaleString('en-US')} triangles to ${decimation.trianglesAfter.toLocaleString('en-US')}.`,
      'The new body stands where the original did, in world axes: a turned original is lightened as it stands, and the new body carries no turn of its own.',
    ],
    notChecked: [...cut.notChecked, ...solution.notChecked, ...check.notChecked, 'Whether the new part fits what it mounts to beyond the kept faces.'],
    safetyFactorApplied: false,
  }
  if (input.holdsPerson === true || input.overhead === true) out.loadTest = LOAD_TEST_LINE
  // Counts stay exact: five significant figures would misstate a byte count against its cap.
  const shaped = rounded(out)
  const colour = body.colorOverrides?.find((override) => override.subPart === undefined)
  return {
    result: {
      ...shaped,
      decimation: { ...shaped.decimation, trianglesBefore: decimation.trianglesBefore, trianglesAfter: decimation.trianglesAfter },
      asset: { kind: 'mesh asset', triangles: indices.length / 3, bytes, capBytes: plan.maxAssetBytes },
    },
    margin: marginOf(plan, vonMises.valueMpa),
    landing: {
      bodyId: id,
      name: `${body.name} lightened`,
      record,
      triangleCount: indices.length / 3,
      placeAt,
      ...(colour === undefined ? {} : { colour: { color: colour.color, ...(colour.colorAlpha === undefined ? {} : { colorAlpha: colour.colorAlpha }) } }),
    },
    mesh: { positions, indices },
    stale: () => (stale() ? staleResult() : null),
  }
}

/**
 * How far the held, loaded and kept faces are from the original's, as a sentence.
 *
 * @param {{ face: string, squareToAxes: boolean, offsetMm: number | null }[]} faces
 * @returns {string}
 */
function keptFacesSentence(faces) {
  const off = faces.filter((face) => face.offsetMm === null || face.offsetMm > IN_PLANE_MM)
  const edges = 'less the half-cell chamfer along its edges'
  if (off.length === 0) return `Every held, loaded and kept face lies in the original’s plane within ${IN_PLANE_MM} mm, measured on the stored mesh, ${edges}.`
  const each = off.map(({ face, squareToAxes, offsetMm }) => {
    if (offsetMm === null) return `${face}: none of the face is left (it was held, not kept)`
    const why = squareToAxes ? 'the original has flat faces there closer together than the cells can tell apart' : 'it is not flat and square to the world axes, so the cells step along it'
    return `${face}: up to ${text(offsetMm)} mm (${why})`
  })
  return (
    `Measured on the stored mesh, ${off.length === 1 ? 'one face is' : `${off.length} faces are`} not where the original’s ${off.length === 1 ? 'is' : 'are'}: ${each.join('; ')}.` +
    (off.length < faces.length ? ` Every other held, loaded or kept face lies in the original’s plane within ${IN_PLANE_MM} mm, ${edges}.` : '')
  )
}

/**
 * How far the new peak is below the material's strength. A von Mises peak has no direction, so it is
 * judged as if it pulled the layers apart, the way a print is weakest: the lowest the margin can be.
 *
 * @param {Plan} plan
 * @param {number} peakMpa
 * @returns {{ value: number, min: number, max: number } | null}
 */
function marginOf(plan, peakMpa) {
  const allowables = printedAllowables({ material: plan.material.id, buildDirection: plan.buildDirection, stressDirection: plan.buildDirection })
  if (!allowables.ok || !(peakMpa > 0)) return null
  const strength = allowables.allowableStressMpa
  return { value: strength.value / peakMpa, min: strength.min / peakMpa, max: strength.max / peakMpa }
}

/**
 * The write alone: the part, its placement, the original's colour on it, the original hidden, in one
 * `document.batch`, so a throw anywhere leaves the document as it was.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {LightenLanding} landing
 * @param {import('../../core/document.js').TransactionOptions} transaction
 * @param {() => void} [beforeHide] Runs once the records are in, before the hide; a throw rolls back.
 * @returns {{ id: string, name: string, op: string }} The new body.
 */
export function writeLightened(document, landing, transaction, beforeHide) {
  const { placeAt } = landing
  const identity = projectImportIdentity(landing.name, {
    projectParts: document.userParts(),
    opTaken: (op) => lookupEntry(op) !== undefined || document.userParts().some((part) => part.op === op),
  })
  const definition = meshPartDefinition({ record: landing.record, name: identity.name, triangleCount: landing.triangleCount, op: identity.op })
  // Millimetres by construction: nothing for the person to confirm.
  const model = /** @type {any} */ (definition.records[1])
  model.params = { ...model.params, unitsConfirmed: true }
  return document.batch(
    () => {
      const records = document.importUserPart(
        /** @type {any} */ (definition),
        () => {
          const drop = recordsForDrop(definition.op, { x: placeAt[0], y: placeAt[1] }, document)
          if (landing.exactName === true) drop[0].name = identity.name
          const translate = drop.find((entry) => entry.op === 'transform.translate')
          if (translate !== undefined) translate.params = { ...translate.params, vector: [placeAt[0], placeAt[1], placeAt[2]] }
          return drop
        },
        transaction,
      )
      const created = records[0]
      const newId = /** @type {string} */ (created.id)
      if (landing.colour !== undefined) document.setColorOverride(newId, landing.colour, transaction)
      beforeHide?.()
      document.setViewHidden(landing.bodyId, { hidden: true }, { origin: transaction.origin })
      return { id: newId, name: /** @type {string} */ (created.name), op: definition.op }
    },
    { label: transaction.label },
  )
}

/**
 * Why a landing failed, as a sentence.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function landingFailure(error) {
  return `The lightened part could not be added: ${error instanceof Error ? error.message.replace(/^document\.\w+: /, '') : String(error)} Nothing was changed.`
}

/**
 * The tool's one synchronous write ({@link writeLightened}) under the turn's record limit, through
 * `ctx.landWrite` when the transport hands one over.
 *
 * @param {ToolContext} ctx
 * @param {any} input
 * @param {string} originalName
 * @param {LightenLanding} landing
 * @returns {{ id: string, name: string, op: string } | { error: string, stop?: true, limit?: string }}
 */
function land(ctx, input, originalName, landing) {
  const { document, turn } = ctx
  const intent = composeIntent(ctx.request ?? ctx.prompt?.text, input.rationale)
  const transaction = { origin: /** @type {string} */ (ctx.origin), label: `Lighten ${originalName}`, ...(intent === undefined ? {} : { intent }) }
  /** @type {import('./limits.js').LimitHit | null} */
  let hit = null
  /** @type {{ id: string, name: string, op: string } | null} */
  let made = null
  const write = () => {
    const entriesBefore = document.entries.length
    made = writeLightened(document, landing, transaction, () => {
      hit = turn.canAppend(document.entries.length - entriesBefore)
      if (hit !== null) throw new LimitStop()
    })
    turn.commitRecords(document.entries.length - entriesBefore)
  }
  try {
    if (ctx.landWrite !== undefined) ctx.landWrite(write)
    else write()
  } catch (error) {
    if (error instanceof LimitStop && hit !== null) return hit
    return { error: landingFailure(error) }
  }
  return /** @type {{ id: string, name: string, op: string }} */ (/** @type {unknown} */ (made))
}

/** Thrown inside the batch to roll it back when the turn's record limit would be passed. */
class LimitStop extends Error {}

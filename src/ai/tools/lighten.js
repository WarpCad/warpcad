// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `lighten_part` (`TODO/ai-081`): "make this bracket as light as you can while it still holds 50 lb".
 * The body is cut into cubes (`core-140`), and `core-143`'s topology optimisation
 * (`core/analysis/topopt/simp.js`) removes the material the loads do not need, down to a target
 * share of its volume or a target mass, with no overhang past the printer's limit and no member
 * thinner than a printable wall. The faces that must stay are outside that limit (`TODO/FIND-core-197`), and so is what is
 * kept over the share that prints that way up (`TODO/FIND-core-198`): when a mesh needs support, the answer says how much.
 *
 * ## What lands: pockets when they hold, else the mesh (`TODO/FIND-ai-086`)
 *
 * That shape is a mesh. A second stage in the worker (`core/analysis/topopt/asPockets.js`) then looks for
 * pockets cut straight through the original that hold as well at the same mass, and checks the pocketed part
 * itself. When it passes, a sketch, its turn and a Subtract land **in the original's place**, and the mass,
 * stress, margin and movement given are that part's own. A bracket may be cut along two axes, with a sketch and a
 * Subtract for each (`TODO/FIND-core-156`). Otherwise **the mesh** lands beside the original, which
 * is hidden, and the answer says why ({@link meshBecause}). `lands` says which, and comes first.
 *
 * The mesh enters the document as an import does (`docs/decisions/mesh-import.md`): a project part
 * `user.<slug>` whose records are `[asset.mesh, import.mesh]`, placed by one instance record and its translate.
 * The asset is source data, like an imported STL, so no derived mesh is document state.
 *
 * ## Size
 *
 * The extracted surface has several triangles on every cell face. It is decimated in the analysis
 * worker before it is stored (`topopt/decimate.js`: quadric edge collapse, each collapse within
 * {@link DECIMATION_TOLERANCE_CELLS} of a cell of the surface it came from), and the encoded mesh is
 * held to {@link LIMITS}`.lightenAssetBytes`; one over it is refused, writing nothing.
 *
 * ## The mesh's stress (`TODO/FIND-core-175`)
 *
 * The optimiser's cells are too coarse for a peak: on ten parts finer ones gave 1.5 to 3.1 times as much. So the search
 * for pockets checks the stored mesh first, on the cells it would hold pockets to, and those are the peak, the margin and
 * the movement given, whether or not the search is waited for. The coarse figure stands only when that check could not
 * be made, and then says that it reads low ({@link coarseCaution}). When the highest stress clear of the held and
 * loaded faces is lower, from that same check, it is said beside the peak (`TODO/core-186`); the margin stays on the peak.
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
 * diffs exactly that), in one `document.batch` with the call's origin. Pockets: their two or three records, the original's colour, and the
 * body they leave is compared with the one that was checked, which rolls it all back if they differ. A mesh:
 * `importUserPart` (the part definition and the records that place it), the original's colour copied on, and the
 * original hidden (`setViewHidden`). Never the local undo stack. On the Assistant's fork it lands in the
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
 * ({@link LIMITS}`.lightenSolveMs`) over all of it. The cap ends the mesh with a refusal; passed while the pockets
 * are worked out, the mesh is there and lands. Stop lands nothing. A second signal (`meshNow`, `TODO/FIND-ui-216`) ends
 * the search for pockets alone, and the mesh lands. A body edited meanwhile discards the result, writing nothing.
 *
 * Units: N, mm, MPa, g; world millimetres, Z up.
 *
 * @module ai/tools/lighten
 */

import { lookupEntry } from '../../core/kernel/registry.js'
import { packGeometry } from '../../core/kernel/transport.js'
import { composeIntent } from '../../core/intent.js'
import { recordsForDrop } from '../../core/library.js'
import { knownMaterials, materialOf, printedAllowables } from '../../core/analysis/materials.js'
import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { SIDES, SIDE_WORDS, pointText, regionNodes, whereIn } from '../../core/analysis/mesh/regions.js'
import { LOAD_LINES_PARAM, faceMiddleMm } from '../../core/analysis/loadLine.js'
import { MAX_OVER_MESH } from '../../core/analysis/topopt/pocketsGate.js'
import { pocketRecords } from '../../core/analysis/topopt/pockets.js'
import { projectImportIdentity } from '../../core/userPartTools.js'
import { buildMeshAsset, encodedByteLength, validateMeshAsset } from '../../io/meshAsset.js'
import { meshPartDefinition } from '../../io/meshPart.js'
import { LIMITS, assertWriteOrigin } from './limits.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema, withRationale } from './schema.js'
import { LOAD_TEST_LINE } from './strength.js'
import { belowOne, clearLine, marginLine } from '../analysisCard.js'
import { LOAD_UNITS, MASS_UNITS, REGION, byHandReason, forcesOf, offBody, rounded } from './stress.js'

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
/** Kept back from the time cap for the write and the answer, ms. */
const LANDING_MS = 2000
/** How much of the progress the mesh takes; the pockets take the rest. */
const MESH_SHARE = 0.4
/** The pocketed body and the one that was checked are the same evaluation: a share of the volume, for rounding. */
const SAME_VOLUME = 1e-6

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
      'with no overhang past the printer’s limit in what it shapes and no member thinner than a printable wall. The faces that must stay can still need support, and so can a target larger than prints that way up: for a mesh support.line says when, so pass it on; for pockets it is not checked. It takes from a few seconds to five minutes. ' +
      'Where pockets cut straight through hold as well as the best shape, it lands them in the body’s place: a sketch and a Subtract the user can edit, or two of each for a bracket. ' +
      'Otherwise it lands a mesh beside the hidden original, which is not editable. lands.line in the result says which and why: tell the user that first. Undo AI turn restores everything. ' +
      'Give fixed (where it is held), loads (forces in N, kg or lb), keep (faces that must stay: screw faces, a shelf face), and target: a share of its volume or a mass. ' +
      'If the user has not said where it is held, loaded, what must stay, or how it prints, ask them; do not guess. ' +
      'Returns the mass before and after in grams, the new part’s peak von Mises stress in MPa with its stated accuracy, assumptions and notChecked. ' +
      'No safety factor; it never says a part is safe.',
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
 * @property {AbortSignal} [meshNow] Do not wait for pockets: end that search and answer with the mesh. Ends nothing else.
 * @property {() => void} [onMeshReady] Called once, when the mesh and its own stress are worked out and pockets are looked for.
 * @property {(fraction: number, stage?: string) => void} [onProgress] 0 to 1, never backwards, and what is being done, in words.
 * @property {(id: string) => unknown} [liveGeometryOf] The body's geometry in the live document, when `document` is a fork of it.
 * @property {boolean} [byHand] A person is running it from the Analyse panel: the sentences name **Undo**, not
 *   Undo AI turn, and a refusal never advises an input the panel has no control for (`cellCount`).
 */

/**
 * @typedef {object} LightenLanding What {@link writeLightened} puts in the document.
 * @property {string} bodyId The original: a mesh hides it, pockets are cut from it.
 * @property {string} name The new part's name.
 * @property {boolean} [exactName] A mesh: name the new body exactly `name`, not numbered as a dropped part is.
 * @property {{ cut: import('../../core/analysis/topopt/pockets.js').PocketCut, volumeMm3: number }} [features] Pockets, and the
 *   volume of the body that was checked. With them there is no mesh: no `record`, `triangleCount` or `placeAt`.
 * @property {import('../../io/meshAsset.js').MeshAssetRecord} [record]
 * @property {number} [triangleCount]
 * @property {Vec3} [placeAt] World mm.
 * @property {import('../../core/analysis/loadLine.js').FaceMiddles} [faceMiddlesMm] The middle of the original's face on
 *   each flat side that was loaded or kept, for Stress analysis (`TODO/core-202`).
 * @property {{ color?: number, colorAlpha?: number }} [colour] The original's own colour.
 */

/**
 * @typedef {object} LightenOutcome A finished optimisation; nothing has been written.
 * @property {Record<string, any>} result The tool's answer, less the `body` that exists only once it lands.
 * @property {{ value: number, min: number, max: number } | null} margin The material's strength across the
 *   layers (its weakest way) over the new peak von Mises stress: a ratio, no safety factor.
 * @property {LightenLanding} landing
 * @property {{ positions: Float32Array, indices: Uint32Array }} mesh The new part's surface, world mm, to draw: the pocketed part's when that is what lands.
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
      error: `lighten_part optimises at most ${LIMITS.lightenCells.toLocaleString('en-US')} cells; ${input.cellCount} were asked for. Ask for fewer, or leave cellCount out for the default.`,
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

/** Why the mesh lands and not pockets, by the refusal's code. Each ends a sentence that began "A mesh, not editable:". */
const WHY_MESH = Object.freeze(
  /** @type {Record<Exclude<import('../../core/analysis/topopt/pocketsGate.js').AsPocketsCode, 'stress' | 'time'> | 'chosen', string>} */ ({
    shape: 'this shape is not a straight extrusion between its loaded and held faces',
    kept: 'a face that must stay is in the way of pockets cut straight through',
    along: 'a load pushes the only way straight pockets could go',
    span: 'a load or a support reaches only part of the way across, so the part would twist',
    layout: 'no layout of straight pockets works at this mass',
    empty: 'the best layout leaves nothing to cut straight through',
    cavity: 'the pockets would leave a closed hollow inside the part',
    open: 'the pockets would not leave one closed solid',
    volume: 'no set of straight pockets comes out at this mass',
    pieces: 'straight pockets would cut the part into pieces',
    keptFace: 'straight pockets would cut into a face that must stay',
    held: 'straight pockets would take away a face it is held or loaded on',
    solve: 'the stress in the pocketed part could not be worked out',
    clear: 'the part is too small to compare its stress away from where it is held and loaded',
    mesh: 'the mesh could not be checked beside the pockets, so there was nothing to hold them to',
    cancelled: 'the check of the pockets was stopped before it finished',
    chosen: 'you chose not to wait for pockets',
  })
)

/**
 * Why a mesh was landed and not pockets, as the line that comes first (`TODO/FIND-ai-086`).
 *
 * @param {{ code?: string, overPercent?: number, superseded?: boolean }} refusal `core/analysis/topopt/asPockets.js`'s; no code when the worker gave no answer.
 * @returns {string}
 */
export function meshBecause({ code, overPercent = 0, superseded }) {
  const limit = MAX_OVER_MESH * 100
  // A little over must not round onto the limit it is over.
  const over = overPercent < limit + 1 ? overPercent.toFixed(1) : overPercent.toFixed(0)
  const why =
    code === 'stress'
      ? `straight pockets would be stressed ${over} % more than the mesh, over the ${limit} % allowed`
      : code === 'time'
        ? `the ${LIMITS.lightenSolveMs / 60_000} minutes allowed ran out before straight pockets were checked`
        : (WHY_MESH[/** @type {keyof typeof WHY_MESH} */ (superseded === true ? 'cancelled' : code)] ?? 'the check of the pockets failed, so they were not used')
  return `A mesh, not editable: ${why}.`
}

/** The way or ways the pockets are cut, for a sentence. @param {{ axis: string, then?: string }} cuts */
const cutAlong = ({ axis, then }) => (then === undefined ? axis : `${axis} and ${then}`)

/** What each phase of the search for pockets is, for the progress. @param {{ phase: string, axis: string, then?: string }} detail */
const pocketStage = ({ phase, ...cuts }) =>
  phase === 'mesh'
    ? 'Checking the mesh’s stress on finer cells'
    : phase === 'layout'
    ? `Laying out pockets along ${cutAlong(cuts)}`
    : phase === 'fit'
      ? `Fitting the pockets along ${cutAlong(cuts)}`
      : phase === 'check'
        ? `Checking the stress with pockets along ${cutAlong(cuts)}`
        : 'Checking the mesh beside the pockets'

/** What is said with a peak from the optimiser's cells. @param {number} cellSizeMm */
const coarseCaution = (cellSizeMm) =>
  `The peak stress was worked out on coarse cells (${text(cellSizeMm)} mm) only, so it reads low and the margin too high: on ten parts checked both ways, finer cells gave 1.5 to 3 times as much.`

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
  let stage = 'Cutting the part into cells'
  /** @param {number} fraction Of the whole. */
  const progressTo = (fraction) => {
    reached = Math.max(reached, Math.min(1, fraction))
    ctx.onProgress?.(reached, stage)
  }
  /** @param {number} fraction Of the mesh's share. */
  const progress = (fraction) => progressTo(MESH_SHARE * fraction)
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
      region,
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
  const endsAt = performance.now() + LIMITS.lightenSolveMs - LANDING_MS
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
  stage = 'Finding the lightest shape'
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
      stage = 'Checking its stress'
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

  // Where a later load on those sides acts: the stored mesh is in world millimetres, so these are its coordinates too.
  /** @type {import('../../core/analysis/loadLine.js').FaceMiddles} */
  const faceMiddlesMm = {}
  for (const { side } of [...plan.loads, ...plan.keep]) {
    const middle = side === undefined ? null : faceMiddleMm(original.soup, side)
    if (middle !== null) faceMiddlesMm[/** @type {keyof typeof SIDES} */ (side)] = /** @type {Vec3} */ (middle.map((value) => Math.round(value * 1e6) / 1e6 + 0))
  }

  /** The mesh's own stress on finer cells, which the search for pockets works out first. @type {MeshFigures | null} */
  let fine = null

  // Now the same as pockets a person can edit. The mesh is there already, so whatever goes wrong here, it lands.
  const pockets = await asPockets(
    client,
    {
      original: packGeometry(body.geometry, { planes: true }),
      mesh: { positions, indices },
      targetVolumeMm3: volumeSix / 6,
      volumeFraction: plan.fraction,
      fixed: plan.fixed.map((region) => ({ ...placeOf(region, grid.cellSizeMm), ...(Array.isArray(region.fix) && region.fix.length > 0 ? { fix: region.fix } : {}) })),
      loads: plan.loads.map((region, index) => ({ ...placeOf(region, grid.cellSizeMm), forceN: plan.forces[index].forceN })),
      keep: plan.keep.map((region) => placeOf(region, grid.cellSizeMm)),
      // The kept sides that are one flat face of the original; a point or a curved side is kept by its cells alone.
      keptFaces: named.slice(0, plan.keep.length).flatMap(({ region, face }) => {
        const outer = region.side === undefined ? undefined : face.planes.find((plane) => plane.moved)
        return outer === undefined ? [] : [{ axis: outer.axis, sign: outer.sign, atMm: outer.atMm }]
      }),
      material: { id: plan.material.id },
      buildDirection: plan.buildDirection,
      maxOverhangDeg,
    },
    {
      signal: ctx.signal,
      meshNow: ctx.meshNow,
      onMesh: (figures) => {
        fine = figures
        ctx.onMeshReady?.()
      },
      endsAt,
      onProgress: (fraction, detail) => {
        stage = pocketStage(detail)
        progressTo(MESH_SHARE + (0.98 - MESH_SHARE) * fraction)
      },
    },
  )
  if (ctx.signal?.aborted) return cancelled()
  if (stale()) return staleResult()
  /**
   * A margin below 1 is said with the answer (`TODO/core-184`). What to do about it turns on whether the part as
   * it is breaks too, so then, and only then, its own solid cells are solved.
   *
   * @param {LightenOutcome} outcome
   * @returns {Promise<LightenOutcome | { error: string, cancelled?: true, stale?: true }>}
   */
  const judged = async (outcome) => {
    if (!belowOne(outcome.margin?.value)) return outcome
    stage = 'Checking the part as it is'
    progressTo(0.98)
    const whole = await client.solveStaticOffThread(
      { grid, material: { id: plan.material.id }, supports, loads: loadInputs, buildDirection: plan.buildDirection },
      { signal: ctx.signal },
    )
    if (ctx.signal?.aborted) return cancelled()
    if (stale()) return staleResult()
    // One that could not be solved is not judged.
    const asItIs = whole.ok ? marginOf(plan, whole.result.peak.vonMises.valueMpa) : null
    const warning = /** @type {string} */ (marginLine(plan.material.name, outcome.margin?.value, asItIs?.value))
    return { ...outcome, result: { ...outcome.result, warning, summary: `${outcome.result.summary}\n${warning}` } }
  }
  if (pockets.ok) return judged(pocketOutcome(plan, input, body, pockets, { stale: () => (stale() ? staleResult() : null), byHand: ctx.byHand === true }))
  const because = meshBecause(pockets)
  const stress = meshStressOf(fine, () => {
    const { vonMises, displacement } = check.result.peak
    const where = whereIn(gridModule, /** @type {VoxelGrid} */ (printed), printedSupports)
    return { peakMPa: vonMises.valueMpa, atMm: vonMises.atMm, where: where(vonMises.atMm), largestMovementMm: displacement.valueMm, cellSizeMm: cut.cellSizeMm, cells: /** @type {VoxelGrid} */ (printed).elementCount }
  })

  // The figures as they are rounded, so the sentence says the numbers the answer and the card do.
  const margin = marginOf(plan, stress.figures.peakMPa)
  const clearNote = clearLine(stress.figures.peakMPa, stress.figures.clearMPa, margin !== null)
  if (clearNote !== null) stress.figures.clearNote = clearNote

  const savedG = plan.massBeforeG - massAfterG
  const savedPercent = (savedG / plan.massBeforeG) * 100
  const overhang = solution.overhang
  const decimation = solution.decimation
  /** @type {Record<string, any>} */
  const out = {
    lands: { as: 'mesh', code: pockets.code ?? 'failed', line: because },
    original: { id, name: body.name, hidden: true },
    ...askedFor(plan, input),
    mass: { unit: 'g', beforeG: plan.massBeforeG, afterG: massAfterG, savedG, savedPercent },
    stress: stress.figures,
    // Under the faces that must stay, and what is kept over the share that prints (`TODO/FIND-core-197`, `core-198`).
    ...(solution.support === null ? {} : { support: { line: solution.support.line, areaMm2: solution.support.areaMm2 } }),
    optimisation: {
      method: solution.method,
      iterations: solution.iterations,
      maxIterations: solution.maxIterations,
      converged: solution.converged,
      solidFraction: solution.solidFraction,
      stiffnessKeptPercent: (solution.solidCompliance / solution.printedCompliance) * 100,
      overhang: overhang === null ? null : { buildDirection: overhang.buildDirection, maxOverhangDeg: overhang.maxOverhangDeg, unsupportedCells: overhang.violations, unsupportedFaceCells: solution.support?.cells ?? 0 },
      minMemberMm: solution.minMemberMm,
      ...(solution.notes.length > 0 ? { notes: solution.notes } : {}),
    },
    mesh: { cellSizeMm: cut.cellSizeMm, cells: grid.elementCount, keptCells, volumeErrorPercent: cut.volumeError * 100 },
    keptFaces: { worstMm: Math.max(0, ...faces.map((face) => face.offsetMm ?? 0)), faces },
    decimation: { method: decimation.method, toleranceMm: decimation.toleranceMm, trianglesBefore: decimation.trianglesBefore, trianglesAfter: decimation.trianglesAfter },
    accuracy: { statement: `${stress.from} ${READ_AS}` },
    summary:
      `${because} ${body.name} lightened from ${text(plan.massBeforeG)} g to ${text(massAfterG)} g (${text(savedPercent)} % lighter) in ${plan.material.name}; ` +
      `peak von Mises ${text(stress.figures.peakMPa)} MPa, ${stress.figures.where}.${clearNote === null ? '' : ` ${clearNote}`}${stress.figures.caution === undefined ? '' : ` ${stress.figures.caution}`}${solution.support === null ? '' : ` ${solution.support.line}`} The original is hidden, not deleted.`,
    method: `${solution.method}. Mass after: the stored mesh’s enclosed volume times the material’s density.`,
    assumptions: [
      ...solution.assumptions,
      ...heldAndMadeOf(plan),
      'Each load is spread over the surface it names by area; the material under a load and under each kept face (one layer of cells) is kept.',
      keptFacesSentence(faces),
      printedOn(plan.buildDirection),
      `The result is stored as a mesh asset (an imported mesh, docs/decisions/mesh-import.md), not editable features: it has no sketch, dimensions or history; ${ctx.byHand === true ? 'Undo' : 'Undo AI turn'} removes it whole.`,
      `The surface was decimated before storing by ${decimation.method}, each collapse within ${DECIMATION_TOLERANCE_CELLS} of a cell (${text(decimation.toleranceMm)} mm) of the planes of the faces it replaced: ${decimation.trianglesBefore.toLocaleString('en-US')} triangles to ${decimation.trianglesAfter.toLocaleString('en-US')}.`,
      'The new body stands where the original did, in world axes: a turned original is lightened as it stands, and the new body carries no turn of its own.',
    ],
    notChecked: [...cut.notChecked, ...solution.notChecked, ...check.notChecked, 'Whether the new part fits what it mounts to beyond the kept faces.'],
    safetyFactorApplied: false,
  }
  if (input.holdsPerson === true || input.overhead === true) out.loadTest = LOAD_TEST_LINE
  // Counts stay exact: five significant figures would misstate a byte count against its cap.
  const shaped = rounded(out)
  return judged({
    result: {
      ...shaped,
      decimation: { ...shaped.decimation, trianglesBefore: decimation.trianglesBefore, trianglesAfter: decimation.trianglesAfter },
      asset: { kind: 'mesh asset', triangles: indices.length / 3, bytes, capBytes: plan.maxAssetBytes },
    },
    margin,
    landing: {
      bodyId: id,
      name: `${body.name} lightened`,
      record,
      triangleCount: indices.length / 3,
      placeAt,
      faceMiddlesMm,
      ...colourOf(body),
    },
    mesh: { positions, indices },
    stale: () => (stale() ? staleResult() : null),
  })
}

/** How a peak is to be read, on any cells. */
const READ_AS =
  'Stress is taken at cell centres on a stair-stepped surface: a bending peak on a smooth face reads low by about one cell over the depth, and at a sharp inside corner or where it is held it grows as the cells shrink, so read it as a place and a size, not a precise figure.'

/** @typedef {import('../../core/analysis/topopt/asPockets.js').MeshFigures} MeshFigures */

/**
 * A landed mesh's stress: the finer cells' when there is one, else the optimiser's own cells' and that it reads low.
 *
 * @param {MeshFigures | null} fine
 * @param {() => { peakMPa: number, atMm: ArrayLike<number> | null, where: string, largestMovementMm: number, cellSizeMm: number, cells: number }} coarse
 * @returns {{ figures: Record<string, any>, from: string }} For the answer, and what they are the figures of.
 */
function meshStressOf(fine, coarse) {
  const named = { quantity: 'von Mises stress', unit: 'MPa' }
  if (fine === null) {
    const figures = coarse()
    const caution = coarseCaution(figures.cellSizeMm)
    return { figures: rounded({ ...named, ...figures, caution }), from: `${caution} Those are the solid cells the surface was drawn from, not the stored mesh.` }
  }
  const { stress, lattice } = fine
  const off = Math.abs(stress.volumeError * 100)
  const cells = `${lattice.cells.toLocaleString('en-US')} cells of ${text(lattice.cellSizeMm)} mm`
  return {
    // Rounded once, here: a sentence and the panel's card then round the same number.
    figures: rounded({ ...named, peakMPa: stress.peakMpa, ...(stress.clearMpa === undefined ? {} : { clearMPa: stress.clearMpa }), atMm: stress.peakAtMm, where: stress.where, largestMovementMm: stress.movesMm, ...lattice }),
    from:
      `The peak stress, the margin and the movement are those of the stored mesh itself, cut afresh into ${cells} and solved, as pockets are.` +
      // Under half a percent it is lost in the rest.
      (off < 0.5 ? '' : stress.volumeError > 0 ? ` Those cells hold ${text(off)} % more than the mesh, so its stress reads a little low.` : ` Those cells hold ${text(off)} % less than the mesh, so its stress and its movement are lowered to make up for it.`),
  }
}

/**
 * A region as the worker takes it: plain, and with the radius the mesh's cells gave it, so a patch is the same size
 * on every lattice it is put on.
 *
 * @param {any} region
 * @param {number} cellSizeMm The mesh's.
 * @returns {import('../../core/analysis/mesh/regions.js').Region}
 */
function placeOf(region, cellSizeMm) {
  if (region.side !== undefined) return { side: region.side }
  return { atMm: /** @type {Vec3} */ ([...region.atMm]), ...(region.normal === undefined ? {} : { normal: /** @type {Vec3} */ ([...region.normal]) }), radiusMm: region.radiusMm ?? 2 * cellSizeMm }
}

/**
 * The search for pockets, in what is left of the time, or until the mesh is asked for as it is. Never throws.
 *
 * @param {typeof import('../../core/analysis/analysisClient.js')} client
 * @param {import('../../core/analysis/topopt/asPockets.js').AsPocketsProblem} problem
 * @param {{ signal?: AbortSignal, meshNow?: AbortSignal, onMesh: (figures: MeshFigures | null) => void, endsAt: number, onProgress: (fraction: number, detail: any) => void }} options
 *   `endsAt` on `performance.now()`'s clock. `onMesh` with the mesh's own figures, `null` when it could not be checked.
 * @returns {Promise<import('../../core/analysis/analysisClient.js').OffThreadPocketsResult | { ok: false, code: 'chosen', reason: string }>}
 */
async function asPockets(client, problem, { signal, meshNow, onMesh, endsAt, onProgress }) {
  const budgetMs = endsAt - performance.now()
  const late = /** @type {const} */ ({ ok: false, code: 'time', reason: 'The time ran out before a pocketed part was checked.' })
  if (budgetMs <= 0) return late
  // The worker stops itself between slices; this ends one that has no slice left to stop at.
  const controller = new AbortController()
  const stop = () => controller.abort()
  signal?.addEventListener('abort', stop)
  meshNow?.addEventListener('abort', stop)
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    stop()
  }, budgetMs + LANDING_MS / 2)
  // Asked for the mesh as it is, that is the answer, whatever the search or the clock did meanwhile.
  const chosen = /** @type {const} */ ({ ok: false, code: 'chosen', reason: 'The mesh was asked for without waiting for pockets.' })
  try {
    if (meshNow?.aborted) return chosen
    const answer = await client.pocketsOffThread(problem, {
      signal: controller.signal,
      budgetMs,
      onProgress: (fraction, detail) => {
        onProgress(fraction, detail)
        if (detail.mesh !== undefined) onMesh(detail.mesh)
      },
    })
    if (meshNow?.aborted) return chosen
    return timedOut && !answer.ok ? late : answer
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
    meshNow?.removeEventListener('abort', stop)
  }
}

/** The body's own colour, for the new part. @param {import('../../core/document.js').Body} body @returns {Pick<LightenLanding, 'colour'>} */
function colourOf(body) {
  const colour = body.colorOverrides?.find((override) => override.subPart === undefined)
  return colour === undefined ? {} : { colour: { color: colour.color, ...(colour.colorAlpha === undefined ? {} : { colorAlpha: colour.colorAlpha }) } }
}

/** What was asked for, given back. @param {Plan} plan @param {any} input */
const askedFor = (plan, input) => ({
  material: { id: plan.material.id, name: plan.material.name },
  target: input.target.mass !== undefined ? { mass: input.target.mass, volumeFraction: plan.fraction } : { volumeFraction: plan.fraction },
  ...(plan.forces.length === 1 ? { load: { newtons: plan.forces[0].newtons, stated: plan.forces[0].stated } } : {}),
  loads: plan.forces.map((force) => ({ newtons: force.newtons, forceN: force.forceN, stated: force.stated })),
})

/** Assumptions true of both kinds. @param {Plan} plan */
const heldAndMadeOf = (plan) => [
  `Material ${plan.material.name}${plan.material.named ? '' : ' (none was named, so PLA is assumed; ask which plastic it is)'}, from the material table; mass is volume times its density.`,
  'Each support holds the surface it names rigidly in the axes given: stiffer than a real screw, clip or hand.',
]

/**
 * The answer when pockets passed their check: every figure is the pocketed part's own.
 *
 * @param {Plan} plan
 * @param {any} input
 * @param {import('../../core/document.js').Body} body
 * @param {import('../../core/analysis/topopt/asPockets.js').AsPockets} pockets
 * @param {{ stale: LightenOutcome['stale'], byHand: boolean }} options
 * @returns {LightenOutcome}
 */
function pocketOutcome(plan, input, body, pockets, { stale, byHand }) {
  const { stress, meshStress, lattice } = pockets
  const massAfterG = pockets.volumeMm3 * plan.material.densityGPerMm3
  const savedG = plan.massBeforeG - massAfterG
  const savedPercent = (savedG / plan.massBeforeG) * 100
  const two = pockets.then !== undefined
  const line = `Editable: ${pockets.pockets} pocket${pockets.pockets === 1 ? '' : 's'} in ${two ? 'two sketches' : 'one sketch'}`
  const movesMore = (stress.movesMm / meshStress.movesMm - 1) * 100
  const moves = movesMore >= 1 ? `It moves ${text(stress.movesMm)} mm under the load, ${text(movesMore)} % more than the mesh would (${text(meshStress.movesMm)} mm).` : ''
  /** @type {Record<string, any>} */
  const out = {
    lands: {
      as: 'features',
      line,
      pockets: pockets.pockets,
      cutAlong: cutAlong(pockets),
      against: {
        pocketsMPa: stress.clearMpa,
        meshMPa: meshStress.clearMpa,
        overPercent: (stress.clearMpa / meshStress.clearMpa - 1) * 100,
        limitPercent: MAX_OVER_MESH * 100,
        meshMovementMm: meshStress.movesMm,
      },
      ...(moves === '' ? {} : { moves }),
    },
    original: { id: body.id, name: body.name, hidden: false },
    ...askedFor(plan, input),
    mass: { unit: 'g', beforeG: plan.massBeforeG, afterG: massAfterG, savedG, savedPercent },
    stress: { quantity: 'von Mises stress', peakMPa: stress.peakMpa, unit: 'MPa', atMm: stress.peakAtMm, where: stress.where, largestMovementMm: stress.movesMm },
    mesh: { cellSizeMm: lattice.cellSizeMm, cells: lattice.cells },
    accuracy: {
      statement:
        `The mass, the peak stress, the margin and the movement are those of the pocketed part itself: evaluated from its own ${two ? 'sketches and Subtracts' : 'sketch and Subtract'}, cut afresh into ${lattice.cells.toLocaleString('en-US')} cells of ${text(lattice.cellSizeMm)} mm and solved. ` +
        `Its peak 5 mm clear of the held and loaded faces is ${text(stress.clearMpa)} MPa; the mesh of the same mass, on the same cells, has ${text(meshStress.clearMpa)} MPa. ` +
        (stress.volumeError > 0 ? `Those cells hold ${text(stress.volumeError * 100)} % more than the part, so its stresses and its movement are raised to make up for it. ` : '') +
        READ_AS,
    },
    summary:
      `${line}. ${body.name} lightened from ${text(plan.massBeforeG)} g to ${text(massAfterG)} g (${text(savedPercent)} % lighter) in ${plan.material.name}; ` +
      `peak von Mises ${text(stress.peakMpa)} MPa, ${stress.where}.${moves === '' ? '' : ` ${moves}`} It is cut from the original, which stays in the timeline.`,
    method: `Topology optimisation held to cuts along ${two ? 'two axes, their outlines drawn as pockets in a sketch each' : 'one axis, its outline drawn as pockets in one sketch'} and subtracted from the original. Mass after: the pocketed part’s own volume times the material’s density.`,
    assumptions: [
      ...pockets.assumptions,
      ...heldAndMadeOf(plan),
      'Each load is spread over the surface it names by area; the material under a load and under each kept face is kept.',
      printedOn(plan.buildDirection),
      `The pockets go straight through along ${cutAlong(pockets)}. Editing ${two ? 'either' : 'their'} sketch changes the part and not these figures: check it again after an edit. ${byHand ? 'Undo' : 'Undo AI turn'} takes ${two ? 'both sketches and both Subtracts' : 'the sketch and the Subtract'} back together.`,
    ],
    notChecked: [...pockets.notChecked, 'Whether a held, loaded or kept face hangs over nothing on this bed, and needs support.', 'Whether a pocket’s roof needs support where it is wider than your printer bridges.', 'Whether the new part fits what it mounts to beyond the kept faces.'],
    safetyFactorApplied: false,
  }
  if (input.holdsPerson === true || input.overhead === true) out.loadTest = LOAD_TEST_LINE
  return {
    result: rounded(out),
    margin: marginOf(plan, stress.peakMpa),
    landing: { bodyId: body.id, name: `${body.name} lightened`, features: { cut: pockets.cut, volumeMm3: pockets.volumeMm3 }, ...colourOf(body) },
    mesh: pockets.preview,
    stale,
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
 * The write alone, in one `document.batch`, so a throw anywhere leaves the document as it was: the pockets cut from
 * the original ({@link writePockets}), or the mesh's part, its placement, the original's colour on it and the
 * original hidden.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {LightenLanding} landing
 * @param {import('../../core/document.js').TransactionOptions} transaction
 * @param {() => void} [beforeHide] Runs once the records are in, before a hide; a throw rolls back.
 * @returns {{ id: string, name: string, op: string }} The new body.
 */
export function writeLightened(document, landing, transaction, beforeHide) {
  if (landing.features !== undefined) return writePockets(document, landing, landing.features, transaction, beforeHide)
  const placeAt = /** @type {Vec3} */ (landing.placeAt)
  const identity = projectImportIdentity(landing.name, {
    projectParts: document.userParts(),
    opTaken: (op) => lookupEntry(op) !== undefined || document.userParts().some((part) => part.op === op),
  })
  const definition = meshPartDefinition({ record: /** @type {import('../../io/meshAsset.js').MeshAssetRecord} */ (landing.record), name: identity.name, triangleCount: /** @type {number} */ (landing.triangleCount), op: identity.op })
  // Millimetres by construction: nothing for the person to confirm.
  const model = /** @type {any} */ (definition.records[1])
  const middles = landing.faceMiddlesMm ?? {}
  model.params = { ...model.params, unitsConfirmed: true, ...(Object.keys(middles).length === 0 ? {} : { [LOAD_LINES_PARAM]: middles }) }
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
 * The pockets' sketch, its turn and the Subtract, in the original's place. The body they leave is compared with the
 * one whose stress was checked: a difference means the figures are not this part's, so nothing lands.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {LightenLanding} landing
 * @param {NonNullable<LightenLanding['features']>} features
 * @param {import('../../core/document.js').TransactionOptions} transaction
 * @param {() => void} [afterRecords] Runs once every record is in; a throw rolls back.
 * @returns {{ id: string, name: string, op: string }}
 */
function writePockets(document, landing, { cut, volumeMm3 }, transaction, afterRecords) {
  return document.batch(
    () => {
      const original = document.bodies().find((body) => body.id === landing.bodyId)
      if (original === undefined) throw new Error('the original is no longer in the project.')
      const records = pocketRecords(document, { id: original.id, terminal: original.recordId, name: original.name, ref: original.recordId }, cut)
      const subtract = records[records.length - 1]
      subtract.name = landing.name
      document.appendAll(records, transaction)
      const made = document.bodies().find((body) => body.recordId === subtract.id)
      const properties = made === undefined ? undefined : massPropertiesOf(made.geometry)
      if (made === undefined || properties === undefined || !properties.ok || Math.abs(properties.volumeMm3 / volumeMm3 - 1) > SAME_VOLUME) {
        throw new Error('the pocketed part is not the one that was checked.')
      }
      // A Subtract is a new body, with no colour of its own.
      if (landing.colour !== undefined) document.setColorOverride(made.id, landing.colour, transaction)
      afterRecords?.()
      return { id: made.id, name: made.name, op: made.op }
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

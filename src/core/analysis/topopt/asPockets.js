// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A lightening as features a person can edit, or the reason it is not (`TODO/FIND-ai-086`,
 * `docs/decisions/3d-print-analysis.md`, "How the tool should check and report"). It takes the lightened mesh
 * that is already made, and looks for pockets cut straight through the original that hold as well at the same mass:
 *
 * 0. **mesh**: the mesh's own figures, on the cells of step 3 that weigh it truest, said through `onProgress` before
 *    anything is laid out. If the mesh is what lands they are its stress (`TODO/FIND-core-175`), however the search ends.
 * 1. **layout**: for each axis `./cuts.js` accepts, the optimiser held to cuts along it. When none of them passes and the
 *    body is no straight extrusion, held to cuts along two axes at once (`./columns.js`).
 * 2. **fit**: the layout as pockets in one sketch, and the body they leave (`./pockets.js`).
 * 3. **check**: *that body*, cut afresh into about {@link CHECK_CELLS} cells and solved. Never the layout's cells, and
 *    never the mesh's figures.
 * 4. **meshCheck**: the mesh as it is stored, cut on the same cells, held and loaded the same. Of the cell sizes that
 *    fit the original's box, both take the one that weighs them truest. Step 0's answer is used when it is on those.
 *
 * ## The gate
 *
 * The pockets are given only when their peak von Mises stress, `CLEAR_MM` clear of the held and loaded faces, is
 * at most `MAX_OVER_MESH` over the mesh's (`./pocketsGate.js`). The peak at a clamp grows without bound as the
 * cells shrink, so it is reported and never judged. A layout can look right and hinge at a joint, so nothing is given
 * unchecked: whatever cannot be compared is refused, and every refusal has a code and a sentence.
 *
 * A load keeps the line it has on the original (`TODO/FIND-core-185`). The mesh's surface bevels some edges of a face and not
 * others, so the middle of what is left is up to a quarter of an optimiser's cell off, and a pull along a slender part
 * bent it by that much: 2.9 times the movement on one part.
 *
 * The search runs with the loads at unit size (`./unitLoads.js`, `TODO/FIND-core-167`), so the pockets and the verdict
 * are the same at any load; every stress and movement given is at the loads asked for.
 *
 * ## Time
 *
 * One axis costs an optimisation, the slowest step here. `budgetMs` stops the work wherever it is. An axis that has
 * passed by then is still given; with none, the refusal is `time`. The axis the part prints along goes first, because
 * its pockets are upright walls with no overhang, and then the one with the fewest columns. A second is started only when
 * the time the first took is still there. Two axes at once come last, because one sketch is easier to edit than two and
 * that layout solves the whole body; they are not tried where the body is an extrusion along every axis they could use
 * (a block, a slab), so such a part waits no longer for its answer. A layout is given up as soon as the pace of its own steps shows that even the
 * fewest it can settle in would run past the end (`TODO/perf-013`): it could only be thrown away.
 *
 * Framework-free, runs in the analysis worker (`../analysisJob.js`). World millimetres, N, MPa.
 *
 * @module core/analysis/topopt/asPockets
 */

import modeling from '@jscad/modeling'

import { triangleSoup } from '../../kernel/meshQuery.js'
import { packGeometry, transferablesOf, unpackGeometry } from '../../kernel/transport.js'
import { loadCentreMm } from '../fem/assemble.js'
import { solveStatic } from '../fem/solveStatic.js'
import { closedShellsOf } from '../massProperties.js'
import * as gridModule from '../mesh/grid.js'
import { SIDES, regionNodes, whereIn } from '../mesh/regions.js'
import { latticesOver, scanOccupancy } from '../mesh/voxelize.js'
import { DESIGN_CELL_MM, axesToCut, twoCutCellMm, wallMmOf } from './columns.js'
import { CUT_SETTINGS, fewestCutSteps, slabOfCut } from './cuts.js'
import { fitPockets } from './pockets.js'
import { CLEAR_MM, stressCorrection, withinGate } from './pocketsGate.js'
import { powOf } from './sameMaths.js'
import { optimiseTopology } from './simp.js'
import { unitLoads } from './unitLoads.js'

const { geometries } = modeling

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../mesh/regions.js').Region} Region */
/** @typedef {import('../mesh/voxelize.js').BoxLattice} BoxLattice */
/** @typedef {import('../../kernel/meshQuery.js').TriangleSoup} TriangleSoup */
/** @typedef {import('./cuts.js').CutAxis} CutAxis */
/** @typedef {import('./pockets.js').PocketCut} PocketCut */
/** @typedef {import('./pocketsGate.js').AsPocketsCode} AsPocketsCode */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ min: Vec3, max: Vec3 }} Box */

/** Solid cells of the stress check: at half as many a part passed that this many failed. */
export const CHECK_CELLS = 60_000

/** The most columns a layout is solved on. Past it the cells grow, and the filter with them. */
const MAX_COLUMNS = 4000
/** The most cells in the box the layout's grid is cut from: only one layer of it is solved. */
const MAX_DESIGN_CELLS = 250_000
/** How far a body's cells may be from its volume, as a share of it. Within it the stress is corrected (`stressCorrection`). */
const MAX_VOLUME_ERROR = 0.05
/** Crumbs the check's cells may drop, as a share of them: a spur thinner than a cell. */
const MAX_CRUMBS = 0.005

/** The progress the mesh's own check takes; the search has the rest. */
const MESH_SHARE = 0.05
/** The search along two axes, in shares of the progress one axis has: its layout takes about that much longer. */
const TWO_AXES_SHARE = 2

/** The share of a layout's steps its pace is timed from: the first few are slow, while the code is still being compiled. */
const PACE_FROM = 0.1
/** The share of them after which that pace is believed. */
const PACE_KNOWN = 0.2

const AXES = /** @type {const} */ (['x', 'y', 'z'])

/**
 * Plain data, so it crosses to the worker.
 *
 * @typedef {object} AsPocketsProblem
 * @property {import('../../kernel/transport.js').PackedGeometry} original The body as drawn, packed with its planes.
 * @property {{ positions: Float32Array, indices: Uint32Array }} mesh The lightened mesh, as it would be stored.
 * @property {number} targetVolumeMm3 The mesh's volume: both are compared at one mass.
 * @property {number} volumeFraction The share of the original the layout keeps.
 * @property {(Region & { fix?: CutAxis[] })[]} fixed
 * @property {(Region & { forceN: Vec3 })[]} loads
 * @property {Region[]} keep
 * @property {import('./pockets.js').FlatFace[]} keptFaces Whole flat kept faces, measured before and after.
 * @property {import('../fem/solveStatic.js').MaterialInput} material
 * @property {Vec3} buildDirection
 * @property {number} maxOverhangDeg
 */

/** @typedef {'mesh' | 'layout' | 'fit' | 'check' | 'meshCheck'} AsPocketsPhase */

/**
 * @typedef {object} MeshFigures The mesh on the check's cells, at the loads asked for.
 * @property {PeakStress & Partial<ClearStress>} stress No `clearMpa` when no part of it is `CLEAR_MM` clear (`TODO/core-186`).
 * @property {{ cellSizeMm: number, cells: number }} lattice
 */

/**
 * @typedef {object} AsPocketsOptions
 * @property {AbortSignal} [signal] Heard inside the layout and the solves, between booleans, and between stages.
 * @property {number} [budgetMs] When to stop, ms from the call.
 * @property {number} [sliceMs]
 * @property {(fraction: number, detail: { phase: AsPocketsPhase, axis?: CutAxis, then?: CutAxis, mesh?: MeshFigures | null }) => void} [onProgress]
 *   0 to 1, never backwards. `then` with cuts along two axes, no `axis` in the phase `mesh`. `mesh` comes once, as that phase
 *   ends: `null` when it could not be checked.
 * @property {number} [designCellMm] For a spec: coarser.
 * @property {number} [iterations] For a spec: fewer.
 * @property {number} [checkCells] For a spec: fewer.
 */

/**
 * @typedef {object} PeakStress One body on the check's cells.
 * @property {number} peakMpa Anywhere, a clamp's own peak included.
 * @property {number[] | null} peakAtMm
 * @property {string} where
 * @property {number} movesMm
 * @property {number} volumeError The cells' volume over the body's, less one. The figures are corrected for it.
 */

/**
 * @typedef {PeakStress & ClearStress} CheckedStress
 * @typedef {object} ClearStress
 * @property {number} clearMpa The peak `CLEAR_MM` clear of the held and loaded faces: what is judged.
 * @property {number[]} clearAtMm
 */

/**
 * @typedef {object} TriedAxis
 * @property {CutAxis} axis
 * @property {CutAxis} [then] The second, when two were cut along at once.
 * @property {number} [clearMpa] When it came as far as the check.
 * @property {AsPocketsCode | 'input'} [code] When it was refused.
 * @property {string} [reason]
 */

/**
 * @typedef {object} AsPockets
 * @property {true} ok
 * @property {CutAxis} axis
 * @property {CutAxis} [then] The second sketch's, when there are two.
 * @property {PocketCut} cut For `pocketRecords`.
 * @property {number} pockets In every sketch.
 * @property {number} points Outline points, the same.
 * @property {number} volumeMm3 The body's own.
 * @property {import('../../kernel/transport.js').PackedGeometry} geometry
 * @property {{ positions: Float32Array, indices: Uint32Array }} preview The body's triangles, world mm.
 * @property {{ cellSizeMm: number, cells: number }} lattice The check's.
 * @property {CheckedStress} stress
 * @property {CheckedStress} meshStress
 * @property {string[]} assumptions The solve's.
 * @property {string[]} notChecked
 * @property {TriedAxis[]} tried
 * @property {Record<string, number>} seconds Time in each phase.
 */

/**
 * @typedef {object} AsPocketsRefusal
 * @property {false} ok
 * @property {AsPocketsCode} code
 * @property {string} reason
 * @property {true} [cancelled]
 * @property {number} [overPercent] With `stress`: how far over the mesh's peak.
 * @property {TriedAxis[]} [tried]
 * @property {Record<string, number>} [seconds]
 */

/**
 * The buffers of an answer, for `postMessage(answer, transfer)`.
 *
 * @param {AsPockets | AsPocketsRefusal} answer
 * @returns {ArrayBuffer[]} Empty for a refusal.
 */
export function asPocketsTransferables(answer) {
  if (!answer.ok) return []
  return [...new Set([...transferablesOf(answer.geometry), /** @type {ArrayBuffer} */ (answer.preview.positions.buffer), /** @type {ArrayBuffer} */ (answer.preview.indices.buffer)])]
}

/** @param {AsPocketsCode} code @param {string} reason @returns {AsPocketsRefusal} */
const refuse = (code, reason) => ({ ok: false, code, reason })
/** @returns {AsPocketsRefusal} */
const cancelled = () => ({ ok: false, code: 'cancelled', cancelled: true, reason: 'The pockets were cancelled before they were finished.' })

/**
 * @param {AsPocketsProblem} problem
 * @param {AsPocketsOptions} [options]
 * @returns {Promise<AsPockets | AsPocketsRefusal>}
 */
export async function lightenAsPockets(problem, options = {}) {
  const { signal, budgetMs } = options
  if (signal?.aborted === true) return cancelled()
  // One signal for the stages: Stop, or the time running out.
  const stop = new AbortController()
  const onAbort = () => stop.abort()
  signal?.addEventListener('abort', onAbort)
  const endsAt = budgetMs === undefined ? Infinity : performance.now() + budgetMs
  const timer = budgetMs === undefined ? undefined : setTimeout(onAbort, budgetMs)
  try {
    const { loads, scaleN } = unitLoads(problem.loads)
    return await search({ ...problem, loads }, options, stop.signal, endsAt, scaleN)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * @param {AsPocketsProblem} problem With its loads at unit size.
 * @param {AsPocketsOptions} options
 * @param {AbortSignal} signal Stop or out of time.
 * @param {number} endsAt On `performance.now()`'s clock.
 * @param {number} scaleN What a stress or a movement is multiplied by to be given.
 * @returns {Promise<AsPockets | AsPocketsRefusal>}
 */
async function search(problem, options, signal, endsAt, scaleN) {
  const { sliceMs = 100, checkCells = CHECK_CELLS } = options
  const stopped = () => options.signal?.aborted === true
  const over = () => signal.aborted || performance.now() >= endsAt
  /** @type {Record<string, number>} */
  const seconds = {}
  /** @template T @param {string} phase @param {() => Promise<T>} work @returns {Promise<T>} */
  const timed = async (phase, work) => {
    const start = performance.now()
    try {
      return await work()
    } finally {
      seconds[phase] = (seconds[phase] ?? 0) + (performance.now() - start) / 1000
    }
  }

  const original = unpackGeometry(problem.original)
  const shells = closedShellsOf(original)
  if (!shells.ok) return refuse('open', `The original is not a closed solid, so nothing can be cut from it: ${shells.reason}`)
  const soups = shells.shells.map((shell) => triangleSoup(shell))
  const box = boxOf(soups)

  const lattices = latticesOver(box, Math.cbrt(problem.targetVolumeMm3 / checkCells))
  /** Where each load acts on the original, on the same cells. @type {Map<BoxLattice, (Vec3 | undefined)[]>} */
  const linesOn = new Map()
  /** @param {BoxLattice} lattice */
  const linesOf = (lattice) => {
    const known = linesOn.get(lattice)
    if (known !== undefined) return known
    const lines = loadLines(lattice, soups, box, problem)
    linesOn.set(lattice, lines)
    return lines
  }
  const meshSoup = [soupOfMesh(problem.mesh.positions, problem.mesh.indices)]
  /**
   * The mesh on each lattice: weighed here, solved when pockets are held to it there. Its cells are cut again for that:
   * kept for the whole search, every lattice's were 40 MB under each layout and each check.
   *
   * @type {Map<BoxLattice, { volumeError: number, checked?: CheckResult }>}
   */
  const meshOn = new Map(lattices.map((lattice) => [lattice, { volumeError: volumeErrorOf(cutOn(lattice, meshSoup), problem.targetVolumeMm3) }]))

  // Its own figures first: they are wanted however the search ends, and by a person who ends it.
  const [ownLattice, own] = [...meshOn].reduce((a, b) => (Math.abs(b[1].volumeError) < Math.abs(a[1].volumeError) ? b : a))
  options.onProgress?.(0, { phase: 'mesh' })
  const ownCheck = await timed('meshCheck', () =>
    checkGrid(cutOn(ownLattice, meshSoup), problem.targetVolumeMm3, 'mesh', problem, linesOf(ownLattice), { signal, sliceMs, onProgress: (fraction) => options.onProgress?.(MESH_SHARE * fraction, { phase: 'mesh' }) }),
  )
  if (stopped()) return cancelled()
  if (over()) return { ...refuse('time', 'The time ran out while the mesh was checked.'), seconds }
  own.checked = ownCheck
  const { peak, cells = 0 } = ownCheck
  options.onProgress?.(MESH_SHARE, { phase: 'mesh', mesh: peak === undefined ? null : { stress: atLoad(ownCheck.ok ? ownCheck.stress : peak, scaleN), lattice: { cellSizeMm: ownLattice.cellSizeMm, cells } } })

  // The axes that can be cut along, the likeliest first.
  const printAxis = AXES[problem.buildDirection.findIndex((value) => value !== 0)]
  /** @type {TriedAxis[]} */
  const tried = []
  /** @type {{ axis: CutAxis, then?: CutAxis, design: NonNullable<ReturnType<typeof designOf>>, columns: number }[]} */
  const open = []
  for (const axis of AXES) {
    const design = designOf(problem, soups, box, outlineCellMm(box, axis, options.designCellMm ?? DESIGN_CELL_MM))
    if (design === null) {
      tried.push({ axis, code: 'solve', reason: 'The body could not be cut into cells.' })
      continue
    }
    const slab = slabOfCut({ ...design.problem, cutAxis: axis }, axis)
    if (slab.ok) open.push({ axis, design, columns: slab.slab.grid.elementCount })
    else tried.push({ axis, code: slab.code, reason: slab.reason })
  }
  const two = twoAxes(problem, soups, box, tried, options.designCellMm)
  if (open.length === 0 && two === null) {
    const { code, reason } = likeliest(tried, problem)
    return { ...refuse(/** @type {AsPocketsCode} */ (code === 'input' ? 'shape' : code), /** @type {string} */ (reason)), tried, seconds }
  }
  open.sort((a, b) => Number(b.axis === printAxis) - Number(a.axis === printAxis) || a.columns - b.columns)
  const share = 1 / (open.length + (two === null ? 0 : TWO_AXES_SHARE))
  if (two !== null) open.push({ ...two, columns: 0 })

  let reached = MESH_SHARE
  /** Where each phase starts and ends within an axis. */
  const SPANS = { layout: [0, 0.7], fit: [0.7, 0.72], check: [0.72, 0.86], meshCheck: [0.86, 1] }
  /** @param {Exclude<AsPocketsPhase, 'mesh'>} phase @param {number} turn */
  const progressOf = (phase, turn) => (/** @type {number} */ fraction) => {
    const [from, to] = SPANS[phase]
    const { axis, then } = open[turn]
    reached = Math.max(reached, MESH_SHARE + (1 - MESH_SHARE) * share * (turn + (then === undefined ? 1 : TWO_AXES_SHARE) * (from + (to - from) * fraction)))
    options.onProgress?.(reached, { phase, axis, ...(then === undefined ? {} : { then }) })
  }

  /** @typedef {{ fit: import('./pockets.js').PocketFit, checked: Checked, mesh: Checked, lattice: BoxLattice }} Candidate */
  const passes = (/** @type {Candidate | null} */ found) => found !== null && withinGate(found.checked.stress.clearMpa, found.mesh.stress.clearMpa)
  /** @type {Candidate | null} */
  let best = null
  /** @type {AsPocketsRefusal | null} */
  let failure = null
  let late = false
  const from = performance.now()
  for (const [turn, { axis, then, design }] of open.entries()) {
    if (stopped()) return cancelled()
    // One sketch will do.
    if (then !== undefined && passes(best)) break
    /** What is being tried, for {@link TriedAxis}. */
    const which = then === undefined ? { axis } : { axis, then }
    // Another axis costs about what the last ones did. Two at once cost their own, which their pace will tell.
    if (over() || (turn > 0 && then === undefined && performance.now() + (performance.now() - from) / turn > endsAt)) {
      late = true
      tried.push({ ...which, code: 'time', reason: 'There was no time left to try it.' })
      continue
    }
    /** @param {AsPocketsCode} code @param {string} reason */
    const failed = (code, reason) => {
      failure ??= refuse(code, reason)
      tried.push({ ...which, code, reason })
    }

    progressOf('layout', turn)(0)
    const pace = paceOf(options.iterations ?? CUT_SETTINGS.iterations, endsAt, signal)
    const layoutProgress = progressOf('layout', turn)
    const layout = await timed('layout', () =>
      optimiseTopology(
        { ...design.problem, ...(then === undefined ? { cutAxis: axis } : { cutAxes: [axis, then] }) },
        {
          extract: false,
          signal: pace.signal,
          sliceMs,
          maxIterations: options.iterations,
          filterRadiusCells: design.filterRadiusCells,
          onProgress: (fraction, detail) => {
            layoutProgress(fraction)
            if (detail.phase === 'iterate') pace.step(detail.iteration ?? 0)
          },
        },
      ),
    )
    pace.done()
    if (stopped()) return cancelled()
    if (pace.hopeless()) {
      late = true
      tried.push({ ...which, code: 'time', reason: 'Its layout would not have been worked out in the time left, so it was stopped early.' })
      continue
    }
    if (over()) {
      late = true
      tried.push({ ...which, code: 'time', reason: 'The time ran out while its layout was worked out.' })
      continue
    }
    const [outline, thenOutline] = layout.ok ? (layout.outlines ?? [layout.outline]) : []
    if (!layout.ok || outline === undefined) {
      failed('layout', layout.ok ? 'The optimiser gave no outline.' : layout.reason)
      continue
    }

    progressOf('fit', turn)(0)
    const fit = await timed('fit', () => fitPockets({ outline, ...(thenOutline === undefined ? {} : { thenOutline }), original, targetVolumeMm3: problem.targetVolumeMm3, keptFaces: problem.keptFaces }, { signal, sliceMs, onProgress: progressOf('fit', turn) }))
    if (stopped()) return cancelled()
    if (over()) {
      late = true
      tried.push({ ...which, code: 'time', reason: 'The time ran out while its pockets were fitted.' })
      continue
    }
    if (!fit.ok) {
      failed(fit.code, fit.reason)
      continue
    }

    progressOf('check', turn)(0)
    const fitted = closedShellsOf(fit.geometry)
    if (!fitted.ok) {
      failed('solve', fitted.reason)
      continue
    }
    const fitSoups = fitted.shells.map((shell) => triangleSoup(shell))
    // A straight cut is the same in every layer, so what its cells miss does not average out: of the lattices, the one
    // that weighs both bodies truest.
    /** @type {{ lattice: BoxLattice, grid: VoxelGrid | null, off: number } | null} */
    let truest = null
    for (const lattice of lattices) {
      const grid = cutOn(lattice, fitSoups)
      const off = Math.max(Math.abs(volumeErrorOf(grid, fit.volumeMm3)), Math.abs(meshOn.get(lattice)?.volumeError ?? Infinity))
      if (truest === null || off < truest.off) truest = { lattice, grid, off }
    }
    const { lattice } = /** @type {NonNullable<typeof truest>} */ (truest)
    /** Lets the cells go with the check that needs them. */
    const takeGrid = () => {
      const grid = truest?.grid ?? null
      truest = null
      return grid
    }
    const checked = await timed('check', () => checkGrid(takeGrid(), fit.volumeMm3, 'pockets', problem, linesOf(lattice), { signal, sliceMs, onProgress: progressOf('check', turn) }))
    if (stopped()) return cancelled()
    if (over()) {
      late = true
      tried.push({ ...which, code: 'time', reason: 'The time ran out while its stress was checked.' })
      continue
    }
    if (!checked.ok) {
      failed(checked.code, checked.reason)
      continue
    }

    // The mesh, once a lattice, and only when there is something to hold to it.
    const onLattice = /** @type {{ volumeError: number, checked?: CheckResult }} */ (meshOn.get(lattice))
    if (onLattice.checked === undefined) {
      progressOf('meshCheck', turn)(0)
      onLattice.checked = await timed('meshCheck', () => checkGrid(cutOn(lattice, meshSoup), problem.targetVolumeMm3, 'mesh', problem, linesOf(lattice), { signal, sliceMs, onProgress: progressOf('meshCheck', turn) }))
      if (stopped()) return cancelled()
      if (over()) {
        late = true
        tried.push({ ...which, code: 'time', reason: 'The time ran out before the mesh was checked beside it.' })
        break
      }
    }
    const mesh = onLattice.checked
    if (!mesh.ok) {
      failed('mesh', `The mesh could not be checked on the same cells, so there is nothing to hold the pockets to: ${mesh.reason}`)
      continue
    }
    tried.push({ ...which, clearMpa: checked.stress.clearMpa * scaleN })
    const candidate = { fit, checked, mesh, lattice }
    // Two axes are tried only when one failed, so theirs lands if it passes, though the lattices may differ.
    if (best === null || checked.stress.clearMpa < best.checked.stress.clearMpa || (then !== undefined && passes(candidate))) best = candidate
  }

  if (best !== null) {
    const { fit, checked, mesh, lattice } = best
    const { cut } = fit
    const outlines = [...cut.pockets, ...(cut.then?.pockets ?? [])]
    const { clearMpa } = checked.stress
    const against = mesh.stress.clearMpa
    if (withinGate(clearMpa, against)) {
      return {
        ok: true,
        axis: cut.axis,
        ...(cut.then === undefined ? {} : { then: cut.then.axis }),
        cut,
        pockets: outlines.filter((pocket) => pocket.role === 'solid').length,
        points: outlines.reduce((sum, pocket) => sum + pocket.pointsMm.length, 0),
        volumeMm3: fit.volumeMm3,
        geometry: packGeometry(fit.geometry, { planes: true }),
        preview: previewOf(fit.geometry),
        lattice: { cellSizeMm: lattice.cellSizeMm, cells: checked.cells },
        stress: atLoad(checked.stress, scaleN),
        meshStress: atLoad(mesh.stress, scaleN),
        assumptions: checked.assumptions,
        notChecked: checked.notChecked,
        tried,
        seconds,
      }
    }
    const overPercent = (clearMpa / against - 1) * 100
    return { ...refuse('stress', `The pockets peak at ${(clearMpa * scaleN).toPrecision(3)} MPa clear of the held and loaded faces, the mesh at ${(against * scaleN).toPrecision(3)} MPa.`), overPercent, tried, seconds }
  }
  if (late) return { ...refuse('time', 'The time ran out before a pocketed part was checked.'), tried, seconds }
  return { .../** @type {AsPocketsRefusal} */ (/** @type {unknown} */ (failure)), tried, seconds }
}

/**
 * Whether a layout can still be done in time, from the pace of its own steps. It errs towards going on: the later steps
 * are no quicker than the early ones (once the outline sharpens, each solves for the stress as well), it may take more
 * than the fewest, and the fit and the checks after it are not counted. Only a machine that was busy with something else
 * and then stopped being could have done it after all.
 *
 * @param {number} iterations The layout's most.
 * @param {number} endsAt On `performance.now()`'s clock.
 * @param {AbortSignal} signal Passed on.
 */
function paceOf(iterations, endsAt, signal) {
  const controller = new AbortController()
  const pass = () => controller.abort()
  if (signal.aborted) pass()
  signal.addEventListener('abort', pass)
  const fewest = fewestCutSteps(iterations)
  const from = Math.max(1, Math.floor(iterations * PACE_FROM))
  let fromAt = 0
  let hopeless = false
  return {
    signal: controller.signal,
    hopeless: () => hopeless,
    done: () => signal.removeEventListener('abort', pass),
    /** @param {number} step How many are done. */
    step(step) {
      const now = performance.now()
      if (step === from) fromAt = now
      if (hopeless || step <= from || step < iterations * PACE_KNOWN || step >= fewest) return
      if (now + ((now - fromAt) / (step - from)) * (fewest - step) <= endsAt) return
      hopeless = true
      pass()
    },
  }
}

/**
 * The axis a person would have expected the cuts along: not the way a load pushes, nor through a held or loaded side.
 * Those two are nearly always refused, and say nothing about the part.
 *
 * @param {TriedAxis[]} tried One an axis.
 * @param {AsPocketsProblem} problem
 * @returns {TriedAxis}
 */
function likeliest(tried, problem) {
  const against = tried.map(({ axis }) => {
    const a = AXES.indexOf(axis)
    const pushed = problem.loads.some(({ forceN }) => Math.abs(forceN[a]) > 1e-9 * Math.hypot(...forceN))
    const ended = [...problem.fixed, ...problem.loads].some(({ side }) => side !== undefined && SIDES[side][0] === a)
    return Number(pushed) + Number(ended)
  })
  return tried[against.indexOf(Math.min(...against))]
}

/**
 * The search along two axes, or `null` where it could not help: a body that is an extrusion along every axis it could
 * be cut along has had its chance with one, and with one axis open there is no second.
 *
 * @param {AsPocketsProblem} problem
 * @param {TriangleSoup[]} soups
 * @param {Box} box
 * @param {TriedAxis[]} tried The axes that were refused.
 * @param {number} [cellMm] For a spec: coarser.
 */
function twoAxes(problem, soups, box, tried, cellMm = 0) {
  if (!tried.some(({ code }) => code === 'shape')) return null
  const rough = cutOn(latticesOver(box, outlineCellMm(box, null, DESIGN_CELL_MM))[0], soups)
  if (rough === null) return null
  const design = designOf(problem, soups, box, Math.max(cellMm, twoCutCellMm(wallMmOf(rough), rough.elementCount * rough.cellSizeMm ** 3)))
  if (design === null) return null
  const { grid, kept, loads } = design.problem
  const passive = Uint8Array.from(kept)
  const loaded = new Uint8Array(grid.nodeCount)
  for (const { nodes } of loads) for (const node of nodes) loaded[node] = 1
  for (let e = 0; e < grid.elementCount; e++) for (let corner = 0; corner < 8; corner++) if (loaded[grid.elementNodes[e * 8 + corner]] === 1) passive[e] = 1
  const axes = axesToCut(grid, passive)
  if (axes === null || !axes.some((axis) => tried.some((entry) => entry.axis === axis && entry.code === 'shape'))) return null
  return { axis: axes[0], then: axes[1], design }
}

/**
 * The cells a layout is wanted in, mm: `cellMm`, or larger for a large part.
 *
 * @param {Box} box
 * @param {CutAxis | null} axis `null` to count no columns.
 * @param {number} cellMm
 */
function outlineCellMm(box, axis, cellMm) {
  const size = [0, 1, 2].map((a) => box.max[a] - box.min[a])
  const across = axis === null ? 0 : AXES.reduce((area, name, a) => (name === axis ? area : area * size[a]), 1)
  return Math.max(cellMm, Math.sqrt(across / MAX_COLUMNS), powOf((size[0] * size[1] * size[2]) / MAX_DESIGN_CELLS, 1 / 3))
}

/**
 * The layout's problem: the original in cells fine enough for an outline.
 *
 * @param {AsPocketsProblem} problem
 * @param {TriangleSoup[]} soups
 * @param {Box} box
 * @param {number} cellMm
 */
function designOf(problem, soups, box, cellMm) {
  const [lattice] = latticesOver(box, cellMm)
  const grid = cutOn(lattice, soups)
  if (grid === null) return null
  const kept = new Uint8Array(grid.elementCount)
  const node = new Uint8Array(grid.nodeCount)
  for (const region of problem.keep) for (const n of regionNodes(gridModule, grid, region)) node[n] = 1
  for (let e = 0; e < grid.elementCount; e++) for (let corner = 0; corner < 8; corner++) if (node[grid.elementNodes[e * 8 + corner]] === 1) kept[e] = 1
  return {
    problem: {
      grid,
      kept,
      supports: problem.fixed.map((region, i) => ({ nodes: regionNodes(gridModule, grid, region), label: `support ${i + 1}`, ...(region.fix === undefined ? {} : { fix: region.fix }) })),
      loads: problem.loads.map((region, i) => ({ nodes: regionNodes(gridModule, grid, region), forceN: region.forceN, label: `load ${i + 1}` })),
      material: problem.material,
      volumeFraction: problem.volumeFraction,
      buildDirection: problem.buildDirection,
      maxOverhangDeg: problem.maxOverhangDeg,
    },
    // Never under the three cells the settings were measured with: a large part's layout is a small one's, scaled up.
    filterRadiusCells: Math.max(CUT_SETTINGS.filterRadiusMm / DESIGN_CELL_MM, CUT_SETTINGS.filterRadiusMm / lattice.cellSizeMm),
  }
}

/**
 * A body's figures at the loads asked for, from those at unit loads.
 *
 * @template {PeakStress & Partial<ClearStress>} T
 * @param {T} stress @param {number} scaleN @returns {T}
 */
const atLoad = (stress, scaleN) => ({
  ...stress,
  peakMpa: stress.peakMpa * scaleN,
  ...(stress.clearMpa === undefined ? {} : { clearMpa: stress.clearMpa * scaleN }),
  movesMm: stress.movesMm * scaleN,
})

/** The cells' volume over the body's, less one; infinite for no cells. @param {VoxelGrid | null} grid @param {number} volumeMm3 */
const volumeErrorOf = (grid, volumeMm3) => (grid === null ? Infinity : (grid.elementCount * grid.cellSizeMm ** 3) / volumeMm3 - 1)

/** @typedef {{ ok: true, stress: CheckedStress, peak: PeakStress, cells: number, assumptions: string[], notChecked: string[] }} Checked */
/** @typedef {Checked | { ok: false, code: 'solve' | 'held' | 'clear', reason: string, peak?: PeakStress, cells?: number }} CheckResult `peak` whenever it was solved. */

/**
 * Where each load acts on the original: the middle of the area it is spread over there, on the check's cells, so that a
 * face still whole keeps its load exactly. An original of too many of them is cut into larger ones.
 *
 * @param {BoxLattice} lattice
 * @param {TriangleSoup[]} soups
 * @param {Box} box
 * @param {AsPocketsProblem} problem
 * @returns {(Vec3 | undefined)[]} One a load; `undefined` where it could not be found.
 */
function loadLines(lattice, soups, box, problem) {
  // A tenth over, as the size that fits the box may be the next one down.
  const larger = () => latticesOver(box, 1.1 * Math.cbrt([0, 1, 2].reduce((product, a) => product * (box.max[a] - box.min[a]), 1) / MAX_DESIGN_CELLS))[0]
  const grid = cutOn(lattice, soups) ?? cutOn(larger(), soups)
  return problem.loads.map((region) => {
    const nodes = grid === null ? [] : regionNodes(gridModule, grid, region)
    return grid === null || nodes.length === 0 ? undefined : loadCentreMm(grid, nodes)
  })
}

/**
 * One body on the check's cells, with the supports and the loads on it.
 *
 * @param {VoxelGrid | null} cut
 * @param {number} volumeMm3 The body's own.
 * @param {'pockets' | 'mesh'} whose Which way its volume error counts.
 * @param {AsPocketsProblem} problem
 * @param {(Vec3 | undefined)[]} linesMm Where each load acts ({@link loadLines}).
 * @param {import('../fem/solveStatic.js').StaticOptions} options
 * @returns {Promise<CheckResult>}
 */
async function checkGrid(cut, volumeMm3, whose, problem, linesMm, options) {
  if (cut === null) return { ok: false, code: 'solve', reason: 'It could not be cut into cells.' }
  const h = cut.cellSizeMm
  const error = volumeErrorOf(cut, volumeMm3)
  if (Math.abs(error) > MAX_VOLUME_ERROR) return { ok: false, code: 'solve', reason: `Its cells are ${(error * 100).toFixed(1)} % off its volume.` }
  const grid = withoutCrumbs(cut, problem)
  if (grid === null) return { ok: false, code: 'solve', reason: 'Its cells fall into pieces.' }

  // A side is the outermost cells that way. Were the face itself gone, the hold or the load would move inwards unnoticed.
  for (const region of [...problem.fixed, ...problem.loads]) {
    const nodes = regionNodes(gridModule, grid, region)
    if (nodes.length === 0) return { ok: false, code: 'held', reason: 'Nothing is left of a face it is held or loaded on.' }
    if (region.side === undefined) continue
    const [axis, sign] = SIDES[region.side]
    const plane = sign < 0 ? grid.originMm[axis] : grid.originMm[axis] + grid.dims[axis] * h
    const at = gridModule.nodePositionMm(grid, nodes[0], new Float64Array(3))[axis]
    if (Math.abs(at - plane) > 1.25 * h) return { ok: false, code: 'held', reason: 'Nothing is left of a face it is held or loaded on.' }
  }
  const supports = problem.fixed.map((region, i) => ({ nodes: regionNodes(gridModule, grid, region), label: `support ${i + 1}`, ...(region.fix === undefined ? {} : { fix: region.fix }) }))
  const loads = problem.loads.map((region, i) => ({ nodes: regionNodes(gridModule, grid, region), forceN: region.forceN, throughMm: linesMm[i], label: `load ${i + 1}` }))
  const solved = await solveStatic({ grid, material: problem.material, supports, loads, buildDirection: problem.buildDirection }, options)
  if (!solved.ok) return { ok: false, code: 'solve', reason: solved.reason }
  const { peak, vonMisesMpa } = solved.result
  const correction = stressCorrection(error, whose)
  const peakAtMm = peak.vonMises.atMm === null ? null : Array.from(peak.vonMises.atMm)
  const figures = {
    peakMpa: peak.vonMises.valueMpa * correction,
    peakAtMm,
    where: whereIn(gridModule, grid, supports)(peakAtMm),
    // A bent wall's stiffness goes with the cube of its thickness.
    movesMm: peak.displacement.valueMm * correction ** 1.5,
    volumeError: error,
  }
  const cells = grid.elementCount
  const clear = clearPeak(grid, vonMisesMpa, [...supports, ...loads].map(({ nodes }) => nodes))
  if (clear === null) return { ok: false, code: 'clear', reason: `No part of it is ${CLEAR_MM} mm clear of where it is held and loaded.`, peak: figures, cells }
  return {
    ok: true,
    stress: { ...figures, clearMpa: clear.clearMpa * correction, clearAtMm: clear.clearAtMm },
    peak: figures,
    cells,
    assumptions: solved.assumptions,
    notChecked: solved.notChecked,
  }
}

/**
 * The largest stress at a cell's centre `CLEAR_MM` or more from every held and loaded node.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} vonMisesMpa One an element.
 * @param {Int32Array[]} ends
 * @returns {{ clearMpa: number, clearAtMm: number[] } | null} `null` when no cell is.
 */
function clearPeak(grid, vonMisesMpa, ends) {
  const at = new Float64Array(3)
  /** @type {number[]} */
  const near = []
  for (const nodes of ends) {
    for (const node of nodes) {
      gridModule.nodePositionMm(grid, node, at)
      near.push(at[0], at[1], at[2])
    }
  }
  // By falling stress, so only the first few need their distance.
  const order = Uint32Array.from(vonMisesMpa, (_, e) => e).sort((a, b) => vonMisesMpa[b] - vonMisesMpa[a])
  const reach = CLEAR_MM ** 2
  for (const e of order) {
    gridModule.cellCentreMm(grid, grid.elementCell[e], at)
    let clear = true
    for (let k = 0; k < near.length && clear; k += 3) clear = (at[0] - near[k]) ** 2 + (at[1] - near[k + 1]) ** 2 + (at[2] - near[k + 2]) ** 2 >= reach
    if (clear) return { clearMpa: vonMisesMpa[e], clearAtMm: Array.from(at) }
  }
  return null
}

/**
 * The grid without the few cells a spur thinner than a cell leaves joined to nothing. A piece that is held or loaded
 * is never dropped, so a severed load path reaches the solver, which refuses it.
 *
 * @param {VoxelGrid} grid
 * @param {AsPocketsProblem} problem
 * @returns {VoxelGrid | null} `null` when more than crumbs would go.
 */
function withoutCrumbs(grid, problem) {
  const islands = gridModule.islandsOf(grid)
  if (islands.count <= 1) return grid
  const touched = new Uint8Array(grid.nodeCount)
  for (const region of [...problem.fixed, ...problem.loads]) for (const node of regionNodes(gridModule, grid, region)) touched[node] = 1
  const used = new Uint8Array(islands.count)
  for (let e = 0; e < grid.elementCount; e++) for (let a = 0; a < 8; a++) if (touched[grid.elementNodes[e * 8 + a]] === 1) used[islands.elementIsland[e]] = 1
  const occupancy = Uint8Array.from(grid.occupancy)
  let dropped = 0
  for (let e = 0; e < grid.elementCount; e++) {
    if (used[islands.elementIsland[e]] === 1) continue
    occupancy[grid.elementCell[e]] = 0
    dropped += 1
  }
  if (dropped > MAX_CRUMBS * grid.elementCount) return null
  return dropped === 0 ? grid : gridModule.createVoxelGrid({ ...grid, occupancy })
}

/**
 * @param {BoxLattice} lattice
 * @param {TriangleSoup[]} soups
 * @returns {VoxelGrid | null} `null` when inside cannot be told from outside, or it is over the solver's cap or empty.
 */
function cutOn({ originMm, centreMm, dims, cellSizeMm }, soups) {
  const { occupancy, oddColumns } = scanOccupancy(soups, centreMm, dims, cellSizeMm)
  if (oddColumns > 0) return null
  const grid = gridModule.createVoxelGrid({ originMm, cellSizeMm, dims, occupancy })
  return grid.elementCount === 0 || grid.elementCount > MAX_DESIGN_CELLS ? null : grid
}

/** @param {TriangleSoup[]} soups @returns {Box} */
function boxOf(soups) {
  /** @type {Box} */
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (const { positions, count } of soups) {
    for (let p = 0; p < count * 9; p++) {
      box.min[p % 3] = Math.min(box.min[p % 3], positions[p])
      box.max[p % 3] = Math.max(box.max[p % 3], positions[p])
    }
  }
  return box
}

/** An indexed mesh as triangles. @param {Float32Array} positions @param {Uint32Array} indices @returns {TriangleSoup} */
function soupOfMesh(positions, indices) {
  const polygons = []
  for (let t = 0; t < indices.length; t += 3) {
    const corner = (/** @type {number} */ c) => /** @type {Vec3} */ ([positions[3 * indices[t + c]], positions[3 * indices[t + c] + 1], positions[3 * indices[t + c] + 2]])
    polygons.push(geometries.poly3.create([corner(0), corner(1), corner(2)]))
  }
  return triangleSoup(geometries.geom3.create(polygons))
}

/** A body's triangles to draw. @param {import('../../kernel/transport.js').Geom3 | import('../../kernel/group.js').Group} geometry */
function previewOf(geometry) {
  const closed = closedShellsOf(geometry)
  const soups = closed.ok ? closed.shells.map((shell) => triangleSoup(shell)) : []
  const positions = new Float32Array(soups.reduce((sum, { count }) => sum + count * 9, 0))
  let at = 0
  for (const soup of soups) {
    positions.set(soup.positions.subarray(0, soup.count * 9), at)
    at += soup.count * 9
  }
  return { positions, indices: Uint32Array.from({ length: at / 3 }, (_, i) => i) }
}

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Steady heat conduction through a whole body on a voxel mesh (`TODO/FIND-core-145`,
 * `docs/decisions/3d-print-analysis.md`, Phase 2): how hot a part gets, where, and whether any of it
 * is hotter than the plastic can stand. "How hot does this motor mount get, and is that too hot for
 * PLA?"
 *
 * In: a {@link VoxelGrid} (`mesh/voxelize.js` cuts one from a body), a conductivity, and three kinds
 * of condition, each on a set of the grid's nodes (`surfaceNodesOnFace` and `surfaceNodesNearPoint`
 * find them from a picked face or point):
 *
 * - **fixed temperatures**: a face held at a temperature (a heater bed, a cold wall, a heat sink);
 * - **heat inputs**: a power in watts spread over a face by area (a motor's losses, a hot end);
 * - **convection**: an exposed surface losing heat to air at an ambient temperature, through a
 *   coefficient h. With no `nodes` it is every exposed face of the body.
 *
 * Out: a temperature at every node and cell, the hottest and coolest points, the heat flows and
 * their balance, and the region at or above the material's softening (heat-deflection) temperature.
 *
 * ## How
 *
 * One unknown a node. The same mesh, the same matrix-free element loop and the same Jacobi
 * preconditioned conjugate gradient as `./solveStatic.js` (`./assemble.js`, `linalg/pcg.js`): the
 * conduction matrix of an eight-node hexahedron of side h is k·h/2 times a fixed 8 × 8 matrix, shared
 * by every cell; a convecting face adds h·A times the 4 × 4 consistent face matrix and h·A·T∞/4 of
 * load at each corner. Fixed nodes are eliminated (their known temperature moves to the right-hand
 * side), so the system solved is symmetric positive-definite whenever every connected piece of the
 * body has a fixed node or a convecting face. A piece with neither has no temperature level, and is
 * refused, with where it is, rather than handed to a solver that would wander.
 *
 * ## Convection dominates the answer
 *
 * A printed part in still air loses heat through h of about 5–25 W/m²K, and the temperature rise of a
 * part that is not held at a fixed temperature is nearly proportional to 1/h. The coefficient is an
 * input, and a stated default ({@link DEFAULT_CONVECTION_W_PER_M2K}) stands in when none is given:
 * the result then carries a `warnings` entry that says the answer moves with it.
 *
 * ## Units
 *
 * Geometry in mm (Z up), temperature in °C (a difference is the same in K), power in W, conductivity
 * in W/(m·K), h in W/(m²·K). The conversions to mm happen once, in {@link solveThermal}.
 *
 * Out of scope: radiation, a conductivity that changes with temperature, time (this is the steady
 * state), contact resistance, and infill or walls (cells are solid plastic). Framework-free and
 * DOM-free (`CLAUDE.md`, Project Structure); worker-safe.
 *
 * @module core/analysis/fem/solveThermal
 */

import { solvePcg } from '../linalg/pcg.js'
import { materialOf } from '../materials.js'
import { cellCentreMm, createVoxelGrid, nodePositionMm } from '../mesh/grid.js'
import { distributeForce, faceCorners } from './assemble.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../materialData.js').Figure} Figure */
/** @typedef {[number, number, number]} Vec3 */

/** The relative residual a solve stops at, as `./solveStatic.js`. */
export const DEFAULT_TOLERANCE = 1e-8

/**
 * The convection coefficient taken when an entry gives none, W/(m²·K): natural convection of still
 * air over a small part, the middle of the 2–25 range of Incropera, DeWitt, Bergman & Lavine,
 * "Fundamentals of Heat and Mass Transfer", 7th ed. (Wiley, 2011), Table 1.1 (free convection, gases).
 */
export const DEFAULT_CONVECTION_W_PER_M2K = 10

/** The range of still-air natural convection the warning quotes, W/(m²·K): Incropera et al., Table 1.1. */
const STILL_AIR_RANGE_W_PER_M2K = /** @type {const} */ ([2, 25])

const SOURCE =
  'Eight-node hexahedra with a 2 × 2 × 2 Gauss rule for the conduction matrix and the consistent bilinear face matrix for ' +
  'convection: Zienkiewicz, Taylor & Zhu, The Finite Element Method: Its Basis and Fundamentals, 7th ed. (2013), ch. 7 and 16 ' +
  '(steady heat conduction, convective boundary). Conjugate gradient: Saad, Iterative Methods for Sparse Linear Systems, ' +
  '2nd ed. (SIAM, 2003), §9.2'

/**
 * The conduction matrix of a unit-conductivity cube, per (k · h / 2): G[i][j] = ∫ ∇Nᵢ · ∇Nⱼ over
 * [−1, 1]³ in the natural coordinates, by the 2-point Gauss rule (exact: each integrand is a
 * polynomial of degree 2 in every coordinate). A cube of side h and conductivity k has
 * Ke = k · (h/2)³ · (2/h)² · G = (k · h / 2) · G. Corner a = ix + 2·iy + 4·iz, as `mesh/grid.js`.
 */
const UNIT_CONDUCTION = (() => {
  const gauss = 1 / Math.sqrt(3)
  const g = new Float64Array(64)
  const grad = new Float64Array(24)
  for (const sz of [-gauss, gauss]) for (const sy of [-gauss, gauss]) for (const sx of [-gauss, gauss]) {
    for (let a = 0; a < 8; a++) {
      const cx = a & 1 ? 1 : -1
      const cy = a & 2 ? 1 : -1
      const cz = a & 4 ? 1 : -1
      grad[3 * a] = (cx * (1 + cy * sy) * (1 + cz * sz)) / 8
      grad[3 * a + 1] = (cy * (1 + cx * sx) * (1 + cz * sz)) / 8
      grad[3 * a + 2] = (cz * (1 + cx * sx) * (1 + cy * sy)) / 8
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        g[i * 8 + j] += grad[3 * i] * grad[3 * j] + grad[3 * i + 1] * grad[3 * j + 1] + grad[3 * i + 2] * grad[3 * j + 2]
      }
    }
  }
  return g
})()

/** The consistent face matrix of a unit-area bilinear quad, corners in lattice order (opposite pairs 0–3 and 1–2). */
const FACE_MATRIX = (() => {
  const m = new Float64Array(16)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) m[i * 4 + j] = i === j ? 1 / 9 : i + j === 3 ? 1 / 36 : 1 / 18
  }
  return m
})()

/**
 * @typedef {object} ThermalMaterial
 * @property {string} [id] A material id (`knownMaterials()`): its softening temperature, the
 *   heat-deflection value of `core-136`. The table has no conductivity, so this is always needed.
 * @property {number} conductivityWPerMK k, W/(m·K), greater than zero. Printed plastics run about 0.1–0.3
 *   along the beads and lower across the layers; the figure is the caller's, with its source.
 * @property {number} [softeningTemperatureC] Overrides the table's, or stands in when there is no id.
 */

/**
 * @typedef {object} FixedTemperatureInput
 * @property {ArrayLike<number>} nodes Node numbers of the grid.
 * @property {number} temperatureC
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} HeatInput
 * @property {ArrayLike<number>} nodes Node numbers of the grid.
 * @property {number} powerW The total heat, W; negative is a heat sink.
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} ConvectionInput
 * @property {ArrayLike<number>} [nodes] The exposed cell faces whose four corners are all in the set
 *   convect. Omitted: every exposed face of the body.
 * @property {number} [coefficientWPerM2K] h, default {@link DEFAULT_CONVECTION_W_PER_M2K}.
 * @property {number} ambientC The air temperature.
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} ThermalProblem
 * @property {VoxelGrid} grid
 * @property {ThermalMaterial} material
 * @property {FixedTemperatureInput[]} [fixedTemperatures]
 * @property {HeatInput[]} [heatInputs]
 * @property {ConvectionInput[]} [convection] Entries add where they overlap.
 */

/**
 * @typedef {object} ThermalDetail
 * @property {'prepare' | 'solve' | 'done'} phase
 * @property {number} [iterations]
 * @property {number} [relativeResidual]
 */

/**
 * @typedef {object} ThermalOptions
 * @property {number} [tolerance] Relative residual, default {@link DEFAULT_TOLERANCE}.
 * @property {number} [maxIterations] Default `linalg/pcg.js`'s.
 * @property {AbortSignal} [signal] Aborting it stops the solve, which then resolves cancelled.
 * @property {(fraction: number, detail: ThermalDetail) => void} [onProgress] 0 … 1, never backwards.
 * @property {number} [sliceMs] How often the solve reports and yields, default 100 ms.
 */

/**
 * @typedef {object} TemperaturePeak
 * @property {number} valueC
 * @property {number} node −1 when the body has no node.
 * @property {Vec3 | null} atMm
 */

/**
 * @typedef {object} SofteningRegion The part of the body at or above the softening temperature
 *   (`core-136`'s heat-deflection value, which `materials.js` also treats as "no load it can be
 *   trusted with"). A cell counts when its mean node temperature is at or above it.
 * @property {Figure} temperatureC The softening temperature, with the table's range.
 * @property {Uint8Array} cells One a cell (element number): 1 at or above `temperatureC.value`.
 * @property {number} cellCount
 * @property {number} cellCountAtLowEnd Cells at or above the low end of the range: the worst case.
 * @property {number} cellCountAtHighEnd Cells at or above the high end of the range: the best case.
 * @property {number} volumeMm3 The region's volume.
 * @property {number} fractionOfBody 0 … 1.
 * @property {number} peakMarginC The softening temperature less the hottest node: positive is clear of it.
 */

/**
 * @typedef {object} HeatBalance Heat flows, W; a flow into the body is positive for a source.
 * @property {number} inputW The heat inputs' sum.
 * @property {number} convectedW The heat leaving to the air, over every convecting face.
 * @property {number} fixedTemperatureW The heat the fixed-temperature nodes take up in all (negative when they supply it).
 * @property {number} conductedIntoFixedW The part of that arriving by conduction from the body.
 * @property {number} balanceErrorW `fixedTemperatureW − (inputW − convectedW)`: zero when the solution conserves heat.
 */

/**
 * @typedef {object} FixedFlow
 * @property {string | null} label
 * @property {number} nodes
 * @property {number} temperatureC
 * @property {number} heatIntoW Heat conducted from the body into this set's nodes (a node in two sets
 *   counts in the first). Negative where the set warms the body.
 */

/**
 * @typedef {object} ThermalResult
 * @property {Float64Array} temperatureC One a node.
 * @property {Float64Array} cellTemperatureC One a cell: the mean of its eight nodes.
 * @property {{ max: TemperaturePeak, min: TemperaturePeak }} peak
 * @property {HeatBalance} heat
 * @property {FixedFlow[]} fixed In the order given.
 * @property {SofteningRegion | null} softening `null` when neither a material id nor a softening temperature was given.
 * @property {number} convectingAreaMm2 The area of the exposed faces that convect (stair-stepped, as cut).
 * @property {number} iterations
 * @property {number} relativeResidual
 */

/**
 * @typedef {object} ThermalSolution
 * @property {true} ok
 * @property {string} solver
 * @property {string} method
 * @property {string} source
 * @property {{ id: string | null, name: string | null, conductivityWPerMK: number }} material
 * @property {number} cellSizeMm
 * @property {number} elementCount
 * @property {number} nodeCount
 * @property {number} unknowns
 * @property {ThermalResult} result
 * @property {string[]} assumptions
 * @property {string[]} warnings Things that move the answer a lot: read these before the number.
 * @property {string[]} notChecked
 * @property {string[]} notes
 */

/** @typedef {{ ok: false, reason: string, cancelled?: true }} ThermalRefusal */
/** @typedef {ThermalSolution | ThermalRefusal} ThermalSolveResult */

/** @param {string} reason @returns {ThermalRefusal} */
const refuse = (reason) => ({ ok: false, reason })

/** @param {unknown} v @returns {v is number} */
const isFinite_ = (v) => typeof v === 'number' && Number.isFinite(v)

/** @param {number} v */
const round = (v) => Number(v.toPrecision(3))

/** @param {ArrayLike<number>} p */
const formatPoint = (p) => `(${round(p[0])}, ${round(p[1])}, ${round(p[2])}) mm`

/** @returns {ThermalRefusal} */
function cancelled() {
  return { ok: false, cancelled: true, reason: 'The solve was cancelled before it finished.' }
}

/**
 * @param {unknown} nodes
 * @param {number} nodeCount
 * @returns {string | null} The rest of a sentence about what is wrong, or `null`.
 */
function badNode(nodes, nodeCount) {
  const list = /** @type {ArrayLike<number>} */ (nodes)
  if (!list || typeof list !== 'object' || typeof list.length !== 'number') return 'needs a list of node numbers.'
  for (let i = 0; i < list.length; i++) {
    const n = list[i]
    if (!(Number.isInteger(n) && n >= 0 && n < nodeCount)) return `names node ${n}, which is not in the grid (0 … ${nodeCount - 1}).`
  }
  return null
}

/**
 * @param {ThermalMaterial} input
 * @returns {{ ok: true, id: string | null, name: string | null, conductivityWPerMK: number, softening: Figure | null, assumptions: string[] } | ThermalRefusal}
 */
function resolveMaterial(input) {
  if (!input || typeof input !== 'object') return refuse('A material is needed: its thermal conductivity in W/(m·K), and a material id for its softening temperature.')
  const k = input.conductivityWPerMK
  if (!(isFinite_(k) && k > 0)) {
    return refuse(
      `The thermal conductivity must be a positive number of W/(m·K); got ${k}. With none, no heat flows and the temperature is undefined. ` +
        'Printed plastics are about 0.1–0.3; the material table has no figure for it, so give the one from the filament’s datasheet.',
    )
  }
  /** @type {string[]} */
  const assumptions = [`Thermal conductivity ${k} W/(m·K), isotropic: given, not from the material table (it has none). A printed part conducts less across its layers.`]
  let id = null
  let name = null
  /** @type {Figure | null} */
  let softening = null
  if (input.id !== undefined) {
    const found = materialOf(input.id)
    if (!found.ok) return refuse(found.reason)
    id = found.material.id
    name = found.material.name
    softening = found.material.heatDeflectionC
    assumptions.push(`${name} softens at its heat-deflection temperature, ${softening.value} °C (range ${softening.min}–${softening.max} °C; core-136).`)
  }
  if (input.softeningTemperatureC !== undefined) {
    if (!isFinite_(input.softeningTemperatureC)) return refuse('The softening temperature must be a finite number of °C.')
    const value = input.softeningTemperatureC
    softening = { value, min: value, max: value, source: 'Given with the problem.' }
    assumptions.push(`The softening temperature is ${value} °C, as given.`)
  }
  return { ok: true, id, name, conductivityWPerMK: k, softening, assumptions }
}

/**
 * The exposed faces of a grid: for each, its four nodes (lattice order), the cell it belongs to.
 *
 * @param {VoxelGrid} grid
 * @returns {{ count: number, nodes: Int32Array, element: Int32Array }}
 */
function exposedFaces(grid) {
  const [nx, ny, nz] = grid.dims
  const px = nx + 1
  const py = ny + 1
  const pxy = px * py
  const layer = nx * ny
  const corners = faceCorners(px, pxy)
  const { occupancy, elementCell, elementCount, nodeOfLattice } = grid
  /** @type {number[]} */
  const nodes = []
  /** @type {number[]} */
  const element = []
  for (let e = 0; e < elementCount; e++) {
    const cell = elementCell[e]
    const i = cell % nx
    const j = Math.floor(cell / nx) % ny
    const k = Math.floor(cell / layer)
    const base = i + px * (j + py * k)
    for (let f = 0; f < 6; f++) {
      const exposed =
        f === 0 ? i === nx - 1 || occupancy[cell + 1] === 0
          : f === 1 ? i === 0 || occupancy[cell - 1] === 0
            : f === 2 ? j === ny - 1 || occupancy[cell + nx] === 0
              : f === 3 ? j === 0 || occupancy[cell - nx] === 0
                : f === 4 ? k === nz - 1 || occupancy[cell + layer] === 0
                  : k === 0 || occupancy[cell - layer] === 0
      if (!exposed) continue
      for (let q = 0; q < 4; q++) nodes.push(nodeOfLattice[base + corners[f][q]])
      element.push(e)
    }
  }
  return { count: element.length, nodes: Int32Array.from(nodes), element: Int32Array.from(element) }
}

/**
 * Connected pieces of the node graph (nodes joined by sharing a cell), by union-find.
 *
 * @param {VoxelGrid} grid
 * @returns {{ count: number, ofNode: Int32Array }}
 */
function piecesOf(grid) {
  const parent = new Int32Array(grid.nodeCount)
  for (let n = 0; n < parent.length; n++) parent[n] = n
  /** @param {number} a */
  const find = (a) => {
    let r = a
    while (parent[r] !== r) r = parent[r]
    while (parent[a] !== r) {
      const next = parent[a]
      parent[a] = r
      a = next
    }
    return r
  }
  for (let e = 0; e < grid.elementCount; e++) {
    const first = find(grid.elementNodes[e * 8])
    for (let a = 1; a < 8; a++) {
      const other = find(grid.elementNodes[e * 8 + a])
      if (other !== first) parent[other] = first
    }
  }
  const ofNode = new Int32Array(grid.nodeCount)
  /** @type {Map<number, number>} */
  const ids = new Map()
  for (let n = 0; n < ofNode.length; n++) {
    const root = find(n)
    let id = ids.get(root)
    if (id === undefined) {
      id = ids.size
      ids.set(root, id)
    }
    ofNode[n] = id
  }
  return { count: ids.size, ofNode }
}

/**
 * Solve steady heat conduction on a voxel grid.
 *
 * @param {ThermalProblem} problem
 * @param {ThermalOptions} [options]
 * @returns {Promise<ThermalSolveResult>} Never rejects for a bad problem: a refusal says why.
 */
export async function solveThermal(problem, options = {}) {
  const { signal } = options
  let reached = 0
  const report = options.onProgress
  /** @type {ThermalOptions['onProgress']} */
  const onProgress =
    report === undefined
      ? undefined
      : (fraction, detail) => {
          reached = Math.max(reached, fraction)
          report(reached, detail)
        }
  if (signal?.aborted) return cancelled()
  const grid = problem?.grid
  if (!grid || !(grid.elementCount > 0)) return refuse('The body has no cells to analyse; cut it into cells first (voxelize).')

  const material = resolveMaterial(problem.material)
  if (!material.ok) return material
  const nodeCount = grid.nodeCount
  const cellSizeMm = grid.cellSizeMm

  // Fixed temperatures: a node holds one value.
  const held = new Uint8Array(nodeCount)
  const fixedValue = new Float64Array(nodeCount)
  const fixedOwner = new Int32Array(nodeCount).fill(-1)
  const fixedInputs = Array.isArray(problem.fixedTemperatures) ? problem.fixedTemperatures : []
  for (let s = 0; s < fixedInputs.length; s++) {
    const fixed = fixedInputs[s]
    const name = fixed?.label ? `The fixed temperature “${fixed.label}”` : `Fixed temperature ${s + 1}`
    if (!isFinite_(fixed?.temperatureC)) return refuse(`${name} needs a temperature, a finite number of °C.`)
    const bad = badNode(fixed.nodes, nodeCount)
    if (bad !== null) return refuse(`${name} ${bad}`)
    if (fixed.nodes.length === 0) {
      return refuse(`${name} lands on no surface nodes: the face or point it was given found none on the cut body. Pick a face of the body, or a point on its surface.`)
    }
    for (let i = 0; i < fixed.nodes.length; i++) {
      const n = fixed.nodes[i]
      if (held[n] === 1 && fixedValue[n] !== fixed.temperatureC) {
        return refuse(`${name} holds a node that is already held at ${fixedValue[n]} °C; one node cannot be at two different temperatures (${fixed.temperatureC} °C and ${fixedValue[n]} °C).`)
      }
      held[n] = 1
      fixedValue[n] = fixed.temperatureC
      if (fixedOwner[n] < 0) fixedOwner[n] = s
    }
  }

  // Heat inputs, spread over their faces by area.
  const source = new Float64Array(nodeCount)
  const spreadScratch = new Float64Array(nodeCount * 3)
  /** @type {string[]} */
  const notes = []
  let inputW = 0
  const heatInputs = Array.isArray(problem.heatInputs) ? problem.heatInputs : []
  for (let s = 0; s < heatInputs.length; s++) {
    const input = heatInputs[s]
    const name = input?.label ? `The heat input “${input.label}”` : `Heat input ${s + 1}`
    if (!isFinite_(input?.powerW)) return refuse(`${name} needs a power, a finite number of W.`)
    const bad = badNode(input.nodes, nodeCount)
    if (bad !== null) return refuse(`${name} ${bad}`)
    if (input.nodes.length === 0) {
      return refuse(`${name} lands on no surface nodes: the face or point it was given found none on the cut body. Pick a face of the body, or a point on its surface.`)
    }
    spreadScratch.fill(0)
    const spread = distributeForce(grid, input.nodes, [input.powerW, 0, 0], spreadScratch)
    if (!spread.byArea && input.nodes.length > 1) {
      notes.push(`${name} covers no whole cell face, so its heat was shared equally among its ${input.nodes.length} nodes.`)
    }
    for (let n = 0; n < nodeCount; n++) source[n] += spreadScratch[3 * n]
    inputW += input.powerW
  }

  // Convection: per exposed face, h·A (W/K) and the air temperature.
  const exposed = exposedFaces(grid)
  const faceArea = cellSizeMm * cellSizeMm
  const faceConductance = new Float64Array(exposed.count)
  const faceAmbient = new Float64Array(exposed.count)
  const inFace = new Uint8Array(nodeCount)
  const convection = Array.isArray(problem.convection) ? problem.convection : []
  let usedDefault = false
  /** @type {number[]} */
  const coefficients = []
  for (let s = 0; s < convection.length; s++) {
    const entry = convection[s]
    const name = entry?.label ? `The convection “${entry.label}”` : `Convection ${s + 1}`
    if (!isFinite_(entry?.ambientC)) return refuse(`${name} needs the air temperature, a finite number of °C.`)
    let h = entry.coefficientWPerM2K
    if (h === undefined) {
      h = DEFAULT_CONVECTION_W_PER_M2K
      usedDefault = true
    }
    if (!(isFinite_(h) && h > 0)) return refuse(`${name} needs a coefficient greater than zero, in W/(m²·K); got ${h}.`)
    coefficients.push(h)
    inFace.fill(0)
    const all = entry.nodes === undefined || entry.nodes === null
    if (!all) {
      const bad = badNode(entry.nodes, nodeCount)
      if (bad !== null) return refuse(`${name} ${bad}`)
      if (/** @type {ArrayLike<number>} */ (entry.nodes).length === 0) {
        return refuse(`${name} lands on no surface nodes: the face or point it was given found none on the cut body. Pick a face of the body, or leave the nodes out to cool the whole surface.`)
      }
      for (let i = 0; i < /** @type {ArrayLike<number>} */ (entry.nodes).length; i++) inFace[/** @type {ArrayLike<number>} */ (entry.nodes)[i]] = 1
    }
    let faces = 0
    const conductance = (h / 1e6) * faceArea // W/(mm²·K) × mm²
    for (let f = 0; f < exposed.count; f++) {
      if (!all) {
        const o = 4 * f
        if (!(inFace[exposed.nodes[o]] && inFace[exposed.nodes[o + 1]] && inFace[exposed.nodes[o + 2]] && inFace[exposed.nodes[o + 3]])) continue
      }
      // Entries add where they overlap: conductances add, and the air temperature is their weighted mean.
      const before = faceConductance[f]
      faceConductance[f] = before + conductance
      faceAmbient[f] = (faceAmbient[f] * before + entry.ambientC * conductance) / faceConductance[f]
      faces += 1
    }
    if (faces === 0) {
      return refuse(`${name} covers no whole exposed cell face, so nothing would lose heat to the air. Pick a face of the body, or leave the nodes out to cool the whole surface.`)
    }
  }
  let convectingFaces = 0
  for (let f = 0; f < exposed.count; f++) if (faceConductance[f] > 0) convectingFaces += 1

  // Every connected piece needs a fixed node or a convecting face, or its temperature level is undefined.
  const pieces = piecesOf(grid)
  const pieceAnchored = new Uint8Array(pieces.count)
  for (let n = 0; n < nodeCount; n++) if (held[n] === 1) pieceAnchored[pieces.ofNode[n]] = 1
  for (let f = 0; f < exposed.count; f++) if (faceConductance[f] > 0) pieceAnchored[pieces.ofNode[exposed.nodes[4 * f]]] = 1
  const missing = unanchoredPiece(grid, pieces, pieceAnchored)
  if (missing !== null) return refuse(missing)

  onProgress?.(0, { phase: 'prepare' })
  const unitKe = (material.conductivityWPerMK / 1000) * (cellSizeMm / 2) // W/(mm·K) × mm
  const ke = new Float64Array(64)
  for (let i = 0; i < 64; i++) ke[i] = unitKe * UNIT_CONDUCTION[i]

  const elements = grid.elementCount
  const { elementNodes } = grid
  const local = new Float64Array(8)

  /**
   * Conduction part of K·x over every node.
   * @param {Float64Array} x @param {Float64Array} out
   */
  const applyConduction = (x, out) => {
    out.fill(0)
    for (let e = 0; e < elements; e++) {
      const base = e * 8
      for (let a = 0; a < 8; a++) local[a] = x[elementNodes[base + a]]
      for (let i = 0; i < 8; i++) {
        let s = 0
        for (let j = 0; j < 8; j++) s += ke[i * 8 + j] * local[j]
        out[elementNodes[base + i]] += s
      }
    }
  }
  /**
   * Adds the convection part of K·x.
   * @param {Float64Array} x @param {Float64Array} out
   */
  const addConvection = (x, out) => {
    for (let f = 0; f < exposed.count; f++) {
      const hA = faceConductance[f]
      if (hA === 0) continue
      const o = 4 * f
      for (let i = 0; i < 4; i++) {
        let s = 0
        for (let j = 0; j < 4; j++) s += FACE_MATRIX[i * 4 + j] * x[exposed.nodes[o + j]]
        out[exposed.nodes[o + i]] += hA * s
      }
    }
  }

  // The load: heat input, plus h·A·T∞/4 a corner.
  const load = new Float64Array(nodeCount)
  for (let n = 0; n < nodeCount; n++) load[n] = source[n]
  for (let f = 0; f < exposed.count; f++) {
    const hA = faceConductance[f]
    if (hA === 0) continue
    for (let q = 0; q < 4; q++) load[exposed.nodes[4 * f + q]] += (hA * faceAmbient[f]) / 4
  }

  // Free nodes are the unknowns; the held ones' temperature moves to the right-hand side.
  const equationOf = new Int32Array(nodeCount)
  let size = 0
  for (let n = 0; n < nodeCount; n++) equationOf[n] = held[n] === 0 ? size++ : -1
  const nodeOfEquation = new Int32Array(size)
  for (let n = 0; n < nodeCount; n++) if (equationOf[n] >= 0) nodeOfEquation[equationOf[n]] = n
  const full = new Float64Array(nodeCount)
  const fullOut = new Float64Array(nodeCount)
  const diagonal = new Float64Array(size)
  const diagonalAll = new Float64Array(nodeCount)
  for (let e = 0; e < elements; e++) for (let a = 0; a < 8; a++) diagonalAll[elementNodes[e * 8 + a]] += ke[a * 9]
  for (let f = 0; f < exposed.count; f++) {
    for (let q = 0; q < 4; q++) diagonalAll[exposed.nodes[4 * f + q]] += faceConductance[f] * FACE_MATRIX[q * 5]
  }
  for (let q = 0; q < size; q++) diagonal[q] = diagonalAll[nodeOfEquation[q]]
  const operator = {
    size,
    /** @param {Float64Array} x @param {Float64Array} out */
    apply(x, out) {
      for (let q = 0; q < size; q++) full[nodeOfEquation[q]] = x[q]
      applyConduction(full, fullOut)
      addConvection(full, fullOut)
      for (let q = 0; q < size; q++) out[q] = fullOut[nodeOfEquation[q]]
    },
    diagonal: () => diagonal,
  }
  // b = load − K·(the held temperatures, free nodes at zero).
  const known = new Float64Array(nodeCount)
  for (let n = 0; n < nodeCount; n++) if (held[n] === 1) known[n] = fixedValue[n]
  const knownOut = new Float64Array(nodeCount)
  applyConduction(known, knownOut)
  addConvection(known, knownOut)
  const b = new Float64Array(size)
  for (let q = 0; q < size; q++) b[q] = load[nodeOfEquation[q]] - knownOut[nodeOfEquation[q]]

  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE
  const solved = await solvePcg(operator, b, {
    tolerance,
    maxIterations: options.maxIterations,
    signal,
    sliceMs: options.sliceMs,
    onProgress: (fraction, progress) =>
      onProgress?.(0.05 + 0.9 * fraction, { phase: 'solve', iterations: progress.iterations, relativeResidual: progress.relativeResidual }),
  })
  if (solved.reason === 'cancelled') return cancelled()
  if (!solved.converged) return refuse(notConverged(solved))

  const temperatureC = new Float64Array(nodeCount)
  for (let n = 0; n < nodeCount; n++) temperatureC[n] = held[n] === 1 ? fixedValue[n] : solved.x[equationOf[n]]

  // Heat flows, from the solved field.
  applyConduction(temperatureC, fullOut)
  const conduction = Float64Array.from(fullOut)
  addConvection(temperatureC, fullOut)
  let fixedTemperatureW = 0
  let conductedIntoFixedW = 0
  /** @type {FixedFlow[]} */
  const fixed = fixedInputs.map((f) => ({ label: f.label ?? null, nodes: f.nodes.length, temperatureC: f.temperatureC, heatIntoW: 0 }))
  for (let n = 0; n < nodeCount; n++) {
    if (held[n] === 0) continue
    fixedTemperatureW -= fullOut[n] - load[n]
    conductedIntoFixedW -= conduction[n]
    fixed[fixedOwner[n]].heatIntoW -= conduction[n]
  }
  let convectedW = 0
  for (let f = 0; f < exposed.count; f++) {
    if (faceConductance[f] === 0) continue
    let mean = 0
    for (let q = 0; q < 4; q++) mean += temperatureC[exposed.nodes[4 * f + q]] / 4
    convectedW += faceConductance[f] * (mean - faceAmbient[f])
  }
  const heat = {
    inputW,
    convectedW,
    fixedTemperatureW,
    conductedIntoFixedW,
    balanceErrorW: fixedTemperatureW - (inputW - convectedW),
  }

  const cellTemperatureC = new Float64Array(elements)
  for (let e = 0; e < elements; e++) {
    let s = 0
    for (let a = 0; a < 8; a++) s += temperatureC[elementNodes[e * 8 + a]]
    cellTemperatureC[e] = s / 8
  }
  const peak = { max: peakOf(grid, temperatureC, 1), min: peakOf(grid, temperatureC, -1) }
  const softening = material.softening === null ? null : softeningRegion(grid, cellTemperatureC, material.softening, peak.max.valueC)
  onProgress?.(1, { phase: 'done', iterations: solved.iterations, relativeResidual: solved.relativeResidual })

  /** @type {string[]} */
  const assumptions = [
    ...material.assumptions,
    'Steady state: every temperature has stopped changing. A part that is only warming up is cooler than this says.',
    'Fixed temperatures hold their nodes exactly; a heat input is a total power spread over its nodes by area.',
    'Convection is a film coefficient h over the exposed surface, to air at a single temperature; radiation is not added.',
    `Solved to a relative residual of ${tolerance} (reached ${solved.relativeResidual.toExponential(1)} in ${solved.iterations} iterations).`,
  ]
  /** @type {string[]} */
  const warnings = []
  if (convection.length > 0) {
    const [lo, hi] = STILL_AIR_RANGE_W_PER_M2K
    if (usedDefault) {
      assumptions.push(`Convection coefficient ${DEFAULT_CONVECTION_W_PER_M2K} W/m²K, the still-air default (Incropera et al., Table 1.1: ${lo}–${hi} W/m²K for free convection in gases).`)
    }
    warnings.push(
      `The convection coefficient dominates the answer. This solve used ${[...new Set(coefficients)].join(' and ')} W/m²K${usedDefault ? ' (the still-air default)' : ''}; ` +
        `still air gives anything from ${lo} to ${hi} W/m²K depending on the part’s size, orientation and what stands next to it, and moving air or a fan gives far more. ` +
        'A part cooled mostly by the air rises in temperature about in proportion to 1 / h, so across that range the rise changes by a factor of about ' +
        `${hi / lo}. Re-solve with the coefficient of the real setting before trusting the margin.`,
    )
  }
  /** @type {string[]} */
  const notChecked = [
    'Radiation: a part at 60–100 °C in a room also loses heat by radiation, about 5–7 W/m²K more for a matte surface, which h above does not include.',
    'The surface area is stair-stepped, as cut: a slope exposes more cell face than the smooth surface, so a sloping surface convects somewhat more here than it would.',
    'Anisotropy: a printed part conducts less across its layers than along its beads.',
    'Infill and walls: the cells are solid plastic, so a part printed with infill conducts less than this says.',
    'Time: this is the steady state, not how long the part takes to get there.',
    'Contact resistance where the part meets the heater, the motor or the wall: the fixed temperature is taken at the face itself.',
  ]
  if (softening === null) {
    notChecked.unshift('The region above the softening temperature: no material id or softening temperature was given, so none is judged.')
  }

  return {
    ok: true,
    solver: 'voxel hex8 steady heat conduction',
    method:
      'Eight-node hexahedra on a voxel grid, one shared conduction matrix, consistent convection on the exposed faces, ' +
      'fixed temperatures eliminated, matrix-free Jacobi-preconditioned conjugate gradient; temperature at the nodes',
    source: SOURCE,
    material: { id: material.id, name: material.name, conductivityWPerMK: material.conductivityWPerMK },
    cellSizeMm,
    elementCount: elements,
    nodeCount,
    unknowns: size,
    result: {
      temperatureC,
      cellTemperatureC,
      peak,
      heat,
      fixed,
      softening,
      convectingAreaMm2: convectingFaces * faceArea,
      iterations: solved.iterations,
      relativeResidual: solved.relativeResidual,
    },
    assumptions,
    warnings,
    notChecked,
    notes,
  }
}

/**
 * The sentence for the first piece with nothing to fix its temperature, or `null` when all have.
 *
 * @param {VoxelGrid} grid
 * @param {{ count: number, ofNode: Int32Array }} pieces
 * @param {Uint8Array} anchored
 * @returns {string | null}
 */
function unanchoredPiece(grid, pieces, anchored) {
  for (let piece = 0; piece < pieces.count; piece++) {
    if (anchored[piece] === 1) continue
    const centre = [0, 0, 0]
    let cells = 0
    const at = new Float64Array(3)
    for (let e = 0; e < grid.elementCount; e++) {
      if (pieces.ofNode[grid.elementNodes[e * 8]] !== piece) continue
      cellCentreMm(grid, grid.elementCell[e], at)
      for (let d = 0; d < 3; d++) centre[d] += at[d]
      cells += 1
    }
    for (let d = 0; d < 3; d++) centre[d] /= cells
    const body =
      pieces.count > 1
        ? `The body is in ${pieces.count} pieces (cells joined by a shared node), and the piece of ${cells} cell${cells === 1 ? '' : 's'} around ${formatPoint(centre)}`
        : 'The body'
    return (
      `${body} has no fixed temperature and no convection, so nothing says what temperature it sits at: heat that goes in has nowhere to go ` +
      'and the answer is undefined. Hold a face at a temperature (a bed, a wall, a heat sink), or let the surface lose heat to the air (convection).'
    )
  }
  return null
}

/** @param {import('../linalg/pcg.js').PcgResult} solved @returns {string} */
function notConverged(solved) {
  if (solved.reason === 'not-positive-definite') {
    return 'The conduction system is not positive-definite: part of the body has nothing fixing its temperature. Check every piece has a fixed temperature or convection.'
  }
  if (solved.reason === 'not-finite') return 'The solve produced a number that is not finite; check the conductivity, the powers and the temperatures.'
  return (
    `The solve did not converge in ${solved.iterations} iterations (relative residual ${solved.relativeResidual.toExponential(1)}). ` +
    'A very long, thin part, or a conductivity far smaller than the convection beside it, converges slowly; use larger cells.'
  )
}

/**
 * @param {VoxelGrid} grid
 * @param {Float64Array} temperatureC
 * @param {1 | -1} sign 1 for the hottest node, −1 for the coolest.
 * @returns {TemperaturePeak}
 */
function peakOf(grid, temperatureC, sign) {
  let node = -1
  let value = 0
  for (let n = 0; n < temperatureC.length; n++) {
    if (node < 0 || sign * temperatureC[n] > sign * value) {
      value = temperatureC[n]
      node = n
    }
  }
  if (node < 0) return { valueC: 0, node: -1, atMm: null }
  const at = new Float64Array(3)
  nodePositionMm(grid, node, at)
  return { valueC: value, node, atMm: [at[0], at[1], at[2]] }
}

/**
 * @param {VoxelGrid} grid
 * @param {Float64Array} cellTemperatureC
 * @param {Figure} softening
 * @param {number} peakC The hottest node.
 * @returns {SofteningRegion}
 */
function softeningRegion(grid, cellTemperatureC, softening, peakC) {
  const cells = new Uint8Array(cellTemperatureC.length)
  let cellCount = 0
  let cellCountAtLowEnd = 0
  let cellCountAtHighEnd = 0
  for (let e = 0; e < cells.length; e++) {
    const t = cellTemperatureC[e]
    if (t >= softening.value) {
      cells[e] = 1
      cellCount += 1
    }
    if (t >= softening.min) cellCountAtLowEnd += 1
    if (t >= softening.max) cellCountAtHighEnd += 1
  }
  const cellVolume = grid.cellSizeMm ** 3
  return {
    temperatureC: softening,
    cells,
    cellCount,
    cellCountAtLowEnd,
    cellCountAtHighEnd,
    volumeMm3: cellCount * cellVolume,
    fractionOfBody: cells.length === 0 ? 0 : cellCount / cells.length,
    peakMarginC: softening.value - peakC,
  }
}

/**
 * The buffers of a solution's fields, for `postMessage(solution, transfer)`.
 *
 * @param {ThermalSolveResult} solution
 * @returns {ArrayBuffer[]} Empty for a refusal.
 */
export function thermalSolutionTransferables(solution) {
  if (!solution.ok) return []
  const r = solution.result
  const buffers = [r.temperatureC, r.cellTemperatureC].map((a) => /** @type {ArrayBuffer} */ (a.buffer))
  if (r.softening !== null) buffers.push(/** @type {ArrayBuffer} */ (r.softening.cells.buffer))
  return buffers
}

/** @typedef {'minusX' | 'plusX' | 'minusY' | 'plusY' | 'minusZ' | 'plusZ'} BlockFace */

/**
 * @typedef {object} ThermalBlockInput A rectangular block as plain data: how the validation corpus
 *   and the bench describe a reference case.
 * @property {Vec3} sizeMm The block spans 0 … sizeMm on each axis.
 * @property {number} cellSizeMm Must divide every side.
 * @property {ThermalMaterial} material
 * @property {{ face: BlockFace, temperatureC: number }[]} [fixed]
 * @property {{ face: BlockFace, powerW: number }[]} [heatInputs]
 * @property {{ face?: BlockFace, coefficientWPerM2K?: number, ambientC: number }[]} [convection] No `face`: the whole surface.
 * @property {number} [tolerance]
 */

/**
 * @typedef {ThermalSolution & { grid: VoxelGrid, result: ThermalResult & {
 *   faces: Record<string, { nodes: number, meanTemperatureC: number, heatIntoFixedW: number | null }> } }} ThermalBlockSolution
 */

const FACES = /** @type {const} */ ({ minusX: [0, 0], plusX: [0, 1], minusY: [1, 0], plusY: [1, 1], minusZ: [2, 0], plusZ: [2, 1] })

/**
 * Solve a rectangular block held, heated and cooled on whole faces: {@link solveThermal} on a grid
 * built here, plus each named face's mean temperature and, for a fixed face, the heat it takes up.
 *
 * @param {ThermalBlockInput} input
 * @param {ThermalOptions} [options] `tolerance` may also be given in `input`.
 * @returns {Promise<ThermalBlockSolution | ThermalRefusal>}
 */
export async function solveThermalBlock(input, options = {}) {
  const { sizeMm, cellSizeMm } = input ?? {}
  if (!Array.isArray(sizeMm) || sizeMm.length !== 3 || sizeMm.some((s) => !(isFinite_(s) && s > 0))) return refuse('The block needs three positive sides, mm.')
  if (!(isFinite_(cellSizeMm) && cellSizeMm > 0)) return refuse('The block needs a positive cell size, mm.')
  const dims = /** @type {Vec3} */ (sizeMm.map((s) => Math.round(s / cellSizeMm)))
  if (sizeMm.some((s, d) => dims[d] < 1 || Math.abs(dims[d] * cellSizeMm - s) > 1e-9 * s)) {
    return refuse(`The cell size ${cellSizeMm} mm must divide every side of the block (${sizeMm.join(' × ')} mm).`)
  }
  const [nx, ny, nz] = dims
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm, dims, occupancy: new Uint8Array(nx * ny * nz).fill(1) })
  /** @type {Map<string, Int32Array>} */
  const faceNodes = new Map()
  /** @param {BlockFace} face */
  const nodesOf = (face) => {
    const known = faceNodes.get(face)
    if (known) return known
    const plane = FACES[face]
    if (!plane) return null
    const [axis, end] = plane
    const index = end === 0 ? 0 : dims[axis]
    const px = nx + 1
    const py = ny + 1
    /** @type {number[]} */
    const found = []
    for (let n = 0; n < grid.nodeCount; n++) {
      const point = grid.latticeOfNode[n]
      const ijk = [point % px, Math.floor(point / px) % py, Math.floor(point / (px * py))]
      if (ijk[axis] === index) found.push(n)
    }
    const nodes = Int32Array.from(found)
    faceNodes.set(face, nodes)
    return nodes
  }
  const noFace = (/** @type {string} */ face) => refuse(`No block face named ${face}; the faces are ${Object.keys(FACES).join(', ')}.`)
  /** @type {FixedTemperatureInput[]} */
  const fixedTemperatures = []
  /** @type {string[]} */
  const fixedFaces = []
  for (const f of input.fixed ?? []) {
    const nodes = nodesOf(f.face)
    if (nodes === null) return noFace(f.face)
    fixedTemperatures.push({ nodes, temperatureC: f.temperatureC, label: f.face })
    fixedFaces.push(f.face)
  }
  /** @type {HeatInput[]} */
  const heatInputs = []
  for (const h of input.heatInputs ?? []) {
    const nodes = nodesOf(h.face)
    if (nodes === null) return noFace(h.face)
    heatInputs.push({ nodes, powerW: h.powerW, label: h.face })
  }
  /** @type {ConvectionInput[]} */
  const convection = []
  for (const c of input.convection ?? []) {
    if (c.face === undefined) {
      convection.push({ coefficientWPerM2K: c.coefficientWPerM2K, ambientC: c.ambientC })
      continue
    }
    const nodes = nodesOf(c.face)
    if (nodes === null) return noFace(c.face)
    convection.push({ nodes, coefficientWPerM2K: c.coefficientWPerM2K, ambientC: c.ambientC, label: c.face })
  }
  const solution = await solveThermal(
    { grid, material: input.material, fixedTemperatures, heatInputs, convection },
    { tolerance: input.tolerance, ...options },
  )
  if (!solution.ok) return solution
  /** @type {ThermalBlockSolution['result']['faces']} */
  const faces = {}
  for (const face of new Set([...fixedFaces, ...heatInputs.map((h) => h.label ?? ''), ...convection.map((c) => c.label ?? ''), 'minusX', 'plusX'])) {
    if (!face) continue
    const nodes = nodesOf(/** @type {BlockFace} */ (face))
    if (nodes === null) continue
    let sum = 0
    for (let i = 0; i < nodes.length; i++) sum += solution.result.temperatureC[nodes[i]] / nodes.length
    const fixedAt = fixedFaces.indexOf(face)
    faces[face] = { nodes: nodes.length, meanTemperatureC: sum, heatIntoFixedW: fixedAt < 0 ? null : solution.result.fixed[fixedAt].heatIntoW }
  }
  return { ...solution, grid, result: { ...solution.result, faces } }
}

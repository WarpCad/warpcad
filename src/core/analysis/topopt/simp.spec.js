// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'

import { createVoxelGrid } from '../mesh/grid.js'
import { enclosedHoles, top88 } from './__fixtures__/top88.js'
import { MIN_MEMBER_MM, openSolid, overhangViolations, unsupportedCells } from './filters.js'
import { MAX_CELLS, MAX_ITERATIONS, optimiseTopology, topologyTransferables } from './simp.js'

// Tens of inner solves each: the textbook cases take seconds to tens of seconds (TODO/testing-004).
vi.setConfig({ testTimeout: 300_000 })

/** @typedef {import('./simp.js').TopologyProblem} TopologyProblem */
/** @typedef {import('./simp.js').TopologyOptions} TopologyOptions */
/** @typedef {[number, number, number]} Vec3 */

const UNIT = { modulusMpa: 1, poissonRatio: 0.3 }

/**
 * A one-cell-thick slab standing in for a 2D plane-stress problem: x right, y up, the thickness
 * along z. The z = 0 face is held in z, which stops the slab's out-of-plane motions and leaves its
 * thickness free to change (plane stress).
 *
 * @param {number} nx
 * @param {number} ny
 * @param {number} [cellSizeMm]
 */
function slab(nx, ny, cellSizeMm = 1) {
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm, dims: [nx, ny, 1], occupancy: new Uint8Array(nx * ny).fill(1) })
  /** @param {number} i @param {number} j @param {number} k */
  const node = (i, j, k) => grid.nodeOfLattice[i + (nx + 1) * (j + (ny + 1) * k)]
  /** @param {(i: number, j: number, k: number) => boolean} keep */
  const nodes = (keep) => {
    /** @type {number[]} */
    const found = []
    for (let k = 0; k <= 1; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (keep(i, j, k)) found.push(node(i, j, k))
    return Int32Array.from(found)
  }
  return { grid, node, nodes }
}

/**
 * Half an MBB beam (the bridge: a simply supported beam loaded at mid-span, cut on its symmetry
 * line), as `top88` poses it.
 *
 * @param {number} nx
 * @param {number} ny
 * @param {number} volumeFraction
 * @returns {TopologyProblem}
 */
function mbb(nx, ny, volumeFraction) {
  const { grid, nodes } = slab(nx, ny)
  return {
    grid,
    material: UNIT,
    volumeFraction,
    maxOverhangDeg: null,
    loads: [{ nodes: nodes((i, j) => i === 0 && j === ny), forceN: [0, -1, 0], label: 'mid-span' }],
    supports: [
      { nodes: nodes((i) => i === 0), fix: ['x'], label: 'symmetry' },
      { nodes: nodes((i, j) => i === nx && j === 0), fix: ['y'], label: 'roller' },
      { nodes: nodes((i, j, k) => k === 0), fix: ['z'], label: 'plane stress' },
    ],
  }
}

/**
 * The short cantilever of top88 §5.1: the left edge clamped, a load down at the bottom right.
 *
 * @param {number} nx
 * @param {number} ny
 * @param {number} volumeFraction
 * @param {number} [cellSizeMm]
 * @returns {TopologyProblem}
 */
function cantilever(nx, ny, volumeFraction, cellSizeMm = 1) {
  const { grid, nodes } = slab(nx, ny, cellSizeMm)
  return {
    grid,
    material: UNIT,
    volumeFraction,
    maxOverhangDeg: null,
    loads: [{ nodes: nodes((i, j) => i === nx && j === 0), forceN: [0, -1, 0], label: 'tip' }],
    supports: [
      { nodes: nodes((i) => i === 0), fix: ['x', 'y'], label: 'wall' },
      { nodes: nodes((i, j, k) => k === 0), fix: ['z'], label: 'plane stress' },
    ],
  }
}

/** The textbook options: top88's p = 3, its filter radius and stopping rule, its void stiffness. */
const TEXTBOOK = /** @type {TopologyOptions} */ ({ penalty: 3, changeTolerance: 0.01, maxIterations: MAX_ITERATIONS, minStiffnessRatio: 1e-9 })

/**
 * @param {Float64Array} density One a cell of an nx × ny × 1 slab, cell order.
 * @param {number} nx
 * @param {number} ny
 */
function slabHoles(density, nx, ny) {
  return enclosedHoles((ex, ey) => density[ex + nx * (ny - 1 - ey)], nx, ny)
}

/**
 * @param {Promise<import('./simp.js').TopologyOutcome>} pending
 * @returns {Promise<import('./simp.js').TopologySolution>}
 */
async function solved(pending) {
  const outcome = await pending
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome
}

describe('optimiseTopology: textbook cases against top88 (Andreassen et al. 2011)', () => {
  it('the reference port reproduces the paper’s published MBB compliance, 233.71 (Fig. 3)', () => {
    const reference = top88({ nelx: 60, nely: 20, volfrac: 0.5, rmin: 2.4, problem: 'mbb' })
    expect(Math.abs(reference.c - 233.71) / 233.71).toBeLessThan(0.001)
  })

  it('bridge (half MBB beam, 60 × 20, V = 0.5, rmin 2.4): same hole count, compliance within 10 %', async () => {
    const reference = top88({ nelx: 60, nely: 20, volfrac: 0.5, rmin: 2.4, problem: 'mbb' })
    const referenceHoles = enclosedHoles((ex, ey) => reference.xPhys[ex * 20 + ey], 60, 20)
    const result = await solved(optimiseTopology(mbb(60, 20, 0.5), { ...TEXTBOOK, filterRadiusCells: 2.4 }))
    expect(slabHoles(result.density, 60, 20)).toBe(referenceHoles)
    expect(Math.abs(result.compliance - 233.71) / 233.71).toBeLessThan(0.1)
    expect(result.volumeFraction).toBeCloseTo(0.5, 2)
  })

  it('cantilever (§5.1, 40 × 20, V = 0.4, rmin 1.6): same hole count, compliance within 10 % of the port', async () => {
    const reference = top88({ nelx: 40, nely: 20, volfrac: 0.4, rmin: 1.6, problem: 'cantilever' })
    const referenceHoles = enclosedHoles((ex, ey) => reference.xPhys[ex * 20 + ey], 40, 20)
    const result = await solved(optimiseTopology(cantilever(40, 20, 0.4), { ...TEXTBOOK, filterRadiusCells: 1.6 }))
    expect(slabHoles(result.density, 40, 20)).toBe(referenceHoles)
    expect(Math.abs(result.compliance - reference.c) / reference.c).toBeLessThan(0.1)
    expect(result.volumeFraction).toBeCloseTo(0.4, 2)
  })
})

describe('optimiseTopology: what it hands back', () => {
  it('says plainly that the result is a mesh, not editable features, and gives a watertight surface', async () => {
    const result = await solved(optimiseTopology(cantilever(16, 8, 0.5), { maxIterations: 30 }))
    expect(result.kind).toBe('mesh')
    expect(result.editable).toBe(false)
    expect(result.asMesh).toMatch(/mesh/i)
    expect(result.asMesh).toMatch(/not editable features/i)
    expect(result.surface).not.toBeNull()
    expect(result.surface?.openEdges).toBe(0)
    expect(result.surface?.triangleCount).toBeGreaterThan(0)
    // Lighter is more flexible: the full block is the stiffest shape there is.
    expect(result.solidCompliance).toBeLessThan(result.compliance)
    expect(result.printedCompliance).toBeGreaterThan(0)
    expect(result.history.length).toBe(result.iterations)
    expect(result.density.length).toBe(result.solid.length)
  })

  it('lists its typed arrays for a transfer out of a worker', async () => {
    const result = await optimiseTopology(cantilever(8, 4, 0.5), { maxIterations: 3 })
    const buffers = topologyTransferables(result)
    expect(buffers.length).toBeGreaterThanOrEqual(3)
    for (const buffer of buffers) expect(buffer).toBeInstanceOf(ArrayBuffer)
    expect(topologyTransferables({ ok: false, reason: 'no' })).toEqual([])
  })
})

describe('optimiseTopology: printability', () => {
  it('with the overhang filter on, no surface overhangs the limit by more than one cell', async () => {
    // The cantilever printed standing up: the build direction is the slab's +y, the wall's foot on the plate.
    const problem = cantilever(30, 15, 0.4)
    const result = await solved(optimiseTopology({ ...problem, buildDirection: [0, 1, 0], maxOverhangDeg: 45 }, { maxIterations: 120 }))
    const exempt = new Uint8Array(result.solid.length)
    for (let e = 0; e < result.passive.length; e++) if (result.passive[e] === 1) exempt[problem.grid.elementCell[e]] = 1
    const violations = overhangViolations(
      { occupancy: result.solid, dims: problem.grid.dims },
      { buildDirection: [0, 1, 0], maxOverhangDeg: 45, toleranceCells: 1, exempt },
    )
    expect(violations.count).toBe(0)
    expect(result.overhang?.maxOverhangDeg).toBe(45)
  })

  it('keeps every member at least the minimum wall across (1.2 mm = 3 cells of 0.4 mm)', async () => {
    const problem = cantilever(36, 18, 0.4, 0.4)
    const result = await solved(optimiseTopology(problem, { maxIterations: 80 }))
    expect(result.minMemberMm).toBe(MIN_MEMBER_MM)
    expect(result.filterRadiusCells * 0.4).toBeGreaterThanOrEqual(MIN_MEMBER_MM)
    const opened = openSolid({ occupancy: result.solid, dims: problem.grid.dims }, 3)
    for (let e = 0; e < problem.grid.elementCount; e++) {
      const cell = problem.grid.elementCell[e]
      if (result.passive[e] === 0) expect(opened[cell]).toBe(result.solid[cell])
    }
  })

  it('raises a minimum member below the printing default to it, and says so', async () => {
    const result = await solved(optimiseTopology({ ...cantilever(8, 4, 0.5), minMemberMm: 0.4 }, { maxIterations: 3 }))
    expect(result.minMemberMm).toBe(MIN_MEMBER_MM)
    expect(result.notes.join(' ')).toMatch(/minimum/i)
  })
})

/**
 * A body of 2 mm cells drawn as boxes of cells, each `[from, to)`, held and loaded on whole faces; the held one is kept.
 *
 * @param {[Vec3, Vec3][]} boxes
 * @param {(at: Vec3) => boolean} heldAt In cells, of a node.
 * @param {((at: Vec3) => boolean)[]} loadedAt
 * @param {Vec3} buildDirection
 * @returns {TopologyProblem}
 */
function body(boxes, heldAt, loadedAt, buildDirection) {
  const dims = /** @type {Vec3} */ ([0, 1, 2].map((axis) => Math.max(...boxes.map(([, to]) => to[axis]))))
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (const [from, to] of boxes) for (let k = from[2]; k < to[2]; k++) for (let j = from[1]; j < to[1]; j++) for (let i = from[0]; i < to[0]; i++) occupancy[i + dims[0] * (j + dims[1] * k)] = 1
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 2, dims, occupancy })
  /** @param {(at: Vec3) => boolean} at */
  const nodes = (at) => {
    /** @type {number[]} */
    const found = []
    for (let k = 0; k <= dims[2]; k++) {
      for (let j = 0; j <= dims[1]; j++) {
        for (let i = 0; i <= dims[0]; i++) {
          const node = grid.nodeOfLattice[i + (dims[0] + 1) * (j + (dims[1] + 1) * k)]
          if (node >= 0 && at([i, j, k])) found.push(node)
        }
      }
    }
    return Int32Array.from(found)
  }
  const held = new Set(nodes(heldAt))
  const kept = Uint8Array.from({ length: grid.elementCount }, (_, e) => (grid.elementNodes.subarray(8 * e, 8 * e + 8).some((node) => held.has(node)) ? 1 : 0))
  return { grid, kept, material: { id: 'pla' }, volumeFraction: 0.5, buildDirection, supports: [{ nodes: nodes(heldAt) }], loads: loadedAt.map((at) => ({ nodes: nodes(at), forceN: [0, 0, -10] })) }
}
/** A plate with an arm out from its top, as the finding's `gallows`: held at the plate's back, loaded at the arm's end. @param {Vec3} up */
const gallows = (up) => body([[[0, 0, 0], [3, 8, 14]], [[3, 0, 11], [16, 8, 14]]], ([i]) => i === 0, [([i]) => i === 16], up)

describe('optimiseTopology: a part that cannot be printed that way up (TODO/FIND-core-174)', () => {
  it('refuses an arm that hangs over nothing, says why, and names the faces it does print on', async () => {
    const outcome = await optimiseTopology(gallows([0, 0, 1]), { maxIterations: 10 })
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toBe(
      'Printed on its \u2212Z face, the part needs support. However much of it is kept, no shape cut from it joins its held, loaded and kept faces without leaning more than 45° from upright. ' +
        'Print it on its \u2212X, \u2212Y, +Y or +Z face instead.',
    )
  })

  for (const [face, up] of /** @type {[string, Vec3][]} */ ([['\u2212X', [1, 0, 0]], ['\u2212Y', [0, 1, 0]], ['+Y', [0, -1, 0]], ['+Z', [0, 0, -1]]])) {
    it(`and on its ${face} face, which it names, the same part is lightened with nothing over the limit`, async () => {
      const result = await solved(optimiseTopology(gallows(up), { maxIterations: 40 }))
      expect(result.overhang?.violations).toBe(0)
    })
  }

  it('says so when more is kept too, and not with the overhang filter off', async () => {
    const most = await optimiseTopology({ ...gallows([0, 0, 1]), volumeFraction: 0.6 }, { maxIterations: 10 })
    expect(most.ok ? '' : most.reason).toMatch(/needs support/)
    await solved(optimiseTopology({ ...gallows([0, 0, 1]), maxOverhangDeg: null }, { maxIterations: 40 }))
  })

  it('does not offer a face on which a held or loaded face would hang, though a kept cell counts as printed', async () => {
    // A post on a base, the finding's `post`: on ±Y and +Z the optimiser finds a shape, with the post's end or the base's rim over nothing.
    const post = body([[[0, 0, 0], [16, 10, 3]], [[5, 3, 3], [9, 7, 14]]], ([, , k]) => k === 0, [([, , k]) => k === 14], [1, 0, 0])
    const outcome = await optimiseTopology(post, { maxIterations: 4 })
    expect(outcome.ok ? '' : outcome.reason).toMatch(/needs support\..* Print it on its \u2212Z face instead\.$/)
  })

  it('with no face that works, says to hold or load it elsewhere, which does', async () => {
    // An arm out of either side of a tall plate, held at the plate's foot: something hangs whichever way it lies.
    /** @type {[Vec3, Vec3][]} */
    const cross = [[[8, 0, 0], [10, 14, 16]], [[0, 6, 7], [8, 8, 9]], [[10, 6, 7], [18, 8, 9]]]
    const ends = [(/** @type {Vec3} */ [i]) => i === 0, (/** @type {Vec3} */ [i]) => i === 18]
    const outcome = await optimiseTopology(body(cross, ([, , k]) => k === 0, ends, [0, 0, 1]), { maxIterations: 4 })
    expect(outcome.ok ? '' : outcome.reason).toMatch(/from upright\. No other face on the bed avoids that: hold or load it on a different face\.$/)
    await solved(optimiseTopology(body(cross, ends[0], [ends[1]], [1, 0, 0]), { maxIterations: 40 }))
  })
})

describe('optimiseTopology: support under the held, loaded and kept faces (TODO/FIND-core-197)', () => {
  it('a kept face over nothing on one bed: how much, that the part as it is needs it too, and the beds it stands on', async () => {
    // On its +X face the arm's end is on the bed, and the plate held at its back lies across the top.
    const result = await solved(optimiseTopology(gallows([-1, 0, 0]), { maxIterations: 40 }))
    // The plate's back is 14 rows of 8 cells, two layers over the arm: the arm is under 3 rows, and a 45° fan reaches 2 or 3 more.
    expect(result.support?.cells).toBeGreaterThanOrEqual(8 * 8)
    expect(result.support?.cells).toBeLessThanOrEqual(9 * 8)
    expect(result.support?.areaMm2).toBe(/** @type {any} */ (result.support).cells * 4)
    expect(result.support?.line).toMatch(
      /^Printed on its \+X face, the part needs support: about 2[5-9]0 mm² under its held, loaded and kept faces has nothing to print on\. The part as it is would need support that way up too\. Those faces need none with its \u2212Y, \+Y or \+Z face on the bed\.$/,
    )
    expect(result.overhang?.violations).toBe(0)
  })

  for (const [face, up] of /** @type {[string, Vec3][]} */ ([['\u2212Y', [0, 1, 0]], ['+Y', [0, -1, 0]], ['+Z', [0, 0, -1]]])) {
    it(`and on its ${face} face, which it names, there is nothing to say`, async () => {
      const result = await solved(optimiseTopology(gallows(up), { maxIterations: 40 }))
      expect(result.support).toBeNull()
    })
  }

  it('a face the lightening hollowed out from under: says that, not that the part needed support before', async () => {
    // A solid tower of 24 mm, held at its foot and loaded on its whole top: what is left is thinner than the top is wide.
    const tower = body([[[0, 0, 0], [12, 12, 14]]], ([, , k]) => k === 0, [([, , k]) => k === 14], [0, 0, 1])
    const result = await solved(optimiseTopology({ ...tower, volumeFraction: 0.35 }, { maxIterations: 40 }))
    expect(result.support?.line).toMatch(/^Printed on its \u2212Z face, the part needs support: about [\d,]+ mm² .* The lightening took away what was under them\./)
    expect(result.support?.line).not.toMatch(/as it is/)
  })

  it('counts them when every cell is kept too, and nothing is taken away', async () => {
    const whole = gallows([-1, 0, 0])
    const result = await solved(optimiseTopology({ ...whole, kept: new Uint8Array(whole.grid.elementCount).fill(1) }))
    expect(result.support?.line).toMatch(/would need support that way up too/)
  })

  it('says nothing with the overhang filter off', async () => {
    const result = await solved(optimiseTopology({ ...gallows([-1, 0, 0]), maxOverhangDeg: null }, { maxIterations: 10 }))
    expect(result.support).toBeNull()
  })

  it('assumes, in words, how wide a gap the printer bridges, and only when overhangs are looked at', async () => {
    const said = /10 mm or less, held at both ends, is taken as one the printer bridges/
    expect((await solved(optimiseTopology(gallows([0, 0, -1]), { maxIterations: 10 }))).assumptions.join(' ')).toMatch(said)
    expect((await solved(optimiseTopology({ ...gallows([0, 0, -1]), maxOverhangDeg: null }, { maxIterations: 10 }))).assumptions.join(' ')).not.toMatch(said)
  })
})

describe('optimiseTopology: more kept than prints that way up (TODO/FIND-core-198)', () => {
  /** A shelf half way up a wall, held at the wall's back and loaded at the shelf's end. @param {Vec3} up @param {number} volumeFraction */
  const shelf = (up, volumeFraction) => ({ ...body([[[0, 0, 0], [3, 8, 14]], [[3, 0, 6], [13, 8, 9]]], ([i]) => i === 0, [([i]) => i === 13], up), volumeFraction })
  /** Every cell of the result that needs support, whoever put it there. @param {TopologyProblem} problem @param {any} result */
  const needing = ({ grid, buildDirection }, result) =>
    unsupportedCells({ occupancy: result.solid, dims: grid.dims }, { buildDirection: /** @type {Vec3} */ (buildDirection), maxOverhangDeg: 45, bridgeCells: 5 }).reduce((sum, flag) => sum + flag, 0)
  const run = { maxIterations: 40 }

  it('says how much has nothing to print on, all of it counted, how much can be kept, and the beds that take it', async () => {
    // On its +X face the shelf's end is on the bed and the wall lies across the top, reaching out over nothing at both ends.
    const problem = shelf([-1, 0, 0], 0.8)
    const result = await solved(optimiseTopology(problem, run))
    expect(result.overhang?.violations).toBeGreaterThan(0)
    expect(result.support?.areaMm2).toBe(needing(problem, result) * 4)
    expect(result.support?.line).toMatch(
      /^Printed on its \+X face, the part needs support: about \d+ mm² has nothing to print on(, .* its held, loaded and kept faces)?\. Up to about \d\d % can be kept that way up with no support, except under (its held, loaded and kept|those) faces\. With its −Y or \+Y face on the bed, 80 % can be kept with no support\.$/,
    )
  })

  it('and what it says to keep has no more under it than the faces that stay', async () => {
    const said = await solved(optimiseTopology(shelf([-1, 0, 0], 0.8), run))
    const percent = Number(said.support?.line.match(/Up to about (\d+) % can be kept/)?.[1])
    const problem = shelf([-1, 0, 0], percent / 100)
    const result = await solved(optimiseTopology(problem, run))
    expect(result.overhang?.violations).toBe(0)
    expect(needing(problem, result)).toBe(result.support?.cells ?? 0)
    // The sentence of `core-197`, word for word.
    expect(result.support?.line).toMatch(/ mm² under its held, loaded and kept faces has nothing to print on\. The part as it is would need support that way up too\. Those faces need none with its /)
  })

  for (const [face, up] of /** @type {[string, Vec3][]} */ ([['−Y', [0, 1, 0]], ['+Y', [0, -1, 0]]])) {
    it(`and on its ${face} face, which it names, as much is kept and nothing needs support`, async () => {
      const problem = shelf(up, 0.8)
      const result = await solved(optimiseTopology(problem, run))
      expect(result.support).toBeNull()
      expect(needing(problem, result)).toBe(0)
      expect(result.solidFraction).toBeCloseTo(0.8, 2)
    })
  }

  it('says it of a target of everything too', async () => {
    const problem = shelf([-1, 0, 0], 1)
    const result = await solved(optimiseTopology(problem))
    expect(result.support?.areaMm2).toBe(needing(problem, result) * 4)
    expect(result.support?.line).toMatch(/has nothing to print on\. Up to about \d\d % can be kept that way up with no support, except under its held, loaded and kept faces\./)
  })

  it('does not say to keep less where keeping less is refused', async () => {
    // An L lying flat, stood on its short side: its far leg hangs beside the leg that is held, whatever is kept.
    const ell = { ...body([[[0, 0, 0], [14, 4, 3]], [[11, 4, 0], [14, 16, 3]]], ([i]) => i === 0, [([, j]) => j === 16], [1, 0, 0]), volumeFraction: 0.8 }
    const result = await solved(optimiseTopology(ell, run))
    expect(result.support?.areaMm2).toBe(needing(ell, result) * 4)
    expect(result.support?.areaMm2).toBeGreaterThan(/** @type {any} */ (result.support).cells * 4)
    expect(result.support?.line).toMatch(
      /^Printed on its −X face, the part needs support: about \d+ mm² has nothing to print on, \d+ mm² of it under its held, loaded and kept faces\. That much of it cannot be kept that way up with no support\. With its .* face on the bed, 80 % can be kept with no support\.$/,
    )
    expect((await optimiseTopology({ ...ell, volumeFraction: 0.6 }, run)).ok).toBe(false)
  })

  it('a cell that lost what it stood on to the thinnest member: counted, with no share or bed to put it right', async () => {
    // A solid block, which prints whole on any bed, with members of at least 6 mm left of it.
    const block = { ...body([[[0, 0, 0], [10, 6, 10]]], ([, , k]) => k === 0, [([, , k]) => k === 10], [1, 0, 0]), volumeFraction: 0.55, minMemberMm: 6 }
    const result = await solved(optimiseTopology(block, run))
    expect(needing(block, result)).toBeGreaterThan(0)
    expect(result.support?.areaMm2).toBe(needing(block, result) * 4)
    expect(result.support?.line).toMatch(/^Printed on its −X face, the part needs support: about \d+ mm² has nothing to print on\. The lightening took away what was under it\.$/)
  })
})

describe('optimiseTopology: degenerate cases', () => {
  it('refuses a target fraction of 0, above 1, or not a number', async () => {
    for (const volumeFraction of [0, -0.1, 1.5, Number.NaN]) {
      const outcome = await optimiseTopology({ ...cantilever(6, 3, 0.5), volumeFraction })
      expect(outcome.ok).toBe(false)
      if (!outcome.ok) expect(outcome.reason).toMatch(/fraction/i)
    }
  })

  it('answers a target of 1 with the whole design volume, unoptimised, and says so', async () => {
    const problem = cantilever(6, 3, 1)
    const result = await solved(optimiseTopology(problem))
    expect(result.iterations).toBe(0)
    for (const v of result.density) expect(v).toBe(1)
    expect(result.solidFraction).toBe(1)
    expect(result.notes.join(' ')).toMatch(/whole design volume/i)
    expect(result.surface?.openEdges).toBe(0)
  })

  it('answers a kept region that is the whole volume with the whole volume: nothing to remove', async () => {
    const problem = cantilever(6, 3, 0.3)
    const result = await solved(optimiseTopology({ ...problem, kept: new Uint8Array(problem.grid.elementCount).fill(1) }))
    expect(result.iterations).toBe(0)
    expect(result.solidFraction).toBe(1)
    expect(result.notes.join(' ')).toMatch(/nothing to remove/i)
  })

  it('refuses kept regions that already exceed the target', async () => {
    const problem = cantilever(10, 4, 0.3)
    const kept = new Uint8Array(problem.grid.elementCount)
    kept.fill(1, 0, 20) // half the cells
    const outcome = await optimiseTopology({ ...problem, kept })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toMatch(/kept/i)
  })

  it('keeps the cells under a load solid, so a load never ends on removed material', async () => {
    // A second, smaller load on the top edge at mid-span, where the material starts no denser than
    // anywhere else. (Coarser grids at lower fractions make members a cell wide, which the
    // face-connected rule then splits at their corners: a refusal, not this case.)
    const problem = cantilever(24, 12, 0.5)
    const { nodes } = slab(24, 12)
    problem.loads.push({ nodes: nodes((i, j) => i === 12 && j === 12), forceN: [0, -0.3, 0], label: 'mid-span top' })
    const result = await solved(optimiseTopology(problem, { maxIterations: 60 }))
    for (const i of [11, 12]) expect(result.solid[i + 24 * 11]).toBe(1)
    expect(result.notes.join(' ')).toMatch(/under the loads? (were|was) kept solid/i)
  })

  it('rejects a result in more than one piece', async () => {
    // Two brackets in one block: each half held at its own end and loaded near it, nothing between.
    const { grid, nodes } = slab(30, 6)
    const outcome = await optimiseTopology(
      {
        grid,
        material: UNIT,
        volumeFraction: 0.15,
        maxOverhangDeg: null,
        loads: [
          { nodes: nodes((i, j) => i === 5 && j === 0), forceN: [0, -1, 0], label: 'left' },
          { nodes: nodes((i, j) => i === 25 && j === 0), forceN: [0, -1, 0], label: 'right' },
        ],
        supports: [
          { nodes: nodes((i) => i === 0), fix: ['x', 'y'], label: 'left wall' },
          { nodes: nodes((i) => i === 30), fix: ['x', 'y'], label: 'right wall' },
          { nodes: nodes((i, j, k) => k === 0), fix: ['z'], label: 'plane stress' },
        ],
      },
      { maxIterations: 60 },
    )
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toMatch(/pieces/i)
  })

  it('refuses a problem with no load, passing core-141’s refusal of an unheld body through', async () => {
    const problem = cantilever(6, 3, 0.5)
    const noLoad = await optimiseTopology({ ...problem, loads: [] })
    expect(noLoad.ok).toBe(false)
    if (!noLoad.ok) expect(noLoad.reason).toMatch(/load/i)
    const unheld = await optimiseTopology({ ...problem, supports: [] })
    expect(unheld.ok).toBe(false)
    if (!unheld.ok) expect(unheld.reason).toMatch(/support|held/i)
  })

  it('refuses a tilted build direction while the overhang filter is on', async () => {
    const outcome = await optimiseTopology({ ...cantilever(6, 3, 0.5), buildDirection: [0, 1, 1], maxOverhangDeg: 45 })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toMatch(/build direction/i)
  })
})

describe('optimiseTopology: caps, progress and cancel', () => {
  it('refuses a design volume over the cell cap before any solve', async () => {
    const n = MAX_CELLS + 1
    const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [n, 1, 1], occupancy: new Uint8Array(n).fill(1) })
    const outcome = await optimiseTopology({ grid, material: UNIT, volumeFraction: 0.5, loads: [], supports: [] })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toMatch(/cells/i)
  })

  it('stops at the iteration cap and says it did not converge', async () => {
    // A stubby cantilever: its layout is one connected part even three iterations in.
    const result = await solved(optimiseTopology(cantilever(8, 4, 0.5), { maxIterations: 3, changeTolerance: 0 }))
    expect(result.iterations).toBe(3)
    expect(result.converged).toBe(false)
    expect(result.notes.join(' ')).toMatch(/iteration/i)
  })

  it('holds an asked-for iteration count to the hard cap', async () => {
    const result = await solved(optimiseTopology(cantilever(8, 4, 0.5), { maxIterations: 10 * MAX_ITERATIONS }))
    expect(result.maxIterations).toBe(MAX_ITERATIONS)
    expect(result.iterations).toBeLessThanOrEqual(MAX_ITERATIONS)
    expect(result.notes.join(' ')).toMatch(new RegExp(`cap of ${MAX_ITERATIONS}`))
  })

  it('reports progress that never goes backwards and ends at 1', async () => {
    /** @type {number[]} */
    const seen = []
    await solved(optimiseTopology(cantilever(8, 4, 0.5), { maxIterations: 8, onProgress: (fraction) => seen.push(fraction) }))
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(seen.at(-1)).toBe(1)
  })

  it('answers cancelled when aborted before it starts', async () => {
    const controller = new AbortController()
    controller.abort()
    const outcome = await optimiseTopology(cantilever(8, 4, 0.5), { signal: controller.signal })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.cancelled).toBe(true)
  })

  it('stops between iterations when aborted mid-run, without running the rest', async () => {
    const controller = new AbortController()
    let iterationsSeen = 0
    const outcome = await optimiseTopology(cantilever(16, 8, 0.5), {
      maxIterations: 200,
      changeTolerance: 0,
      signal: controller.signal,
      onProgress: (_fraction, detail) => {
        if (detail.phase === 'iterate') iterationsSeen = Math.max(iterationsSeen, detail.iteration ?? 0)
        if (iterationsSeen >= 2) controller.abort()
      },
    })
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.cancelled).toBe(true)
    expect(iterationsSeen).toBeLessThan(5)
  })
})

describe('optimiseTopology: the size of the load changes the figures, never the layout (TODO/FIND-core-167)', () => {
  /** @typedef {(k: number) => Vec3[]} Forces One force for the tip and one for the top corner, `k` times as large. */
  /** Its free end kept, so two loads there are on one piece. @param {Forces} forces @param {number} k */
  const outcomeOf = (forces, k) => {
    const { grid, nodes } = slab(20, 10)
    const at = [nodes((i, j) => i === 20 && j === 0), nodes((i, j) => i === 20 && j === 10)]
    const kept = Uint8Array.from(grid.elementCell, (cell) => (cell % 20 === 19 ? 1 : 0))
    const problem = { ...cantilever(20, 10, 0.5), grid, kept, loads: forces(k).map((forceN, i) => ({ nodes: at[i], forceN })) }
    return optimiseTopology(problem, { maxIterations: 25 })
  }
  /** @param {Forces} forces @param {number} k */
  const run = (forces, k) => solved(outcomeOf(forces, k))
  /** @type {[string, Forces, number[]][]} */
  const cases = [
    ['one load', (k) => [[0, -k, 0]], [100, 222, 222.411, 1e-6, 1e9]],
    ['one load askew', (k) => [[0.6 * k, -0.7 * k, 0]], [100, 222.411]],
    ['two loads of different size', (k) => [[0, -k, 0], [0.3 * k, 0.1 * k, 0]], [100, 222.411]],
    ['two opposite loads', (k) => [[0, -k, 0], [0, 0.4 * k, 0]], [100, 222.411]],
  ]
  for (const [what, forces, sizes] of cases) {
    it(`${what}: the same densities to the last bit, and the compliance as the load squared`, async () => {
      const one = await run(forces, 1)
      for (const k of sizes) {
        const scaled = await run(forces, k)
        expect(scaled.density, `${k} N`).toEqual(one.density)
        expect(scaled.solid, `${k} N`).toEqual(one.solid)
        expect(scaled.iterations).toBe(one.iterations)
        for (const figure of /** @type {const} */ (['compliance', 'solidCompliance', 'printedCompliance'])) {
          expect(scaled[figure] / k ** 2 / one[figure], `${figure} at ${k} N`).toBeCloseTo(1, 9)
        }
        scaled.history.forEach((c, i) => expect(c / k ** 2 / one.history[i]).toBeCloseTo(1, 9))
      }
    })
  }

  it('two loads that cancel, which need no support, are refused the same way at any size', async () => {
    const reasons = []
    for (const k of [1, 100, 222.411]) reasons.push(await outcomeOf((n) => [[0, -n, 0], [0, n, 0]], k))
    expect(reasons[0]).toMatchObject({ ok: false, reason: expect.stringMatching(/cannot carry the loads as printed/) })
    expect(reasons[1]).toEqual(reasons[0])
    expect(reasons[2]).toEqual(reasons[0])
  })

  it('the progress gives the compliance at the load asked for', async () => {
    /** @type {number[]} */
    const heard = []
    const result = await solved(
      optimiseTopology({ ...cantilever(8, 4, 0.5), loads: cantilever(8, 4, 0.5).loads.map((l) => ({ ...l, forceN: /** @type {Vec3} */ ([0, -30, 0]) })) }, {
        maxIterations: 4,
        onProgress: (_, detail) => detail.phase === 'iterate' && heard.push(/** @type {number} */ (detail.compliance)),
      }),
    )
    expect(heard).toEqual(Array.from(result.history))
  })

  it('a force that is not a number is still refused by name', async () => {
    const problem = cantilever(6, 3, 0.5)
    for (const bad of [NaN, Infinity]) {
      const outcome = await optimiseTopology({ ...problem, loads: [...problem.loads, { ...problem.loads[0], label: 'second', forceN: [0, bad, 0] }] })
      expect(outcome).toMatchObject({ ok: false, reason: expect.stringMatching(/second.*three finite numbers/) })
    }
  })
})

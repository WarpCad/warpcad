// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { solveFrame as solveTyped } from './solve.js'

/** The specs pass plain literals, and malformed models on purpose, so the call is loosely typed here. */
const solveFrame = /** @type {(model: any) => ReturnType<typeof solveTyped>} */ (solveTyped)

/**
 * The frame solver (`TODO/FIND-core-138`) against textbook cases, at 0.1 % unless stated. Every
 * expected value is the closed form written out here, never a figure read off the solver.
 * Sources: Gere & Goodno, Mechanics of Materials, 8th ed. (Cengage, 2013), appendix H (beam
 * deflections and the propped cantilever, table H-1 and H-2 cases); Hibbeler, Structural Analysis,
 * 8th ed. (Pearson, 2012), ch. 11 (slope-deflection, the fixed-base portal frame under sway) and
 * ch. 9 (virtual work for trusses). Units N, mm, MPa; Z up.
 */

const E = 3300
const NU = 0.35
const G = E / (2 * (1 + NU))
const PLA = { modulusMPa: E, poissonRatio: NU }

/** b = 10 mm across (local y), h = 20 mm deep (local z): I_y = b·h³/12, I_z = h·b³/12. */
const BAR = { shape: 'rectangle', widthMm: 10, depthMm: 20 }
const BAR_IY = (10 * 20 ** 3) / 12
const BAR_IZ = (20 * 10 ** 3) / 12
const ROUND = { shape: 'circle', diameterMm: 20 }
const ROUND_A = (Math.PI * 20 ** 2) / 4
const ROUND_I = (Math.PI * 20 ** 4) / 64
const ROUND_J = (Math.PI * 20 ** 4) / 32

/** The relative error of `actual` against `expected`. @param {number} actual @param {number} expected */
const rel = (actual, expected) => Math.abs(actual - expected) / Math.abs(expected)

/** @param {any} out */
function ok(out) {
  if (!out.ok) throw new Error(`refused: ${out.reason}`)
  return out.result
}

/**
 * Nodes along X at the given positions, joined in order by members of one section.
 * @param {number[]} xs
 * @param {object} section
 */
function line(xs, section = BAR) {
  const ids = xs.map((_, i) => `N${i}`)
  return {
    nodes: xs.map((x, i) => ({ id: ids[i], positionMm: [x, 0, 0] })),
    members: ids.slice(1).map((id, i) => ({ id: `M${i}`, start: ids[i], end: id, section, material: PLA })),
  }
}

/**
 * Σ reactions + Σ loads, forces and moments about the origin: zero in equilibrium.
 * @param {any} model @param {any} result
 */
function imbalance(model, result) {
  const pos = Object.fromEntries(model.nodes.map((/** @type {any} */ n) => [n.id, n.positionMm]))
  const f = [0, 0, 0]
  const m = [0, 0, 0]
  /** @param {number[]} r @param {number[]} F @param {number[]} M */
  const add = (r, F, M) => {
    for (let i = 0; i < 3; i++) f[i] += F[i]
    m[0] += r[1] * F[2] - r[2] * F[1] + M[0]
    m[1] += r[2] * F[0] - r[0] * F[2] + M[1]
    m[2] += r[0] * F[1] - r[1] * F[0] + M[2]
  }
  for (const l of model.loads) add(pos[l.node], l.forceN ?? [0, 0, 0], l.momentNmm ?? [0, 0, 0])
  for (const [id, r] of Object.entries(result.reactions)) {
    const R = /** @type {any} */ (r)
    add(pos[id], [R.forceN.x, R.forceN.y, R.forceN.z], [R.momentNmm.x, R.momentNmm.y, R.momentNmm.z])
  }
  return { force: Math.hypot(...f), moment: Math.hypot(...m) }
}

describe('a cantilever (Gere & Goodno, table H-1, case 4)', () => {
  const L = 200
  const F = 50

  it('tip deflection F·L³/3EI, tip rotation F·L²/2EI, and the wall reaction F and F·L', () => {
    const model = {
      ...line([0, L]),
      supports: [{ node: 'N0', restrain: 'fixed' }],
      loads: [{ node: 'N1', forceN: [0, 0, -F] }],
      plane: 'xz',
    }
    const r = ok(solveFrame(model))
    expect(rel(r.nodes.N1.displacementMm.z, -(F * L ** 3) / (3 * E * BAR_IY))).toBeLessThan(0.001)
    // rotation about +y: dz/dx = −θy, so a tip bending down turns positively about y
    expect(rel(r.nodes.N1.rotationRad.y, (F * L ** 2) / (2 * E * BAR_IY))).toBeLessThan(0.001)
    expect(rel(r.reactions.N0.forceN.z, F)).toBeLessThan(0.001)
    expect(rel(r.reactions.N0.momentNmm.y, -F * L)).toBeLessThan(0.001)
    expect(rel(r.members.M0.maxMomentNmm, F * L)).toBeLessThan(0.001)
    expect(r.members.M0.axialN).toBeCloseTo(0, 9)
    expect(r.nodes.N0.displacementMm.z).toBe(0)
  })

  it('split into four members, it gives the same tip and the deflection curve F·x²·(3L − x)/6EI at each node', () => {
    const xs = [0, 50, 100, 150, 200]
    const r = ok(
      solveFrame({ ...line(xs), supports: [{ node: 'N0', restrain: 'fixed' }], loads: [{ node: 'N4', forceN: [0, 0, -F] }], plane: 'xz' }),
    )
    for (let i = 1; i < xs.length; i++) {
      const x = xs[i]
      expect(rel(r.nodes[`N${i}`].displacementMm.z, -(F * x ** 2 * (3 * L - x)) / (6 * E * BAR_IY))).toBeLessThan(0.001)
    }
  })

  it('as a full 3D model (no plane), loaded sideways along y it bends about I_z: F·L³/3EI_z', () => {
    const r = ok(solveFrame({ ...line([0, L]), supports: [{ node: 'N0', restrain: 'fixed' }], loads: [{ node: 'N1', forceN: [0, 20, 0] }] }))
    expect(rel(r.nodes.N1.displacementMm.y, (20 * L ** 3) / (3 * E * BAR_IZ))).toBeLessThan(0.001)
    expect(r.nodes.N1.displacementMm.z).toBeCloseTo(0, 12)
  })

  it('twisted by a tip torque it turns T·L/GJ, with G from Poisson’s ratio or given directly', () => {
    const T = 1000
    const model = { ...line([0, L], ROUND), supports: [{ node: 'N0', restrain: 'fixed' }], loads: [{ node: 'N1', momentNmm: [T, 0, 0] }] }
    const r = ok(solveFrame(model))
    expect(rel(r.nodes.N1.rotationRad.x, (T * L) / (G * ROUND_J))).toBeLessThan(0.001)
    expect(rel(r.members.M0.torsionNmm, T)).toBeLessThan(0.001)
    const direct = ok(
      solveFrame({ ...model, members: model.members.map((m) => ({ ...m, material: { modulusMPa: E, shearModulusMPa: 1000 } })) }),
    )
    expect(rel(direct.nodes.N1.rotationRad.x, (T * L) / (1000 * ROUND_J))).toBeLessThan(0.001)
  })

  it('a vertical post, fixed at the floor and pushed sideways, deflects F·L³/3EI', () => {
    const H = 300
    const r = ok(
      solveFrame({
        nodes: [
          { id: 'foot', positionMm: [0, 0, 0] },
          { id: 'top', positionMm: [0, 0, H] },
        ],
        members: [{ id: 'post', start: 'foot', end: 'top', section: ROUND, material: PLA }],
        supports: [{ node: 'foot', restrain: 'fixed' }],
        loads: [{ node: 'top', forceN: [10, 0, 0] }],
      }),
    )
    expect(rel(r.nodes.top.displacementMm.x, (10 * H ** 3) / (3 * E * ROUND_I))).toBeLessThan(0.001)
  })
})

describe('a simply supported beam, central load (Gere & Goodno, table H-2, case 4)', () => {
  const L = 400
  const P = 100
  const model = {
    ...line([0, L / 2, L]),
    supports: [
      { node: 'N0', restrain: ['x', 'z'] },
      { node: 'N2', restrain: ['z'] },
    ],
    loads: [{ node: 'N1', forceN: [0, 0, -P] }],
    plane: 'xz',
  }

  it('midspan deflection P·L³/48EI, end slope P·L²/16EI, reactions P/2, peak moment P·L/4', () => {
    const r = ok(solveFrame(model))
    expect(rel(r.nodes.N1.displacementMm.z, -(P * L ** 3) / (48 * E * BAR_IY))).toBeLessThan(0.001)
    expect(rel(Math.abs(r.nodes.N0.rotationRad.y), (P * L ** 2) / (16 * E * BAR_IY))).toBeLessThan(0.001)
    expect(rel(r.reactions.N0.forceN.z, P / 2)).toBeLessThan(0.001)
    expect(rel(r.reactions.N2.forceN.z, P / 2)).toBeLessThan(0.001)
    expect(rel(r.members.M0.maxMomentNmm, (P * L) / 4)).toBeLessThan(0.001)
    expect(rel(r.members.M1.maxMomentNmm, (P * L) / 4)).toBeLessThan(0.001)
  })

  it('is in equilibrium', () => {
    const { force, moment } = imbalance(model, ok(solveFrame(model)))
    expect(force).toBeLessThan(1e-9)
    expect(moment).toBeLessThan(1e-6)
  })
})

describe('a propped cantilever, central load (Gere & Goodno, table H-2; Hibbeler, ch. 10)', () => {
  const L = 400
  const P = 100

  it('prop reaction 5P/16, wall moment 3PL/16, deflection under the load 7PL³/768EI, moment under the load 5PL/32', () => {
    const r = ok(
      solveFrame({
        ...line([0, L / 2, L]),
        supports: [
          { node: 'N0', restrain: 'fixed' },
          { node: 'N2', restrain: ['z'] },
        ],
        loads: [{ node: 'N1', forceN: [0, 0, -P] }],
        plane: 'xz',
      }),
    )
    expect(rel(r.reactions.N2.forceN.z, (5 * P) / 16)).toBeLessThan(0.001)
    expect(rel(r.reactions.N0.forceN.z, (11 * P) / 16)).toBeLessThan(0.001)
    expect(rel(r.reactions.N0.momentNmm.y, -(3 * P * L) / 16)).toBeLessThan(0.001)
    expect(rel(r.nodes.N1.displacementMm.z, -(7 * P * L ** 3) / (768 * E * BAR_IY))).toBeLessThan(0.001)
    expect(rel(r.members.M1.maxMomentNmm, (5 * P * L) / 32)).toBeLessThan(0.001)
  })
})

describe('a two-bar truss, symmetric, load at the apex (Hibbeler, ch. 9: virtual work)', () => {
  // A(−300, 0, 0) and B(300, 0, 0) pinned; apex C(0, 0, 400); each bar L = 500, sin α = 0.8
  const P = 1000
  const L = 500
  const sin = 0.8
  const model = {
    nodes: [
      { id: 'A', positionMm: [-300, 0, 0] },
      { id: 'B', positionMm: [300, 0, 0] },
      { id: 'C', positionMm: [0, 0, 400] },
    ],
    members: [
      { id: 'AC', start: 'A', end: 'C', kind: 'truss', section: ROUND, material: PLA },
      { id: 'BC', start: 'B', end: 'C', kind: 'truss', section: ROUND, material: PLA },
    ],
    supports: [
      { node: 'A', restrain: 'pinned' },
      { node: 'B', restrain: 'pinned' },
    ],
    loads: [{ node: 'C', forceN: [0, 0, -P] }],
    plane: 'xz',
  }

  it('bar force −P / (2 sin α), apex deflection P·L / (2·E·A·sin²α), no sideways movement', () => {
    const r = ok(solveFrame(model))
    expect(rel(r.members.AC.axialN, -P / (2 * sin))).toBeLessThan(0.001)
    expect(rel(r.members.BC.axialN, -P / (2 * sin))).toBeLessThan(0.001)
    expect(rel(r.nodes.C.displacementMm.z, -(P * L) / (2 * E * ROUND_A * sin ** 2))).toBeLessThan(0.001)
    expect(Math.abs(r.nodes.C.displacementMm.x)).toBeLessThan(1e-12)
    expect(r.members.AC.maxMomentNmm).toBe(0)
  })

  it('each bar in compression has its Euler load π²·E·I / L² (K = 1, pin-ended) and margin P_cr / |N|', () => {
    const r = ok(solveFrame(model))
    const Pcr = (Math.PI ** 2 * E * ROUND_I) / L ** 2
    expect(r.members.AC.buckling.effectiveLengthFactor).toBe(1)
    expect(rel(r.members.AC.buckling.criticalLoadN, Pcr)).toBeLessThan(0.001)
    expect(rel(r.members.AC.buckling.margin, Pcr / (P / (2 * sin)))).toBeLessThan(0.001)
  })

  it('a bar in tension has no buckling margin', () => {
    const r = ok(solveFrame({ ...model, loads: [{ node: 'C', forceN: [0, 0, P] }] }))
    expect(r.members.AC.axialN).toBeGreaterThan(0)
    expect(r.members.AC.buckling.margin).toBeNull()
  })

  it('is in equilibrium, and states that it pinned the rotations of the truss-only apex', () => {
    const out = solveFrame(model)
    expect(imbalance(model, ok(out)).force).toBeLessThan(1e-9)
    if (out.ok) expect(out.assumptions.join(' ')).toMatch(/C/)
  })
})

describe('a portal frame, fixed feet, side load at the top (Hibbeler, ch. 11: slope-deflection with sway)', () => {
  // Columns h = 300, beam L = 400, I the same; k = (I_b/L) / (I_c/h). The slope-deflection
  // solution treats members as axially rigid, so the area here is large enough (10⁶ mm²) that
  // axial strain is below the tolerance by four orders, as the closed form assumes.
  const h = 300
  const L = 400
  const I = 1e4
  const H = 100
  const k = I / L / (I / h)
  const sway = (H * h ** 3 * (2 + 3 * k)) / (12 * E * I * (1 + 6 * k))
  const psi = sway / h
  const theta = (3 * psi) / (2 + 3 * k)
  const c = (E * I) / h
  const footMoment = Math.abs(2 * c * (theta - 3 * psi))
  const kneeMoment = Math.abs(2 * c * (2 * theta - 3 * psi))
  const section = { areaMm2: 1e6, secondMomentYMm4: I, secondMomentZMm4: I, torsionConstantMm4: 2 * I }
  const model = {
    nodes: [
      { id: 'A', positionMm: [0, 0, 0] },
      { id: 'B', positionMm: [0, 0, h] },
      { id: 'C', positionMm: [L, 0, h] },
      { id: 'D', positionMm: [L, 0, 0] },
    ],
    sections: { member: section },
    materials: { pla: PLA },
    members: [
      { id: 'AB', start: 'A', end: 'B', section: 'member', material: 'pla' },
      { id: 'BC', start: 'B', end: 'C', section: 'member', material: 'pla' },
      { id: 'DC', start: 'D', end: 'C', section: 'member', material: 'pla' },
    ],
    supports: [
      { node: 'A', restrain: 'fixed' },
      { node: 'D', restrain: 'fixed' },
    ],
    loads: [{ node: 'B', forceN: [H, 0, 0] }],
    plane: 'xz',
  }

  it('sway H·h³·(2 + 3k) / (12·E·I·(1 + 6k)), foot shear H/2 each, and the foot and knee moments', () => {
    const r = ok(solveFrame(model))
    expect(rel(r.nodes.B.displacementMm.x, sway)).toBeLessThan(0.001)
    expect(rel(r.nodes.C.displacementMm.x, sway)).toBeLessThan(0.001)
    expect(rel(r.reactions.A.forceN.x, -H / 2)).toBeLessThan(0.001)
    expect(rel(r.reactions.D.forceN.x, -H / 2)).toBeLessThan(0.001)
    expect(rel(Math.abs(r.reactions.A.momentNmm.y), footMoment)).toBeLessThan(0.001)
    expect(rel(Math.abs(r.reactions.D.momentNmm.y), footMoment)).toBeLessThan(0.001)
    expect(rel(r.members.BC.maxMomentNmm, kneeMoment)).toBeLessThan(0.001)
    expect(rel(r.members.AB.maxMomentNmm, footMoment)).toBeLessThan(0.001)
  })

  it('is in equilibrium', () => {
    const { force, moment } = imbalance(model, ok(solveFrame(model)))
    expect(force).toBeLessThan(1e-6)
    expect(moment).toBeLessThan(1e-3)
  })
})

describe('a 3D tripod, pin-ended legs, vertical load at the apex (Hibbeler, ch. 9, space truss)', () => {
  // Feet on a 300 mm circle at 120°, apex 400 mm up: each leg L = 500, sin α = 0.8
  const P = 1000
  const R = 300
  const L = 500
  const sin = 0.8
  const feet = [90, 210, 330].map((deg) => [R * Math.cos((deg * Math.PI) / 180), R * Math.sin((deg * Math.PI) / 180), 0])
  const model = {
    nodes: [{ id: 'apex', positionMm: [0, 0, 400] }, ...feet.map((p, i) => ({ id: `foot${i}`, positionMm: p }))],
    members: feet.map((_, i) => ({ id: `leg${i}`, start: `foot${i}`, end: 'apex', kind: 'truss', section: ROUND, material: PLA })),
    supports: feet.map((_, i) => ({ node: `foot${i}`, restrain: 'pinned' })),
    loads: [{ node: 'apex', forceN: [0, 0, -P] }],
  }

  it('leg force −P / (3 sin α), apex deflection P·L / (3·E·A·sin²α), straight down', () => {
    const r = ok(solveFrame(model))
    for (let i = 0; i < 3; i++) expect(rel(r.members[`leg${i}`].axialN, -P / (3 * sin))).toBeLessThan(0.001)
    expect(rel(r.nodes.apex.displacementMm.z, -(P * L) / (3 * E * ROUND_A * sin ** 2))).toBeLessThan(0.001)
    expect(Math.abs(r.nodes.apex.displacementMm.x)).toBeLessThan(1e-12)
    expect(Math.abs(r.nodes.apex.displacementMm.y)).toBeLessThan(1e-12)
    expect(rel(r.reactions.foot0.forceN.z, P / 3)).toBeLessThan(0.001)
  })

  it('is in equilibrium', () => {
    const { force, moment } = imbalance(model, ok(solveFrame(model)))
    expect(force).toBeLessThan(1e-9)
    expect(moment).toBeLessThan(1e-6)
  })
})

describe('the result', () => {
  it('reports every node, every member and every supported node, with no NaN anywhere', () => {
    const out = solveFrame({ ...line([0, 100, 200]), supports: [{ node: 'N0', restrain: 'fixed' }], loads: [{ node: 'N2', forceN: [5, 0, -5] }] })
    const r = ok(out)
    expect(Object.keys(r.nodes).sort()).toEqual(['N0', 'N1', 'N2'])
    expect(Object.keys(r.members).sort()).toEqual(['M0', 'M1'])
    expect(Object.keys(r.reactions)).toEqual(['N0'])
    // JSON writes NaN and ±Infinity as null; the only nulls allowed are the buckling margins of
    // members not in compression, so every number is checked directly instead.
    /** @param {unknown} v @returns {boolean} */
    const allFinite = (v) =>
      typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every(allFinite) : true
    expect(allFinite(r)).toBe(true)
    if (out.ok) {
      expect(out.assumptions.length).toBeGreaterThan(0)
      expect(out.notChecked.length).toBeGreaterThan(0)
    }
  })

  it('adds several loads on one node', () => {
    const base = { ...line([0, 200]), supports: [{ node: 'N0', restrain: 'fixed' }], plane: 'xz' }
    const one = ok(solveFrame({ ...base, loads: [{ node: 'N1', forceN: [0, 0, -50] }] }))
    const two = ok(solveFrame({ ...base, loads: [{ node: 'N1', forceN: [0, 0, -20] }, { node: 'N1', forceN: [0, 0, -30] }] }))
    expect(two.nodes.N1.displacementMm.z).toBeCloseTo(one.nodes.N1.displacementMm.z, 12)
  })
})

describe('degenerate models are refused with a reason', () => {
  const cantilever = () => ({
    ...line([0, 200]),
    supports: [{ node: 'N0', restrain: 'fixed' }],
    loads: [{ node: 'N1', forceN: [0, 0, -50] }],
    plane: 'xz',
  })

  /** @param {any} model @param {RegExp} pattern */
  const refuses = (model, pattern) => {
    const out = solveFrame(model)
    expect(out.ok).toBe(false)
    if (!out.ok) expect(out.reason).toMatch(pattern)
    return out
  }

  it('an empty model, and a model with no members', () => {
    refuses({}, /member/i)
    refuses({ nodes: [{ id: 'A', positionMm: [0, 0, 0] }], members: [], supports: [], loads: [] }, /member/i)
  })

  it('no supports: it would fly away', () => {
    refuses({ ...cantilever(), supports: [] }, /support/i)
  })

  it('a zero-length member (both ends the same node), naming it', () => {
    const m = cantilever()
    refuses({ ...m, members: [...m.members, { id: 'stub', start: 'N1', end: 'N1', section: BAR, material: PLA }] }, /stub.*zero length|zero length.*stub/i)
  })

  it('coincident nodes, naming both', () => {
    const m = cantilever()
    const out = refuses({ ...m, nodes: [...m.nodes, { id: 'twin', positionMm: [200, 0, 0] }] }, /same point/i)
    if (!out.ok) {
      expect(out.reason).toMatch(/N1/)
      expect(out.reason).toMatch(/twin/)
    }
  })

  it('a member with zero area, naming it', () => {
    const m = cantilever()
    refuses({ ...m, members: [{ ...m.members[0], section: { areaMm2: 0, secondMomentYMm4: 1, secondMomentZMm4: 1, torsionConstantMm4: 1 } }] }, /M0.*area|area.*M0/i)
  })

  it('a mechanism: a square of pin-ended bars with no diagonal sways, and the node is named', () => {
    const out = refuses(
      {
        nodes: [
          { id: 'A', positionMm: [0, 0, 0] },
          { id: 'B', positionMm: [200, 0, 0] },
          { id: 'C', positionMm: [200, 0, 200] },
          { id: 'D', positionMm: [0, 0, 200] },
        ],
        members: [
          { id: 'AD', start: 'A', end: 'D', kind: 'truss', section: ROUND, material: PLA },
          { id: 'DC', start: 'D', end: 'C', kind: 'truss', section: ROUND, material: PLA },
          { id: 'BC', start: 'B', end: 'C', kind: 'truss', section: ROUND, material: PLA },
        ],
        supports: [
          { node: 'A', restrain: 'pinned' },
          { node: 'B', restrain: 'pinned' },
        ],
        loads: [{ node: 'D', forceN: [10, 0, 0] }],
        plane: 'xz',
      },
      /mechanism|free to/i,
    )
    if (!out.ok) expect(out.reason).toMatch(/node (C|D)\b/)
  })

  it('collinear pin-ended bars with a free joint between them: the joint is named', () => {
    const out = refuses(
      {
        nodes: [
          { id: 'A', positionMm: [0, 0, 0] },
          { id: 'B', positionMm: [200, 0, 0] },
          { id: 'C', positionMm: [400, 0, 0] },
        ],
        members: [
          { id: 'AB', start: 'A', end: 'B', kind: 'truss', section: ROUND, material: PLA },
          { id: 'BC', start: 'B', end: 'C', kind: 'truss', section: ROUND, material: PLA },
        ],
        supports: [
          { node: 'A', restrain: 'pinned' },
          { node: 'C', restrain: 'pinned' },
        ],
        loads: [{ node: 'B', forceN: [0, 0, -10] }],
        plane: 'xz',
      },
      /free to move/i,
    )
    if (!out.ok) expect(out.reason).toMatch(/node B\b/)
  })

  it('a beam that can spin about its own axis (3D, pinned both ends) is a mechanism, and says so', () => {
    refuses(
      {
        ...line([0, 200]),
        supports: [
          { node: 'N0', restrain: 'pinned' },
          { node: 'N1', restrain: ['y', 'z'] },
        ],
        loads: [{ node: 'N1', forceN: [0, 0, 0] }],
      },
      /free to rotate/i,
    )
  })

  it('a node no member reaches', () => {
    const m = cantilever()
    refuses({ ...m, nodes: [...m.nodes, { id: 'loose', positionMm: [500, 0, 0] }] }, /loose/)
  })

  it('a member, support or load naming an unknown node', () => {
    const m = cantilever()
    refuses({ ...m, members: [{ ...m.members[0], end: 'nowhere' }] }, /nowhere/)
    refuses({ ...m, supports: [{ node: 'nowhere', restrain: 'fixed' }] }, /nowhere/)
    refuses({ ...m, loads: [{ node: 'nowhere', forceN: [0, 0, 1] }] }, /nowhere/)
  })

  it('a repeated node or member id', () => {
    const m = cantilever()
    refuses({ ...m, nodes: [...m.nodes, { id: 'N1', positionMm: [300, 0, 0] }] }, /N1/)
    refuses({ ...m, members: [...m.members, { ...m.members[0] }] }, /M0/)
  })

  it('a non-finite position or load, a bad restraint name, an unknown section or material', () => {
    const m = cantilever()
    refuses({ ...m, nodes: [m.nodes[0], { id: 'N1', positionMm: [Number.NaN, 0, 0] }] }, /N1/)
    refuses({ ...m, loads: [{ node: 'N1', forceN: [0, 0, Number.POSITIVE_INFINITY] }] }, /load/i)
    refuses({ ...m, supports: [{ node: 'N0', restrain: ['x', 'sideways'] }] }, /sideways/)
    refuses({ ...m, members: [{ ...m.members[0], section: 'missing' }] }, /missing/)
    refuses({ ...m, members: [{ ...m.members[0], material: 'unobtainium' }] }, /unobtainium/)
  })

  it('a material with no modulus, or a beam with no shear modulus or Poisson’s ratio', () => {
    const m = cantilever()
    refuses({ ...m, members: [{ ...m.members[0], material: { modulusMPa: 0, poissonRatio: 0.3 } }] }, /modulus/i)
    refuses({ ...m, members: [{ ...m.members[0], material: { modulusMPa: E } }] }, /shear modulus|Poisson/i)
  })

  it('a beam section with no second moment of area (an area alone suits a truss bar only)', () => {
    const m = cantilever()
    refuses({ ...m, members: [{ ...m.members[0], section: { areaMm2: 100 } }] }, /second moment|torsion/i)
  })

  it('a planar model with a node off its plane, or a load out of it', () => {
    const m = cantilever()
    refuses({ ...m, nodes: [m.nodes[0], { id: 'N1', positionMm: [200, 5, 0] }] }, /plane/i)
    refuses({ ...m, loads: [{ node: 'N1', forceN: [0, 3, -50] }] }, /plane/i)
    refuses({ ...m, plane: 'diagonal' }, /plane/i)
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A small frame solver (`TODO/FIND-core-138`, `docs/decisions/3d-print-analysis.md`): beams and
 * pin-ended bars joined at nodes, supports and point loads in; node displacements, member end
 * forces, reactions and each member's buckling margin out. The direct stiffness method in 3D, six
 * degrees of freedom a node, solved by a dense LDLᵀ factorisation (a frame has tens of unknowns).
 *
 * A model that cannot carry its load is refused with the reason, never answered with garbage: no
 * supports, a zero-length member, two nodes at the same point, a zero area, and a mechanism
 * (a singular stiffness), which names the node and the direction it is free to move or turn in.
 *
 * The input is plain data. Sections and materials may be given inline on a member or named from
 * the model's `sections` and `materials`. `plane: 'xz'` (or `'xy'`, `'yz'`) makes a planar model:
 * every node is held against moving out of the plane and turning about the two in-plane axes.
 *
 * Units N, mm, MPa; rotations in radians; Z up. Framework-free and DOM-free (CLAUDE.md, Project
 * Structure).
 *
 * @module core/analysis/frame/solve
 */

import { globalStiffness, localStiffness, memberAxes, memberSection, toLocal } from './element.js'

/** @typedef {import('./element.js').Vec3} Vec3 */
/** @typedef {import('./element.js').SectionInput} SectionInput */
/** @typedef {import('./element.js').MemberSection} MemberSection */

/**
 * @typedef {object} MaterialInput
 * @property {number} modulusMPa E, along the member (for a printed part, oriented: `core-136`).
 * @property {number} [shearModulusMPa] G. A beam needs G or Poisson’s ratio, for torsion.
 * @property {number} [poissonRatio] ν, giving G = E / (2·(1 + ν)) when G is not given.
 */

/**
 * @typedef {object} NodeInput
 * @property {string} id
 * @property {Vec3} positionMm
 */

/**
 * @typedef {object} MemberInput
 * @property {string} id
 * @property {string} start A node id.
 * @property {string} end A node id.
 * @property {'beam' | 'truss'} [kind] `beam` (the default) has rigid ends; `truss` is pin-ended, axial only.
 * @property {SectionInput | string} section Inline, or a key of the model's `sections`.
 * @property {MaterialInput | string} material Inline, or a key of the model's `materials`.
 * @property {Vec3} [orientation] A direction in the member's local x–z plane (`element.js`).
 */

/** @typedef {'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz'} DofName */

/**
 * @typedef {object} SupportInput
 * @property {string} node
 * @property {'fixed' | 'pinned' | DofName[]} restrain `fixed` holds all six, `pinned` the three translations.
 */

/**
 * @typedef {object} LoadInput
 * @property {string} node
 * @property {Vec3} [forceN]
 * @property {Vec3} [momentNmm]
 */

/**
 * @typedef {object} FrameModel
 * @property {NodeInput[]} nodes
 * @property {MemberInput[]} members
 * @property {SupportInput[]} supports
 * @property {LoadInput[]} [loads]
 * @property {Record<string, SectionInput>} [sections]
 * @property {Record<string, MaterialInput>} [materials]
 * @property {'xy' | 'xz' | 'yz'} [plane]
 */

/** @typedef {{ x: number, y: number, z: number }} Components */

/**
 * @typedef {object} MemberEnd Forces and moments on the member at one end, in its local axes.
 * @property {Components} forceN
 * @property {Components} momentNmm
 */

/**
 * @typedef {object} MemberResult
 * @property {'beam' | 'truss'} kind
 * @property {number} lengthMm
 * @property {number} axialN Tension positive.
 * @property {number} shearN The resultant shear, constant along the member (no loads between nodes).
 * @property {number} torsionNmm
 * @property {number} maxMomentNmm The larger resultant bending moment of the two ends (the moment is linear between them).
 * @property {MemberEnd} start
 * @property {MemberEnd} end
 * @property {{ effectiveLengthFactor: 1, criticalLoadN: number | null, margin: number | null }} buckling
 *   Euler about the weaker axis with K = 1; `margin` is P_cr / |N|, `null` unless the member is in compression.
 */

/**
 * @typedef {object} FrameResult
 * @property {Record<string, { displacementMm: Components, rotationRad: Components }>} nodes
 * @property {Record<string, MemberResult>} members
 * @property {Record<string, { forceN: Components, momentNmm: Components }>} reactions On every supported node.
 */

/**
 * @typedef {object} FrameSolution
 * @property {true} ok
 * @property {string} solver
 * @property {string} method
 * @property {string} source
 * @property {FrameResult} result
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 */

/** @typedef {{ ok: false, reason: string }} FrameRefusal */

const SOURCE =
  'The direct stiffness method with Euler–Bernoulli beam elements: Przemieniecki, Theory of Matrix Structural ' +
  'Analysis (McGraw-Hill, 1968), ch. 5; McGuire, Gallagher & Ziemian, Matrix Structural Analysis, 2nd ed. (Wiley, 2000), ch. 4–5'

const DOF_NAMES = /** @type {const} */ (['x', 'y', 'z', 'rx', 'ry', 'rz'])

/** The degrees of freedom a plane holds at every node: out of the plane, and turning about the in-plane axes. */
const PLANE_HELD = /** @type {const} */ ({ xy: [2, 3, 4], xz: [1, 3, 5], yz: [0, 4, 5] })
/** The coordinate a planar model's nodes share. */
const PLANE_NORMAL = /** @type {const} */ ({ xy: 2, xz: 1, yz: 0 })

/** A pivot this small against its own diagonal marks a singular (unrestrained) direction. */
const SINGULAR_PIVOT = 1e-11

/** @param {string} reason @returns {FrameRefusal} */
const refuse = (reason) => ({ ok: false, reason })

/** @param {unknown} v @returns {v is Vec3} */
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === 'number' && Number.isFinite(c))

/** @param {unknown} v @returns {v is number} */
const isPositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0

/** @param {ArrayLike<number>} a @param {number} i @returns {Components} */
const components = (a, i) => ({ x: a[i], y: a[i + 1], z: a[i + 2] })

/**
 * @param {number} dof An index into the six of a node.
 * @returns {string}
 */
function freedomInWords(dof) {
  return dof < 3 ? `free to move along ${DOF_NAMES[dof]}` : `free to rotate about ${DOF_NAMES[dof - 3]}`
}

/**
 * @param {unknown} restrain
 * @returns {number[] | string} The held degrees of freedom, or the reason it is not understood.
 */
function restraintsOf(restrain) {
  if (restrain === 'fixed') return [0, 1, 2, 3, 4, 5]
  if (restrain === 'pinned') return [0, 1, 2]
  if (!Array.isArray(restrain) || restrain.length === 0) {
    return `must be "fixed", "pinned" or a list of x, y, z, rx, ry, rz; got ${JSON.stringify(restrain)}`
  }
  /** @type {number[]} */
  const out = []
  for (const name of restrain) {
    const i = DOF_NAMES.indexOf(/** @type {DofName} */ (name))
    if (i < 0) return `names "${String(name)}", which is not one of x, y, z, rx, ry, rz`
    out.push(i)
  }
  return out
}

/**
 * Solve a frame or truss for its displacements, member forces, reactions and buckling margins.
 *
 * @param {FrameModel} model
 * @returns {FrameSolution | FrameRefusal}
 */
export function solveFrame(model) {
  const m = /** @type {Partial<FrameModel>} */ (model ?? {})
  if (!Array.isArray(m.members) || m.members.length === 0) {
    return refuse('The model has no members: give at least one member joining two nodes.')
  }
  if (!Array.isArray(m.nodes) || m.nodes.length < 2) return refuse('The model needs at least two nodes for a member to join.')

  // Nodes
  /** @type {Map<string, number>} */
  const index = new Map()
  /** @type {Vec3[]} */
  const positions = []
  for (const n of m.nodes) {
    const id = n?.id
    if (typeof id !== 'string' || !id) return refuse('Every node needs an id.')
    if (index.has(id)) return refuse(`Two nodes share the id ${id}; give each node its own.`)
    if (!isVec3(n.positionMm)) return refuse(`Node ${id} needs a position of three finite numbers, in mm.`)
    index.set(id, positions.length)
    positions.push([n.positionMm[0], n.positionMm[1], n.positionMm[2]])
  }
  const ids = [...index.keys()]
  const scale = Math.max(1, ...positions.flatMap((p) => p.map(Math.abs)))
  const sameTolerance = 1e-9 * scale
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const [a, b] = [positions[i], positions[j]]
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= sameTolerance) {
        return refuse(`Nodes ${ids[i]} and ${ids[j]} are at the same point; join the members there at one node, or move one.`)
      }
    }
  }

  // The plane
  const plane = m.plane
  if (plane !== undefined && !(plane in PLANE_HELD)) return refuse(`Unknown plane "${String(plane)}"; use xy, xz or yz, or leave it out for a 3D model.`)
  if (plane !== undefined) {
    const axis = PLANE_NORMAL[plane]
    const level = positions[0][axis]
    for (let i = 1; i < positions.length; i++) {
      if (Math.abs(positions[i][axis] - level) > sameTolerance) {
        return refuse(`Node ${ids[i]} is off the ${plane} plane the model is solved in; move it onto the plane, or solve the model in 3D.`)
      }
    }
  }

  // Members
  const sections = m.sections ?? {}
  const materials = m.materials ?? {}
  /** @type {Set<string>} */
  const memberIds = new Set()
  /** @type {boolean[]} */
  const reached = positions.map(() => false)
  /** @type {boolean[]} */
  const hasBeam = positions.map(() => false)
  /** @type {{ id: string, kind: 'beam' | 'truss', a: number, b: number, lengthMm: number, axes: [Vec3, Vec3, Vec3], section: MemberSection, modulusMPa: number, k: Float64Array }[]} */
  const members = []
  for (const mem of m.members) {
    const id = mem?.id
    if (typeof id !== 'string' || !id) return refuse('Every member needs an id.')
    if (memberIds.has(id)) return refuse(`Two members share the id ${id}; give each member its own.`)
    memberIds.add(id)
    const kind = mem.kind ?? 'beam'
    if (kind !== 'beam' && kind !== 'truss') return refuse(`Member ${id} has the kind "${String(kind)}"; use beam or truss.`)
    for (const end of /** @type {const} */ (['start', 'end'])) {
      if (!index.has(mem[end])) return refuse(`Member ${id} names the node "${String(mem[end])}" at its ${end}, and there is no such node.`)
    }
    const a = /** @type {number} */ (index.get(mem.start))
    const b = /** @type {number} */ (index.get(mem.end))
    if (a === b) return refuse(`Member ${id} has zero length: both its ends are node ${mem.start}.`)

    const sectionInput = typeof mem.section === 'string' ? sections[mem.section] : mem.section
    if (typeof mem.section === 'string' && !sectionInput) {
      return refuse(`Member ${id} names the section "${mem.section}", which the model's sections do not define.`)
    }
    const section = memberSection(sectionInput)
    if (!section.ok) return refuse(`Member ${id}: ${section.reason}`)

    const material = typeof mem.material === 'string' ? materials[mem.material] : mem.material
    if (typeof mem.material === 'string' && !material) {
      return refuse(`Member ${id} names the material "${mem.material}", which the model's materials do not define.`)
    }
    if (!material || !isPositive(material.modulusMPa)) {
      return refuse(`Member ${id} needs a material with a modulus greater than zero, in MPa; got ${material?.modulusMPa}.`)
    }
    /** @type {number | undefined} */
    let shearModulusMPa
    if (kind === 'beam') {
      if (section.secondMomentYMm4 === null || section.secondMomentZMm4 === null || section.torsionConstantMm4 === null) {
        return refuse(
          `Member ${id} is a beam, but its section gives no second moment of area about both axes and no torsion constant; ` +
            'give them, give a shape, or make it a truss bar.',
        )
      }
      if (material.shearModulusMPa !== undefined) {
        if (!isPositive(material.shearModulusMPa)) return refuse(`Member ${id}: the shear modulus must be greater than zero, in MPa.`)
        shearModulusMPa = material.shearModulusMPa
      } else if (typeof material.poissonRatio === 'number' && material.poissonRatio > -1 && material.poissonRatio <= 0.5) {
        shearModulusMPa = material.modulusMPa / (2 * (1 + material.poissonRatio))
      } else {
        return refuse(`Member ${id} is a beam and carries torsion, so its material needs a shear modulus (MPa) or a Poisson’s ratio.`)
      }
    }

    const frame = memberAxes(positions[a], positions[b], mem.orientation)
    if (!frame.ok) return refuse(`Member ${id}: ${frame.reason}`)
    const k = localStiffness({
      kind,
      lengthMm: frame.lengthMm,
      modulusMPa: material.modulusMPa,
      shearModulusMPa,
      areaMm2: section.areaMm2,
      secondMomentYMm4: section.secondMomentYMm4 ?? undefined,
      secondMomentZMm4: section.secondMomentZMm4 ?? undefined,
      torsionConstantMm4: section.torsionConstantMm4 ?? undefined,
    })
    reached[a] = reached[b] = true
    if (kind === 'beam') hasBeam[a] = hasBeam[b] = true
    members.push({ id, kind, a, b, lengthMm: frame.lengthMm, axes: frame.axes, section, modulusMPa: material.modulusMPa, k })
  }
  const loose = reached.indexOf(false)
  if (loose >= 0) return refuse(`Node ${ids[loose]} is not joined by any member; join it or remove it.`)

  // Supports
  if (!Array.isArray(m.supports) || m.supports.length === 0) {
    return refuse('The model has no supports, so nothing holds it in place; support at least one node.')
  }
  const nDof = positions.length * 6
  const held = new Uint8Array(nDof)
  /** @type {Set<number>} */
  const supported = new Set()
  for (const s of m.supports) {
    if (!index.has(s?.node)) return refuse(`A support names the node "${String(s?.node)}", and there is no such node.`)
    const node = /** @type {number} */ (index.get(s.node))
    const dofs = restraintsOf(s.restrain)
    if (typeof dofs === 'string') return refuse(`The support on node ${s.node} ${dofs}.`)
    for (const d of dofs) held[node * 6 + d] = 1
    supported.add(node)
  }

  /** @type {string[]} */
  const assumptions = [
    'Linear elastic and small deflection: Euler–Bernoulli members, with shear deformation ignored.',
    'Beam members are joined rigidly at their nodes; truss bars are pin-ended and carry axial force only.',
    'Loads are point forces and moments at nodes; a member’s own weight and any load along a member are not modelled.',
    'The buckling margin is Euler’s with K = 1 (pinned at both ends over the member’s length) about the weaker axis; ' +
      'a member held more stiffly at its ends buckles later, one less held sooner.',
  ]
  if (plane !== undefined) {
    const out = DOF_NAMES[PLANE_NORMAL[plane]]
    const turns = PLANE_HELD[plane].slice(1).map((d) => DOF_NAMES[d - 3])
    assumptions.push(`Planar in ${plane}: every node is held against moving along ${out} and turning about ${turns.join(' and ')}.`)
    for (let node = 0; node < positions.length; node++) for (const d of PLANE_HELD[plane]) held[node * 6 + d] = 1
  }
  const pinOnly = ids.filter((_, node) => !hasBeam[node])
  if (pinOnly.length) {
    assumptions.push(`Nodes joined only by truss bars (${pinOnly.join(', ')}) have their rotations held, since a pin carries no moment.`)
    for (let node = 0; node < positions.length; node++) if (!hasBeam[node]) for (let d = 3; d < 6; d++) held[node * 6 + d] = 1
  }

  // Loads
  const F = new Float64Array(nDof)
  let loadScaleN = 0
  const longestMm = Math.max(...members.map((mem) => mem.lengthMm))
  for (const l of m.loads ?? []) {
    if (!index.has(l?.node)) return refuse(`A load names the node "${String(l?.node)}", and there is no such node.`)
    const node = /** @type {number} */ (index.get(l.node))
    for (const [key, offset] of /** @type {const} */ ([
      ['forceN', 0],
      ['momentNmm', 3],
    ])) {
      const v = l[key]
      if (v === undefined) continue
      if (!isVec3(v)) return refuse(`The load on node ${l.node} needs ${key} as three finite numbers.`)
      for (let c = 0; c < 3; c++) {
        if (plane !== undefined && v[c] !== 0 && /** @type {readonly number[]} */ (PLANE_HELD[plane]).includes(offset + c)) {
          const what = offset === 0 ? `a force along ${DOF_NAMES[c]}` : `a moment about ${DOF_NAMES[c]}`
          return refuse(`The load on node ${l.node} has ${what}, out of the ${plane} plane the model is solved in; solve it in 3D.`)
        }
        F[node * 6 + offset + c] += v[c]
        loadScaleN = Math.max(loadScaleN, offset === 0 ? Math.abs(v[c]) : Math.abs(v[c]) / longestMm)
      }
    }
  }

  // Assemble
  const K = new Float64Array(nDof * nDof)
  for (const mem of members) {
    const kg = globalStiffness(mem.k, mem.axes)
    const map = [...Array(6).keys()].map((d) => mem.a * 6 + d).concat([...Array(6).keys()].map((d) => mem.b * 6 + d))
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) K[map[i] * nDof + map[j]] += kg[i * 12 + j]
  }

  // Solve the free degrees of freedom by LDLᵀ
  /** @type {number[]} */
  const free = []
  for (let d = 0; d < nDof; d++) if (!held[d]) free.push(d)
  const n = free.length
  const A = new Float64Array(n * n)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) A[i * n + j] = K[free[i] * nDof + free[j]]
  const D = new Float64Array(n)
  for (let j = 0; j < n; j++) {
    const diagonal = A[j * n + j]
    let pivot = diagonal
    for (let k = 0; k < j; k++) pivot -= A[j * n + k] * A[j * n + k] * D[k]
    if (!(diagonal > 0) || !(pivot > SINGULAR_PIVOT * diagonal)) {
      const node = Math.floor(free[j] / 6)
      return refuse(
        `The structure is a mechanism: node ${ids[node]} is ${freedomInWords(free[j] % 6)}, since nothing holds it that way. ` +
          'Add a support, a member or a brace that restrains it.',
      )
    }
    D[j] = pivot
    for (let i = j + 1; i < n; i++) {
      let sum = A[i * n + j]
      for (let k = 0; k < j; k++) sum -= A[i * n + k] * A[j * n + k] * D[k]
      A[i * n + j] = sum / pivot
    }
  }
  const x = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let sum = F[free[i]]
    for (let k = 0; k < i; k++) sum -= A[i * n + k] * x[k]
    x[i] = sum
  }
  for (let i = 0; i < n; i++) x[i] /= D[i]
  for (let i = n - 1; i >= 0; i--) {
    let sum = x[i]
    for (let k = i + 1; k < n; k++) sum -= A[k * n + i] * x[k]
    x[i] = sum
  }
  const u = new Float64Array(nDof)
  for (let i = 0; i < n; i++) u[free[i]] = x[i]

  // Results
  /** @type {FrameResult['nodes']} */
  const nodes = {}
  for (let node = 0; node < positions.length; node++) {
    nodes[ids[node]] = { displacementMm: components(u, node * 6), rotationRad: components(u, node * 6 + 3) }
  }

  /** @type {FrameResult['reactions']} */
  const reactions = {}
  for (const node of [...supported].sort((p, q) => p - q)) {
    const r = new Float64Array(6)
    for (let d = 0; d < 6; d++) {
      const row = node * 6 + d
      if (!held[row]) continue
      let sum = -F[row]
      for (let c = 0; c < nDof; c++) sum += K[row * nDof + c] * u[c]
      r[d] = sum
    }
    reactions[ids[node]] = { forceN: components(r, 0), momentNmm: components(r, 3) }
  }

  /** @type {FrameResult['members']} */
  const memberResults = {}
  const compressionFloorN = 1e-9 * Math.max(loadScaleN, Number.MIN_VALUE)
  for (const mem of members) {
    const ue = new Float64Array(12)
    for (let d = 0; d < 6; d++) {
      ue[d] = u[mem.a * 6 + d]
      ue[6 + d] = u[mem.b * 6 + d]
    }
    const ul = toLocal(mem.axes, ue)
    const f = new Float64Array(12)
    for (let i = 0; i < 12; i++) {
      let sum = 0
      for (let j = 0; j < 12; j++) sum += mem.k[i * 12 + j] * ul[j]
      f[i] = sum
    }
    const axialN = f[6]
    const { secondMomentYMm4: Iy, secondMomentZMm4: Iz } = mem.section
    const weakMm4 = Iy !== null && Iz !== null ? Math.min(Iy, Iz) : (Iy ?? Iz)
    const criticalLoadN = weakMm4 === null ? null : (Math.PI ** 2 * mem.modulusMPa * weakMm4) / mem.lengthMm ** 2
    const compressed = -axialN > compressionFloorN
    memberResults[mem.id] = {
      kind: mem.kind,
      lengthMm: mem.lengthMm,
      axialN,
      shearN: Math.hypot(f[7], f[8]),
      torsionNmm: f[9],
      maxMomentNmm: Math.max(Math.hypot(f[4], f[5]), Math.hypot(f[10], f[11])),
      start: { forceN: components(f, 0), momentNmm: components(f, 3) },
      end: { forceN: components(f, 6), momentNmm: components(f, 9) },
      buckling: {
        effectiveLengthFactor: 1,
        criticalLoadN,
        margin: compressed && criticalLoadN !== null ? criticalLoadN / -axialN : null,
      },
    }
  }

  const result = { nodes, members: memberResults, reactions }
  if (!allFinite(result)) return refuse('The model is too extreme to solve: a result overflowed; check its sizes and units.')
  return {
    ok: true,
    solver: 'frame',
    method: 'Direct stiffness, Euler–Bernoulli 3D beam elements (six degrees of freedom a node), dense LDLᵀ',
    source: SOURCE,
    result,
    assumptions,
    notChecked: [
      'Material strength: no stress is compared with an allowable here; the member forces are for that.',
      'Crushing or yielding of a stocky member in compression, which Euler’s load overstates.',
      'The strength of joints, glue and fasteners.',
      'Second-order (P–Δ) effects, lateral–torsional buckling and buckling of the frame as a whole.',
      'Creep under a load held for weeks or months.',
    ],
  }
}

/**
 * Every number in a nested result is finite (`null` is allowed, for an absent margin).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function allFinite(value) {
  if (typeof value === 'number') return Number.isFinite(value)
  if (value && typeof value === 'object') return Object.values(value).every(allFinite)
  return true
}

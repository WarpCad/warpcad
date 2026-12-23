// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `analyse_frame` (`TODO/ai-079`): split a load between the legs, struts and rails of a stick
 * model. A thin wrapper over the `core-138` solver (`src/core/analysis/frame/solve.js`): it checks
 * the model against the caps, takes a member's section from the body it names (`core-135`'s cut
 * through the body, perpendicular to the member) or from explicit sizes, takes the modulus from
 * the material table (`core-136`), converts a weight's units at the boundary, calls the solver and
 * shapes the answer, with the **end condition assumed for each member stated**.
 *
 * The solver's buckling margin is Euler's with K = 1. A member may name its end condition
 * (`pinned-pinned`, `fixed-free`, `fixed-fixed`, `fixed-pinned`); the critical load is then
 * P_cr(K = 1) / K², and the sentence says which was used and whether the person chose it.
 *
 * Refuses with a sentence for a model with no supports, a mechanism (naming the loose node), a
 * member naming a body that is not there, and a model over the node or member cap. Read-only: no
 * document write. Units: N, mm, MPa, kg; points in world millimetres, Z up.
 *
 * @module ai/tools/frame
 */

import { solveFrame } from '../../core/analysis/frame/solve.js'
import { END_CONDITIONS } from '../../core/analysis/loadCases.js'
import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { materialOf, knownMaterials } from '../../core/analysis/materials.js'
import { sectionOf } from '../../core/analysis/sectionProperties.js'
import { LIMITS } from './limits.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */

/** Standard gravity, m/s²: a mass's weight in newtons is its kilograms times this. */
const STANDARD_GRAVITY = 9.80665
/** The international avoirdupois pound, kg. */
const POUND_KG = 0.45359237
/** Newtons per unit of weight (a mass is read as its weight under standard gravity). */
const WEIGHT_UNITS = Object.freeze({ N: 1, kg: STANDARD_GRAVITY, lb: POUND_KG * STANDARD_GRAVITY })
/** Poisson's ratio assumed for a printed plastic, for the shear modulus a beam's torsion needs. */
const POISSON_RATIO = 0.35
/** The material every member is read as unless it names another. */
const DEFAULT_MATERIAL = 'pla'

/** @param {number} value @returns {number} Five significant figures. */
const sig = (value) => Number(value.toPrecision(5))
/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))

/**
 * Every number rounded to five significant figures; negative zero cleaned.
 *
 * @param {any} value
 * @returns {any}
 */
function rounded(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) + 0 : value
  if (Array.isArray(value)) return value.map(rounded)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, rounded(entry)]))
  return value
}

/**
 * A member's section from the body it stands for: the body cut by the plane through its centre of
 * volume, perpendicular to the member. The stronger principal axis is set to bend the member in
 * the local x–z plane's other direction, so the weaker axis is the buckling one either way.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} memberId
 * @param {string} bodyId
 * @param {Vec3} startMm
 * @param {Vec3} endMm
 * @returns {{ section: any, orientation: Vec3 } | { error: string }}
 */
function sectionFromBody(document, memberId, bodyId, startMm, endMm) {
  const found = findBody(document, bodyId)
  if (found.reason !== undefined) return { error: `Member ${memberId} names the body "${bodyId}": ${found.reason}` }
  const { geometry } = found.body
  const mass = massPropertiesOf(geometry)
  if (!mass.ok) return { error: `Member ${memberId} names the body "${bodyId}", which cannot be measured: ${mass.reason}` }
  const d = [endMm[0] - startMm[0], endMm[1] - startMm[1], endMm[2] - startMm[2]]
  const cut = sectionOf(geometry, { pointMm: mass.centroidMm, normal: /** @type {Vec3} */ (d) })
  if (!cut.ok) return { error: `Member ${memberId} names the body "${bodyId}", which cannot be cut: ${cut.reason}` }
  if (cut.empty || cut.principal === null) {
    return { error: `Member ${memberId} names the body "${bodyId}", but the cut across it, square to the member, is empty: the member's two nodes do not run along the body.` }
  }
  const { principal, frame } = cut
  const [a, b] = principal.axis2
  /** @type {Vec3} */
  const local = [a * frame.uAxis[0] + b * frame.vAxis[0], a * frame.uAxis[1] + b * frame.vAxis[1], a * frame.uAxis[2] + b * frame.vAxis[2]]
  return {
    section: {
      areaMm2: cut.areaMm2,
      secondMomentYMm4: principal.I1Mm4,
      secondMomentZMm4: principal.I2Mm4,
      // The polar moment: exact for a round, an over-estimate of a rectangle's (torsion barely affects a frame of legs and rails).
      torsionConstantMm4: principal.I1Mm4 + principal.I2Mm4,
      fromBody: bodyId,
    },
    orientation: local,
  }
}

/** The shape of a member's section. */
const SECTION_SCHEMA = objectSchema(
  {
    shape: { type: 'string', enum: ['circle', 'rectangle'], description: 'circle (give diameterMm) or rectangle (give widthMm and depthMm).' },
    diameterMm: { type: 'number', description: 'circle: the diameter, in millimetres.' },
    widthMm: { type: 'number', description: 'rectangle: the side across, in millimetres.' },
    depthMm: { type: 'number', description: 'rectangle: the side along the member’s local z (up on a level member), in millimetres.' },
    areaMm2: { type: 'number', description: 'Instead of a shape: the cross-section area, in square millimetres. A truss bar needs only this.' },
    secondMomentYMm4: { type: 'number', description: 'Instead of a shape, for a beam: the second moment of area about local y, in mm⁴.' },
    secondMomentZMm4: { type: 'number', description: 'Instead of a shape, for a beam: the second moment of area about local z, in mm⁴.' },
    torsionConstantMm4: { type: 'number', description: 'Instead of a shape, for a beam: the torsion constant, in mm⁴.' },
  },
  [],
  'Explicit section sizes, in millimetres. Use it when a member has no body.',
)

/** @returns {Tool} */
export function createFrameTool() {
  return {
    name: 'analyse_frame',
    description:
      'Read-only frame analysis (TODO/ai-079): a stool, bracket or truss as a stick model. Give nodes (id and positionMm in world millimetres, Z up), members joining two nodes ' +
      '(each naming the body it stands for in body, or explicit section sizes in millimetres; kind beam for a rigid joint or truss for a pin-ended bar), supports and loads ' +
      '(a force in newtons, or a weight in N, kg or lb that acts straight down). Returns the force in each member in newtons (compression negative), its buckling margin, the reactions at the supports in newtons and ' +
      'the node displacements in millimetres, with the end condition assumed for each member stated: pass endCondition on a member only if the user said how its ends are held, otherwise it is read as pinned-pinned and says so. ' +
      `At most ${LIMITS.frameNodes} nodes and ${LIMITS.frameMembers} members. It refuses, with a sentence, a model with no supports, a mechanism (naming the loose node), or a member naming a body that is not there. ` +
      'A margin is Euler’s critical load over the member’s compression, with no safety factor; it never says a frame is safe.',
    inputSchema: objectSchema(
      {
        nodes: {
          type: 'array',
          description: `The joints, at most ${LIMITS.frameNodes}.`,
          items: objectSchema({ id: { type: 'string', description: 'A name for the node, used by members, supports and loads.' }, positionMm: vectorSchema(3, 'The node’s position [x, y, z] in world millimetres, Z up.') }, ['id', 'positionMm']),
        },
        members: {
          type: 'array',
          description: `The legs, struts and rails, at most ${LIMITS.frameMembers}.`,
          items: objectSchema(
            {
              id: { type: 'string', description: 'A name for the member.' },
              start: { type: 'string', description: 'The id of the node at one end.' },
              end: { type: 'string', description: 'The id of the node at the other end.' },
              kind: { type: 'string', enum: ['beam', 'truss'], description: 'beam (default): rigid at both ends, carries bending. truss: pin-ended, axial force only.' },
              body: { type: 'string', description: 'The id, from describe_scene, of the body this member stands for; its section is measured square to the member, at its centre.' },
              section: SECTION_SCHEMA,
              material: { type: 'string', description: `A material id from list_print_materials (${knownMaterials().join(', ')}); default ${DEFAULT_MATERIAL}.` },
              endCondition: { type: 'string', enum: Object.keys(END_CONDITIONS), description: 'How the member’s two ends are held for buckling: pinned-pinned (K 1), fixed-free (K 2), fixed-fixed (K 0.5) or fixed-pinned (K 0.7). Default pinned-pinned, stated in the result.' },
            },
            ['id', 'start', 'end'],
          ),
        },
        supports: {
          type: 'array',
          description: 'The nodes held in place (a stool’s feet). At least one.',
          items: objectSchema(
            {
              node: { type: 'string', description: 'The id of the held node.' },
              restrain: { type: 'string', enum: ['pinned', 'fixed'], description: 'pinned holds the node against moving; fixed also holds it against turning.' },
            },
            ['node', 'restrain'],
          ),
        },
        loads: {
          type: 'array',
          description: 'The loads, each on one node.',
          items: objectSchema(
            {
              node: { type: 'string', description: 'The id of the loaded node.' },
              forceN: vectorSchema(3, 'A force [x, y, z] in newtons, in world axes (Z up).'),
              weight: objectSchema(
                {
                  value: { type: 'number', description: 'The size of the weight, in the unit below.' },
                  unit: { type: 'string', enum: Object.keys(WEIGHT_UNITS), description: 'N (newtons), kg or lb; a mass is read as its weight under standard gravity, and acts straight down.' },
                },
                ['value', 'unit'],
                'A weight hanging on the node: in N, kg or lb, acting straight down.',
              ),
            },
            ['node'],
          ),
        },
        plane: { type: 'string', enum: ['xy', 'xz', 'yz'], description: 'Optional: solve a flat model in this plane, with every node on it.' },
      },
      ['nodes', 'members', 'supports'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const nodes = Array.isArray(input.nodes) ? input.nodes : []
      const members = Array.isArray(input.members) ? input.members : []
      if (nodes.length > LIMITS.frameNodes) {
        return { error: `analyse_frame takes at most ${LIMITS.frameNodes} nodes; ${nodes.length} were given. Model the frame with fewer joints (a stool needs 8).` }
      }
      if (members.length > LIMITS.frameMembers) {
        return { error: `analyse_frame takes at most ${LIMITS.frameMembers} members; ${members.length} were given. Model the frame with fewer members.` }
      }
      const positions = new Map(nodes.map((/** @type {any} */ node) => [node?.id, node?.positionMm]))

      /** @type {Record<string, { endCondition: string, factor: number, assumed: string }>} */
      const ends = {}
      /** @type {Record<string, any>} */
      const sectionNotes = {}
      /** @type {Record<string, any>} */
      const materials = {}
      const solverMembers = []
      for (const member of members) {
        const id = member?.id
        if (member.endCondition !== undefined && !Object.hasOwn(END_CONDITIONS, member.endCondition)) {
          return { error: `Member ${id} has the end condition "${member.endCondition}"; use one of ${Object.keys(END_CONDITIONS).join(', ')}, or leave it out.` }
        }
        const given = member.endCondition !== undefined
        const endCondition = member.endCondition ?? 'pinned-pinned'
        const factor = END_CONDITIONS[/** @type {keyof typeof END_CONDITIONS} */ (endCondition)]
        ends[id] = {
          endCondition,
          factor,
          assumed: given
            ? `Buckling read as ${endCondition} (K = ${factor}), as stated for this member.`
            : `The end condition was not given, so buckling is read as pinned-pinned (K = 1), the usual conservative choice for a leg of unknown fixity; ask how its ends are held and pass endCondition.`,
        }

        const materialId = member.material ?? DEFAULT_MATERIAL
        const material = materialOf(materialId)
        if (!material.ok) return { error: `Member ${id}: ${material.reason}` }
        materials[materialId] = { modulusMPa: material.material.modulusMpa.value, poissonRatio: POISSON_RATIO }

        /** @type {any} */
        let section = member.section
        /** @type {Vec3 | undefined} */
        let orientation
        if (member.body !== undefined) {
          const start = positions.get(member.start)
          const end = positions.get(member.end)
          if (!Array.isArray(start) || !Array.isArray(end)) {
            return { error: `Member ${id} names the node "${String(positions.has(member.start) ? member.end : member.start)}", and there is no such node.` }
          }
          const fromBody = sectionFromBody(ctx.document, id, member.body, /** @type {Vec3} */ (start), /** @type {Vec3} */ (end))
          if ('error' in fromBody) return { error: fromBody.error }
          section = fromBody.section
          orientation = fromBody.orientation
        } else if (section === undefined) {
          return { error: `Member ${id} needs the body it stands for (body, an id from describe_scene) or explicit section sizes (section).` }
        }
        sectionNotes[id] = member.body !== undefined ? { source: 'body', body: member.body } : { source: 'given' }
        const { fromBody: _body, ...forSolver } = section
        solverMembers.push({
          id,
          start: member.start,
          end: member.end,
          kind: member.kind,
          section: forSolver,
          material: materialId,
          ...(orientation === undefined ? {} : { orientation }),
        })
      }

      const loads = (Array.isArray(input.loads) ? input.loads : []).map((/** @type {any} */ load) => {
        const force = load.forceN === undefined ? [0, 0, 0] : [...load.forceN]
        if (load.weight !== undefined) force[2] -= load.weight.value * WEIGHT_UNITS[/** @type {keyof typeof WEIGHT_UNITS} */ (load.weight.unit)]
        return { node: load.node, forceN: force }
      })

      const solved = solveFrame({
        nodes,
        members: solverMembers,
        supports: input.supports ?? [],
        loads,
        materials,
        ...(input.plane === undefined ? {} : { plane: input.plane }),
      })
      if (!solved.ok) return { error: solved.reason }

      /** @type {Record<string, any>} */
      const out = {}
      let worst = null
      for (const [id, result] of Object.entries(solved.result.members)) {
        const end = ends[id]
        const critical = result.buckling.criticalLoadN === null ? null : result.buckling.criticalLoadN / end.factor ** 2
        const compressed = result.buckling.margin !== null
        const margin = compressed && critical !== null ? critical / -result.axialN : null
        const section = solverMembers.find((entry) => entry.id === id)?.section
        const area = /** @type {any} */ (section).shape === undefined ? /** @type {any} */ (section).areaMm2 : undefined
        out[id] = {
          kind: result.kind,
          lengthMm: result.lengthMm,
          axialN: result.axialN,
          axialState: result.axialN < 0 ? 'compression' : 'tension',
          shearN: result.shearN,
          maxMomentNmm: result.maxMomentNmm,
          torsionNmm: result.torsionNmm,
          section: { ...sectionNotes[id], ...(area === undefined ? {} : { areaMm2: area }), ...(sectionNotes[id].source === 'body' ? { secondMomentMm4: Math.min(/** @type {any} */ (section).secondMomentYMm4, /** @type {any} */ (section).secondMomentZMm4) } : {}) },
          buckling: { endCondition: end.endCondition, effectiveLengthFactor: end.factor, criticalLoadN: critical, margin, assumed: end.assumed },
        }
        if (margin !== null && (worst === null || margin < worst.margin)) worst = { id, margin, endCondition: end.endCondition }
      }

      const compressions = Object.entries(out).filter(([, entry]) => entry.axialState === 'compression')
      const heaviest = compressions.sort((p, q) => p[1].axialN - q[1].axialN)[0]
      const summary =
        (heaviest === undefined ? 'No member is in compression. ' : `Largest compression: ${heaviest[0]}, ${text(-heaviest[1].axialN)} N. `) +
        (worst === null ? 'No buckling margin applies.' : `Lowest buckling margin ${text(worst.margin)} (${worst.id}, ${worst.endCondition}), no safety factor.`)

      return rounded({
        members: out,
        reactions: solved.result.reactions,
        nodes: solved.result.nodes,
        summary,
        method: solved.method,
        assumptions: [
          ...solved.assumptions,
          'The buckling end condition of each member is stated in its own result; the solver’s K = 1 is rescaled to it.',
          `Every member's modulus is the printed in-plane value from the material table and its Poisson's ratio is taken as ${POISSON_RATIO}; a member whose load runs across the layers is less stiff.`,
          'A member named by body takes its section from a cut square to the member through the body’s centre, held constant along the member; its torsion constant is the polar moment.',
        ],
        notChecked: solved.notChecked,
        safetyFactorApplied: false,
      })
    },
  }
}

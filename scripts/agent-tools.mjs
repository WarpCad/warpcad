// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — a Node build script, not part of the app's typechecked `src/` (a spec imports it).
//
// The generated parts of `docs/agent-tools.md` (`warpcad.github.io TODO/docs-058`): one entry per
// tool in the registry, and the parameters of every shape and operation `create` and `operate`
// take. The prose around the marker comments is written by hand and never overwritten.
// `scripts/agent-tools.spec.js` fails when the committed page differs from what this writes, when a
// tool has no example or no error case, or when an optional parameter has no stated default.
//
//     npm run docs:agent               write it (after scripts/agent-docs.mjs)
//     node scripts/agent-tools.mjs --check   exit 1 when it is stale
//
// The error messages on the page are not typed: each case is run against a small project and the
// page prints what the tool returned. Pure functions over the registry; no Vite, no DOM.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { LIVE_BROWSER_TOOLS, WEBMCP_WITHHELD, createToolRegistry } from '../src/ai/tools/index.js'
import { creatableOps } from '../src/ai/tools/create.js'
import { createTurn } from '../src/ai/tools/limits.js'
import { OPERATIONS } from '../src/ai/tools/operate.js'
import { paramsSchemaFor } from '../src/ai/tools/schema.js'
import { PAGED_TOOLS } from '../src/ai/webmcp/toolShape.js'
import { createDocument } from '../src/core/document.js'
import { EXTRUSION_DEFAULTS } from '../src/sketch/profile.js'
import { registry as kernelRegistry } from '../src/core/kernel/registry.js'
import { EXAMPLES as GUIDE_EXAMPLES, escapeMarkdown, fenced, formatJson, spliceGenerated, typeOf } from './agent-docs.mjs'

const SCRIPT = 'agent-tools.mjs'
const SKETCH_OP = 'primitive.sketch'

/** One example call per tool: the guide's, plus the tools only the in-app Assistant or live MCP has. */
export const EXAMPLES = Object.freeze({
  ...GUIDE_EXAMPLES,
  capture_view: { view: 'iso', highlight: ['bool-abcdef-4'], width: 768 },
  get_reference_image: { sliceId: 'attachment-1' },
  set_reference_scale: { sliceId: 'attachment-1', fromPx: [120, 340], toPx: [920, 340], distanceMm: 85, label: 'board length' },
  locate_in_image: { sliceId: 'attachment-1', query: 'mounting holes', boxesPx: [[132, 352, 168, 388]] },
  save_to_library: { id: 'group-abcdef-4', name: 'Pi 7 board' },
})

const NONE = 'none'
const UNCHANGED = 'left as it is'
const WHOLE_BODY = 'the whole body'

/**
 * What an optional parameter does when a call leaves it out: `tool.param` (nested as
 * `tool.param.field`), or `op.param` for an `operate` op. The spec fails when an optional
 * parameter is missing here, or an entry no longer matches one.
 */
export const DEFAULTS = Object.freeze({
  'apply_records.prompt': 'the prompt already recorded, if any',
  'capture_view.ids': 'every body on screen',
  'capture_view.highlight': NONE,
  'capture_view.section': 'no cut',
  'capture_view.overlaps': NONE,
  'capture_view.tilt': 'nothing tilted',
  'capture_view.width': '`768`',
  'capture_view.overlay': NONE,
  'capture_view.sliceId': 'the most recently scaled image',
  'capture_view.marker': 'no marker',
  'capture_view.marker.label': 'no label',
  'capture_view.marker.pathsMm': 'no outlines',
  'capture_view.field': 'no analysis colours',
  'check_clearance.a': 'needed unless `tilt` is given',
  'check_clearance.aPieces': WHOLE_BODY,
  'check_clearance.b': 'needed unless `tilt` is given',
  'check_clearance.bPieces': WHOLE_BODY,
  'check_clearance.includeHidden': '`false`',
  'check_clearance.tilt': 'no tilt test',
  'check_clearance.tilt.angleDeg': 'sweeps -45° to 45°',
  'check_clearance.tilt.includeHidden': 'the outer `includeHidden`',
  'check_printability.buildVolumeMm': 'the project’s build volume, else `[220,220,250]`',
  'check_printability.minWallMm': '`1.2`',
  'check_printability.nozzleMm': '`0.4`',
  'analyse_frame.members.section.shape': 'the properties below are used instead',
  'analyse_frame.members.section.diameterMm': 'needed when `shape` is `circle`',
  'analyse_frame.members.section.widthMm': 'needed when `shape` is `rectangle`',
  'analyse_frame.members.section.depthMm': 'needed when `shape` is `rectangle`',
  'analyse_frame.members.section.areaMm2': 'needed when there is no `shape`',
  'analyse_frame.members.section.secondMomentYMm4': 'needed for a `beam` when there is no `shape`',
  'analyse_frame.members.section.secondMomentZMm4': 'needed for a `beam` when there is no `shape`',
  'analyse_frame.members.section.torsionConstantMm4': 'needed for a `beam` when there is no `shape`',
  'analyse_frame.loads.forceN': 'no force; give `weight` or this',
  'analyse_frame.loads.weight': 'no weight; give `forceN` or this',
  'analyse_frame.loads': 'no loads: the frame is solved with nothing on it',
  'analyse_frame.plane': 'a 3D model',
  'analyse_frame.members.kind': '`beam`',
  'analyse_frame.members.body': 'explicit `section` sizes; one of the two is needed',
  'analyse_frame.members.section': 'the body’s own section; one of the two is needed',
  'analyse_frame.members.material': '`pla`',
  'analyse_frame.members.endCondition': '`pinned-pinned`, and the result says so',
  'analyse_stress.fixed': 'refused: with nothing held the part would fly away, so it asks, never guesses',
  'analyse_stress.fixed.side': 'the point `atMm`; one of the two is needed',
  'analyse_stress.fixed.atMm': 'the `side`; one of the two is needed',
  'analyse_stress.fixed.normal': 'every surface near the point',
  'analyse_stress.fixed.radiusMm': 'two mesh cells',
  'analyse_stress.fixed.fix': 'all three axes: a clamp',
  'analyse_stress.loads': 'refused for `static`; unused for `modal`',
  'analyse_stress.loads.side': 'the point `atMm`; one of the two is needed',
  'analyse_stress.loads.atMm': 'the `side`; one of the two is needed',
  'analyse_stress.loads.normal': 'every surface near the point',
  'analyse_stress.loads.radiusMm': 'two mesh cells',
  'analyse_stress.loads.direction': '`[0,0,-1]`: straight down, a weight',
  'analyse_stress.pointMasses': NONE,
  'analyse_stress.pointMasses.side': 'the point `atMm`; one of the two is needed',
  'analyse_stress.pointMasses.atMm': 'the `side`; one of the two is needed',
  'analyse_stress.pointMasses.normal': 'every surface near the point',
  'analyse_stress.pointMasses.radiusMm': 'two mesh cells',
  'analyse_stress.modeCount': '`6`',
  'analyse_stress.material': '`pla`, and the result says it was assumed',
  'analyse_stress.buildDirection': '`[0,0,1]`: printed as it sits',
  'analyse_stress.cellCount': '`30000` for `static`, `8000` for `modal`',
  'analyse_wing.sparId': 'no spar: the loads are given and the spar is not checked',
  'analyse_wing.spanMm': 'twice the body’s own span, and the result says to pass the real one',
  'analyse_wing.airspeedMPerS': 'assumed: the speed at which the pull-up needs a lift coefficient of `0.6`, and the result says so',
  'analyse_wing.maxLiftCoefficient': '`1.2`, assumed, and the result says so',
  'analyse_wing.material': '`pla`, and the result says it was assumed',
  'analyse_wing.buildDirection': '`[0,0,1]`: printed as it sits',
  'analyse_hull.masses.positionMm': 'the mass’s `bodyId` body’s centre; with neither, the hull’s own centre',
  'analyse_hull.masses.bodyId': '`positionMm`; with neither, the hull’s own centre',
  'analyse_hull.water': '`fresh` (1000 kg/m³), and the result says it was assumed',
  'analyse_hull.speedMPerS': 'hull speed, and the result says so',
  'analyse_tipping.masses': 'a uniform solid: the centre of mass is the body’s centroid, and the result says so',
  'analyse_tipping.masses.positionMm': 'the mass’s `bodyId` body’s centre; with neither, the part’s own centre',
  'analyse_tipping.masses.bodyId': '`positionMm`; with neither, the part’s own centre',
  'lighten_part.fixed': 'refused: with nothing held the part would fly away, so it asks, never guesses',
  'lighten_part.fixed.side': 'the point `atMm`; one of the two is needed',
  'lighten_part.fixed.atMm': 'the `side`; one of the two is needed',
  'lighten_part.fixed.normal': 'every surface near the point',
  'lighten_part.fixed.radiusMm': 'two mesh cells',
  'lighten_part.fixed.fix': 'all three axes: a clamp',
  'lighten_part.loads': 'refused: with no load any shape is as good as another, so it asks',
  'lighten_part.loads.side': 'the point `atMm`; one of the two is needed',
  'lighten_part.loads.atMm': 'the `side`; one of the two is needed',
  'lighten_part.loads.normal': 'every surface near the point',
  'lighten_part.loads.radiusMm': 'two mesh cells',
  'lighten_part.loads.direction': '`[0,0,-1]`: straight down, a weight',
  'lighten_part.keep': 'refused: without kept faces the optimiser may remove the faces the part is fixed by, so it asks',
  'lighten_part.keep.side': 'the point `atMm`; one of the two is needed',
  'lighten_part.keep.atMm': 'the `side`; one of the two is needed',
  'lighten_part.keep.normal': 'every surface near the point',
  'lighten_part.keep.radiusMm': 'two mesh cells',
  'lighten_part.target.volumeFraction': 'the `mass`; exactly one of the two is needed',
  'lighten_part.target.mass': 'the `volumeFraction`; exactly one of the two is needed',
  'lighten_part.material': '`pla`, and the result says it was assumed',
  'lighten_part.buildDirection': '`[0,0,1]`: printed as it sits',
  'lighten_part.maxOverhangDeg': '`45` degrees from the build direction',
  'lighten_part.cellCount': '`3000`',
  'lighten_part.maxIterations': '`80`',
  'lighten_part.holdsPerson': '`false`',
  'lighten_part.overhead': '`false`',
  'analyse_stress.holdsPressure': '`false`',
  'analyse_stress.holdsPerson': '`false`',
  'analyse_stress.overhead': '`false`',
  'check_strength.heldAtMm': 'refused for every case but `gear_tooth` and `pressure`: it asks, never guesses',
  'check_strength.loadAtMm': 'refused for every case but `gear_tooth`: it asks, never guesses',
  'check_strength.load': 'refused for a force case (`cantilever`, `beam`, `column`; `gear_tooth` without `torqueNmm`)',
  'check_strength.loadDirection': '`[0,0,-1]`: straight down, a weight',
  'check_strength.deflectionMm': 'refused for `snap_fit`; unused otherwise',
  'check_strength.endCondition': 'refused for `column`: never assumed; unused otherwise',
  'check_strength.pressure': 'refused for `pressure`; unused otherwise',
  'check_strength.axisDirection': 'refused for `pressure`; unused otherwise',
  'check_strength.torqueNmm': 'the tooth load comes from `load`',
  'check_strength.buildDirection': '`[0,0,1]`: printed as it sits',
  'check_strength.holdsPerson': '`false`',
  'check_strength.overhead': '`false`',
  'list_print_materials.material': 'every material in the table',
  'list_print_materials.buildDirection': 'no orientation: the layer-plane figures only',
  'list_print_materials.loadDirection': 'no orientation: the layer-plane figures only',
  'copy.part': WHOLE_BODY,
  'copy.name': 'the next numbered name',
  'copy.positionMm': 'where the source stands',
  'create.params': 'the op’s own defaults',
  'create.name': 'the next numbered name, such as `Cube 1`',
  'define_formula.label': NONE,
  'define_formula.description': NONE,
  'define_formula.unit': 'no unit label',
  'define_formula.min': 'no lower limit',
  'define_formula.max': 'no upper limit',
  'define_variable.label': NONE,
  'define_variable.description': NONE,
  'define_variable.unit': 'no unit label',
  'define_variable.min': 'no lower limit',
  'define_variable.max': 'no upper limit',
  'define_variable.options': 'required for kind `enum`',
  'delete_bodies.part': 'whole bodies are removed',
  'delete_bodies.repeats': 'nothing is deleted if Repeats follow; the reply lists them',
  'delete_variable.keepValues': '`false`',
  'describe_step.part': WHOLE_BODY,
  'describe_variable.label': UNCHANGED,
  'describe_variable.description': UNCHANGED,
  'evaluate_formula.at': 'the end of History',
  'get_reference_image.sliceId': 'lists the images',
  'list_ops.detail': '`"full"`',
  'list_ops.ops': 'every op',
  'list_ops.kind': 'both kinds',
  'list_variables.id': 'every variable, with no slot list',
  'operate.params': 'the op’s own defaults',
  'operate.operands.pieces': WHOLE_BODY,
  'set_color.color': UNCHANGED,
  'set_color.opacity': UNCHANGED,
  'set_color.part': WHOLE_BODY,
  'set_params.part': WHOLE_BODY,
  'set_reference_scale.label': NONE,
  'set_reference_scale.checks': 'no cross-check',
  'stage_gist_files.files.ids': 'every body on screen (`stl` only)',
  'stage_gist_files.files.name': 'the project’s name for an STL, `notes` for a note',
  'stage_gist_files.files.text': 'required for a `note`',
  'group.assemble.names': 'each body’s own name',
  'group.merge.members': 'every body with parts merges; a plain solid becomes one part named after its body',
  'group.snap.deltaMm': '`0`',
  'group.align.deltaMm': '`0`',
  'modify.fit.keepAspectRatio': '`false`',
  'modify.bisect.angleDeg': '`0`, a straight cut',
  'modify.bisect.rotateAxis': '`y` for an `x` cut, `x` for a `y` or `z` cut',
  'modify.bisect.rotateOffsetMm': 'the third axis’s centre',
  'modify.splitWithJoint.joint': '`"pins"`',
  'modify.splitWithJoint.jointOptions': 'the joint’s own sizes',
  'modify.splitWithJoint.clearanceMm': '`0.2`',
  'modify.splitWithJoint.names': '`["A","B"]`',
  'modify.splitWithJoint.placements': 'connectors are placed by `joint`',
  'transform.mirror.planeMm': 'through the body’s own centre',
})

/** Units that neither the parameter's name nor its description says outright. */
const UNITS = Object.freeze({
  'create.params': 'mm, degrees',
  'operate.params': 'mm, degrees',
  'set_color.opacity': '0.1 to 1',
  'define_variable.value': 'the variable’s unit',
  'define_variable.min': 'the variable’s unit',
  'define_variable.max': 'the variable’s unit',
  'set_variable.value': 'the variable’s unit',
  'define_formula.min': 'the result’s unit',
  'define_formula.max': 'the result’s unit',
  'set_params.params': 'the setting’s own',
  'analyse_frame.members.section.areaMm2': 'mm²',
  'analyse_frame.members.section.secondMomentYMm4': 'mm⁴',
  'analyse_frame.members.section.secondMomentZMm4': 'mm⁴',
  'analyse_frame.members.section.torsionConstantMm4': 'mm⁴',
  'analyse_frame.loads.forceN': 'N',
  'analyse_frame.loads.weight.value': '`weight.unit` (N, kg or lb)',
  'analyse_wing.loadFactor': 'g: the lift as a multiple of the weight',
  'analyse_wing.buildDirection': 'a direction, any length',
  'analyse_hull.masses.massKg': 'kg',
  'analyse_hull.masses.positionMm': 'mm, world axes',
  'analyse_hull.speedMPerS': 'm/s',
  'analyse_tipping.masses.massKg': 'kg',
  'analyse_tipping.masses.positionMm': 'mm, world axes',
  'check_strength.load.value': '`load.unit` (N, kg or lb)',
  'check_strength.pressure.value': '`pressure.unit` (MPa, bar, kPa or psi)',
  'check_strength.torqueNmm': 'N·mm',
  'check_strength.loadDirection': 'a direction, any length',
  'check_strength.axisDirection': 'a direction, any length',
  'check_strength.buildDirection': 'a direction, any length',
})

/**
 * @param {string} key `tool.param` or `op.param`
 * @param {string} name
 * @param {any} schema
 * @returns {string}
 */
function unitOf(key, name, schema) {
  if (Object.hasOwn(UNITS, key)) return UNITS[key]
  const about = schema.description ?? ''
  if (/Mm3$/.test(name)) return 'mm³'
  if (/Mm$/.test(name) || /millimetre/i.test(about)) return 'mm'
  if (/Deg$/.test(name) || /degrees/i.test(about)) return 'degrees'
  if (/Px$/.test(name) || /image width in pixels/i.test(about)) return 'px'
  if (schema.type === 'integer' || /a whole number|\(a count\)/i.test(about)) return 'count'
  return '—'
}

/** A description as the page prints it: without the backlog ids some schemas carry. */
const clean = (/** @type {string} */ text) => text.replace(/\s*\(TODO\/[^)]*\)/g, '')

/** A table cell: the type, with a long list of choices left to the description. */
function typeCell(schema) {
  const type = typeOf(schema)
  return type.length > 160 ? `one of ${schema.enum.length} values` : type
}

/**
 * The fields inside an object or array-of-objects parameter, depth first. `params` is left out:
 * it is described per op.
 *
 * @param {any} schema
 * @param {string} prefix
 * @returns {{ path: string, name: string, schema: any, required: boolean }[]}
 */
function fieldsOf(schema, prefix = '') {
  const object = schema.type === 'array' ? schema.items : schema
  const required = new Set(object?.required ?? [])
  return Object.entries(object?.properties ?? {}).flatMap(([name, child]) => {
    if (name === 'rationale') return []
    const path = prefix === '' ? name : `${prefix}.${name}`
    const nested = name === 'params' || child.anyOf !== undefined ? [] : fieldsOf(child, path)
    return [{ path, name, schema: child, required: required.has(name) }, ...nested]
  })
}

/**
 * Every optional parameter the page must give a default for.
 *
 * @param {{ tools: readonly any[] }} registry
 * @returns {string[]}
 */
export function optionalParamKeys(registry = createToolRegistry()) {
  const tools = registry.tools.flatMap((tool) =>
    fieldsOf(tool.inputSchema)
      .filter((field) => !field.required)
      .map((field) => `${tool.name}.${field.path}`),
  )
  const ops = Object.entries(OPERATIONS).flatMap(([op, spec]) => {
    const required = new Set(spec.params.required ?? [])
    return Object.keys(spec.params.properties ?? {})
      .filter((name) => !required.has(name))
      .map((name) => `${op}.${name}`)
  })
  return [...tools, ...ops]
}

/** @param {string[][]} rows */
function table(rows) {
  const head = ['| Parameter | Type | Unit | Default | What it is |', '|---|---|---|---|---|']
  return [...head, ...rows.map((cells) => `| ${cells.join(' | ')} |`)].join('\n')
}

/**
 * @param {string} key
 * @param {{ path: string, name: string, schema: any, required: boolean }} field
 * @param {string | undefined} fallback The default when the field is optional and not in {@link DEFAULTS}.
 */
function row(key, field, fallback) {
  const about = escapeMarkdown(clean(field.schema.description ?? '')) || '—'
  const omitted = field.required ? 'required' : (DEFAULTS[key] ?? fallback ?? '—')
  return [`\`${field.path}\``, typeCell(field.schema), unitOf(key, field.name, field.schema), omitted, about]
}

// --- errors --------------------------------------------------------------

const CUBE = 'cuboid-abcdef-1'
const CYLINDER = 'cylinder-abcdef-2'
const MISSING = 'cuboid-abcdef-99'
const NO_IMAGE = 'attachment-1'

/** Built once: deriving every op's schema is the slow part. */
let shared
const sharedRegistry = () => (shared ??= createToolRegistry())

/**
 * The project every error case runs against: a 40 × 30 × 10 mm cube, a cylinder, and a variable
 * `wall` (2 mm, 1 to 5) that sets the cube's height.
 */
function fixture() {
  // A fixed replica id makes every id in the messages the same on every run.
  const document = createDocument({ replica: 'abcdef' })
  const registry = sharedRegistry()
  const context = () => ({
    document,
    origin: 'ai',
    live: true,
    turn: createTurn(),
    capture: {},
    selection: { ids: () => [], select: () => {} },
  })
  for (const [tool, input] of [
    ['create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [40, 30, 10] } }],
    ['create', { op: 'primitive.cylinder', positionMm: [0, 0, 0], params: { diameter: 10, height: 20 } }],
    ['define_variable', { name: 'wall', kind: 'number', value: 2, unit: 'mm', min: 1, max: 5 }],
    ['bind_param', { id: CUBE, path: 'size.2', name: 'wall' }],
  ]) {
    const result = registry.run(context(), tool, input)
    if (result.error !== undefined) throw new Error(`fixture: ${tool} failed: ${result.error}`)
  }
  return { document, registry, context }
}

const unknownBody = (/** @type {Record<string, any>} */ input) => ({ when: 'An id that is not in the project', input })

/** @type {Readonly<Record<string, { when: string, input: any, shown?: any, origin?: string }[]>>} */
const ERROR_CASES = Object.freeze({
  apply_records: [
    {
      when: 'A step names a later step. Nothing from the call is applied',
      input: {
        steps: [
          { create: { op: 'primitive.cuboid', positionMm: [0, 0, 0] } },
          { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: '@3' }] } },
        ],
      },
    },
  ],
  analyse_frame: [
    {
      when: 'A member naming a body that is not there',
      input: {
        nodes: [
          { id: 'a', positionMm: [0, 0, 0] },
          { id: 'b', positionMm: [0, 0, 100] },
        ],
        members: [{ id: 'leg', start: 'a', end: 'b', body: MISSING }],
        supports: [{ node: 'a', restrain: 'fixed' }],
      },
    },
  ],
  analyse_stress: [
    {
      when: 'Nothing fixed: the part would fly away, so it asks where it is held rather than guess',
      input: { ids: [CUBE], mode: 'static', loads: [{ side: 'plusX', force: { value: 20, unit: 'N' } }] },
    },
    { when: 'A static analysis with no load', input: { ids: [CUBE], mode: 'static', fixed: [{ side: 'minusX' }] } },
  ],
  analyse_wing: [
    { when: 'A body too short and fat to be a wing', input: { ids: [CUBE], massKg: 1, loadFactor: 4 } },
    { when: 'A span that is not a length: the real span is the user’s to give', input: { ids: [CUBE], massKg: 1, loadFactor: 4, spanMm: -5 } },
  ],
  analyse_hull: [
    { when: 'Masses whose centre is outside the hull: the weight must be inboard', input: { ids: [CUBE], masses: [{ massKg: 1, positionMm: [5000, 0, 0] }] } },
    { when: 'A mass that is not a weight', input: { ids: [CUBE], masses: [{ massKg: -1 }] } },
  ],
  analyse_tipping: [
    { when: 'A mass placed at a body that is not there (a stale id)', input: { ids: [CUBE], masses: [{ massKg: 1 }, { massKg: 0.5, bodyId: MISSING }] } },
    { when: 'No body named: it reads exactly one', input: { ids: [] } },
  ],
  lighten_part: [
    {
      when: 'Nothing fixed: the part would fly away, so it asks where it is held rather than guess',
      input: { ids: [CUBE], loads: [{ side: 'minusY', force: { value: 50, unit: 'lb' } }], keep: [{ side: 'plusY' }], target: { volumeFraction: 0.4 } },
    },
    {
      when: 'A target that is not lighter than the body',
      input: { ids: [CUBE], fixed: [{ side: 'plusY' }], loads: [{ side: 'minusY', force: { value: 50, unit: 'lb' } }], keep: [{ side: 'plusY' }], target: { volumeFraction: 1.5 } },
    },
  ],
  bind_param: [{ when: 'A slot the step does not have', input: { id: CUBE, path: 'size.9', name: 'wall' } }],
  capture_view: [unknownBody({ view: 'iso', ids: [MISSING] })],
  check_clearance: [unknownBody({ a: CUBE, b: MISSING })],
  check_printability: [unknownBody({ ids: [MISSING] })],
  check_strength: [
    { when: 'No support given: it asks where the part is held rather than guess', input: { ids: [CUBE], loadCase: 'cantilever', loadAtMm: [20, 0, 5], load: { value: 2, unit: 'kg' } } },
    { when: 'Two bodies at once', input: { ids: [CUBE, CYLINDER], loadCase: 'cantilever', heldAtMm: [[-20, 0, 5]], loadAtMm: [20, 0, 5], load: { value: 2, unit: 'kg' } } },
  ],
  copy: [unknownBody({ id: MISSING })],
  create: [{ when: 'A size that cannot be built', input: { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [-1, 2, 3] } } }],
  define_formula: [{ when: 'A formula that reads a body that is not there', input: { name: 'gap', formula: 'Nope.width + 1' } }],
  define_variable: [{ when: 'A name already taken', input: { name: 'wall', kind: 'number', value: 3 } }],
  delete_bodies: [unknownBody({ ids: [MISSING] })],
  delete_variable: [{ when: 'Something still reads the variable', input: { name: 'wall' } }],
  describe_body: [unknownBody({ id: MISSING })],
  describe_step: [unknownBody({ id: MISSING })],
  describe_variable: [{ when: 'A variable that does not exist', input: { name: 'nope', label: 'Width' } }],
  evaluate_formula: [{ when: 'A formula with no value', input: { formula: '1 / 0' } }],
  get_reference_image: [{ when: 'No such image', input: { sliceId: NO_IMAGE } }],
  list_print_materials: [{ when: 'A material that is not in the table', input: { material: 'unobtainium' } }],
  list_ops: [{ when: 'An op that is not in the catalogue', input: { ops: ['primitive.cube'] } }],
  list_variables: [unknownBody({ id: MISSING })],
  locate_in_image: [{ when: 'No such image', input: { sliceId: NO_IMAGE, query: 'holes', boxesPx: [[0, 0, 1, 1]] } }],
  measure: [unknownBody({ ids: [MISSING] })],
  operate: [{ when: 'Too few operands', input: { op: 'boolean.subtract', operands: [{ id: CUBE }] } }],
  record_prompt: [{ when: 'An empty prompt', input: { prompt: '   ' }, origin: 'mcp' }],
  record_response: [{ when: 'No prompt has been recorded', input: { response: 'Done.' }, origin: 'mcp' }],
  rename_variable: [{ when: 'A variable that does not exist', input: { from: 'nope', to: 'width' } }],
  repeat: [{ when: 'A part the seed body does not have', input: { source: CYLINDER, seedBody: CUBE, seedPart: 'hole1', targets: ['hole2'] } }],
  save_to_library: [unknownBody({ id: MISSING, name: 'My part' })],
  select: [unknownBody({ ids: [MISSING] })],
  set_color: [{ when: 'Neither a colour nor an opacity', input: { id: CUBE } }],
  set_condition: [unknownBody({ ids: [MISSING], when: null })],
  set_description: [
    {
      when: 'A description far over the cap',
      input: { description: 'x'.repeat(64_001) },
      shown: { description: '(64,001 characters)' },
    },
  ],
  set_formula: [{ when: 'The name holds a plain value', input: { name: 'wall', formula: '2' } }],
  set_params: [{ when: 'A setting the body does not have', input: { id: CUBE, params: [{ name: 'radius', value: 2 }] } }],
  set_reference_scale: [{ when: 'No such image', input: { sliceId: NO_IMAGE, fromPx: [0, 0], toPx: [10, 0], distanceMm: 10 } }],
  set_variable: [{ when: 'A value outside the variable’s range', input: { name: 'wall', value: 50 } }],
  stage_gist_files: [{ when: 'An id that is not in the project', input: { files: [{ kind: 'stl', ids: [MISSING] }] } }],
  unbind_param: [{ when: 'A slot that is not bound', input: { id: CUBE, path: 'size.0' } }],
})

/** Tools whose only refusals are the shared ones (bad input, not offered, a cap). */
export const NO_OWN_ERRORS = Object.freeze(['describe_scene', 'get_publish_readiness', 'get_selection', 'get_timeline', 'set_project_name'])

/** @param {string} name */
export const errorCasesFor = (name) => ERROR_CASES[name] ?? []

/**
 * Run one case against a fresh fixture.
 *
 * @param {string} name
 * @param {{ input: any, origin?: string }} errorCase
 * @returns {{ result: Record<string, any>, wrote: boolean }}
 */
export function runErrorCase(name, errorCase) {
  const { document, registry, context } = fixture()
  const before = JSON.stringify(document.entries)
  const result = registry.run({ ...context(), origin: errorCase.origin ?? 'ai' }, name, errorCase.input)
  return { result, wrote: JSON.stringify(document.entries) !== before }
}

// --- rendering -----------------------------------------------------------

/** Which clients are offered a tool, in words. */
function offeredTo(tool) {
  const live = LIVE_BROWSER_TOOLS.includes(tool.name)
  const list = []
  if (tool.transports.includes('mcp')) list.push('MCP')
  else if (live) list.push('MCP with an open tab (live mode)')
  if ((tool.transports.includes('mcp') || live) && !WEBMCP_WITHHELD.includes(tool.name)) list.push('WebMCP')
  if (tool.transports.includes('ai')) list.push('the in-app Assistant')
  return list.join(', ')
}

/** @param {any} tool */
function renderErrors(tool) {
  const cases = errorCasesFor(tool.name)
  if (cases.length === 0) return 'Errors it returns: none of its own, only [the ones every tool can return](#answers-and-errors).'
  return cases
    .map((errorCase) => {
      const { result } = runErrorCase(tool.name, errorCase)
      const { scene: _scene, ...answer } = result
      const call = JSON.stringify(errorCase.shown ?? errorCase.input)
      return `An error it returns. ${escapeMarkdown(errorCase.when)}, \`${call}\`, is answered with:\n\n${fenced(formatJson(answer))}`
    })
    .join('\n\n')
}

/** @param {any} tool */
function renderTool(tool) {
  const fields = fieldsOf(tool.inputSchema)
  const notes = [`Offered to: ${offeredTo(tool)}.`]
  if (Object.hasOwn(tool.inputSchema.properties ?? {}, 'rationale')) notes.push('Also takes an optional `rationale`.')
  if (PAGED_TOOLS[tool.name] !== undefined) notes.push('Over WebMCP it also takes `limit` and `offset`.')
  const example = EXAMPLES[tool.name]
  return [
    `### \`${tool.name}\``,
    escapeMarkdown(clean(tool.description)),
    `*${notes.join(' ')}*`,
    fields.length === 0 ? 'This tool takes no parameters.' : table(fields.map((field) => row(`${tool.name}.${field.path}`, field))),
    example === undefined ? '' : `Example call:\n\n${fenced(formatJson(example))}`,
    renderErrors(tool),
  ]
    .filter(Boolean)
    .join('\n\n')
}

/**
 * The index and one entry per tool, in the registry's order.
 *
 * @param {{ tools: readonly any[] }} [registry]
 * @returns {string}
 */
export function renderTools(registry = createToolRegistry()) {
  const index = registry.tools.map((tool) => `[\`${tool.name}\`](#${tool.name})`).join(', ')
  return [`${registry.tools.length} tools: ${index}.`, ...registry.tools.map(renderTool)].join('\n\n')
}

/** Fields inside a `create` param whose description states no default. */
const CREATE_FIELD_DEFAULTS = Object.freeze({
  'primitive.sketch.slices.offsetMm': 'no shift',
  'primitive.sketch.slices.rotateDeg': '`0`',
  'primitive.sketch.slices.referenceImage': 'no photo',
})

/**
 * The shapes a sketch's `anyOf` params may take, one row each: the outline kinds and the ways to
 * extrude, with each way's starting values.
 */
function renderSketchShapes(schema) {
  const fieldList = (branch) =>
    Object.keys(branch.properties)
      .filter((name) => name !== 'kind' && name !== 'method')
      .map((name) => `\`${name}\``)
      .join(', ')
  const profiles = schema.properties.slices.items.properties.profiles.items.anyOf
  const outlines = [
    'Each entry of `slices.profiles` is one of these outlines. `role` is `"solid"` (adds area) or `"hole"` (cuts it); lengths are millimetres.',
    '| `kind` | Fields |\n|---|---|\n' + profiles.map((branch) => `| \`${branch.properties.kind.const}\` | ${fieldList(branch)} |`).join('\n'),
  ]
  const methods = schema.properties.extrusion.anyOf.map((branch) => {
    const method = branch.properties.method.const
    const settings = Object.entries(EXTRUSION_DEFAULTS[method])
      .map(([name, value]) => `\`${name}\` (\`${JSON.stringify(value)}\`)`)
      .join(', ')
    return `| \`${method}\` | ${settings || 'none'} |`
  })
  return [
    ...outlines,
    '`extrusion` is `{ "method": ..., and that method’s settings }`. A setting left out takes the value in brackets.',
    `| \`method\` | Settings (starting value) |\n|---|---|\n${methods.join('\n')}`,
  ].join('\n\n')
}

/** The default of one `create` param: the registry's, else what its description says. */
function createDefault(value, schema) {
  if (value !== undefined) {
    const json = JSON.stringify(value)
    return json.length > 60 ? 'the sketch editor’s starter values' : `\`${json}\``
  }
  const stated = / Default (-?[\d.]+)\.$/.exec(schema.description ?? '')?.[1]
  return stated === undefined ? 'not set' : `\`${stated}\``
}

/** @param {string} op */
function renderCreateOp(op) {
  const { schema, defaults } = paramsSchemaFor(op)
  const rows = fieldsOf(schema).map((field) => {
    const top = field.path === field.name
    const key = `${op}.${field.path}`
    const inner = field.required ? 'required' : (CREATE_FIELD_DEFAULTS[key] ?? 'see the description')
    const omitted = top ? createDefault(defaults[field.name], field.schema) : inner
    return row(`${op}.${field.path}`, { ...field, required: false }, omitted)
  })
  return [
    `### \`${op}\``,
    `${escapeMarkdown(kernelRegistry[op].ui?.label ?? op)}.`,
    rows.length === 0 ? 'No parameters.' : table(rows),
    op === SKETCH_OP ? renderSketchShapes(schema) : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** @param {string} op */
function renderOperateOp(op) {
  const spec = OPERATIONS[op]
  const operands = String(kernelRegistry[op].operandCount)
  const count = operands === '1' ? 'One operand.' : operands === '2+' ? 'Two or more operands.' : `${operands} operands.`
  const rows = fieldsOf(spec.params).map((field) =>
    // A field inside an optional object has no default of its own to state.
    row(`${op}.${field.path}`, field, field.path === field.name ? undefined : 'see the description'),
  )
  return [
    `### \`${op}\``,
    `**${escapeMarkdown(spec.label)}.** ${escapeMarkdown(clean(spec.description))}${/exactly (one|two) operand/i.test(spec.description) ? '' : ` ${count}`}`,
    rows.length === 0 ? 'No parameters.' : table(rows),
  ].join('\n\n')
}

/**
 * Every `create` op, then every `operate` op, each with its parameters.
 *
 * @returns {string}
 */
export function renderOps() {
  return [
    '## Shapes `create` takes',
    'These are the values of `op` in `create`, and in a `create` step of `apply_records`. Each table is that op’s `params`. Where the shape goes is not a parameter: it is `positionMm`. A default of **not set** means the key is left out of the step and the shape is built as it is without it.',
    ...creatableOps(kernelRegistry).map(renderCreateOp),
    '## Operations `operate` takes',
    'These are the values of `op` in `operate`, and in an `operate` step of `apply_records`. Each table is that op’s `params`; the bodies it works on are `operands`.',
    ...Object.keys(OPERATIONS).map(renderOperateOp),
  ].join('\n\n')
}

/**
 * The page with both generated blocks rewritten.
 *
 * @param {string} page The page as it is on disk.
 * @param {{ registry?: any }} [options]
 * @returns {string}
 */
export function renderPage(page, { registry = createToolRegistry() } = {}) {
  return spliceGenerated(spliceGenerated(page, 'tools', renderTools(registry), SCRIPT), 'ops', renderOps(), SCRIPT)
}

const PAGE = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'agent-tools.md')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const had = readFileSync(PAGE, 'utf8')
  const next = renderPage(had)
  if (process.argv.includes('--check')) {
    if (had !== next) {
      console.error('docs/agent-tools.md is stale: run npm run docs:agent')
      process.exit(1)
    }
    console.log('agent tool reference is current')
  } else {
    if (had !== next) writeFileSync(PAGE, next)
    console.log(had === next ? 'agent tool reference already current' : 'agent tool reference written')
  }
}

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { boundsOf, volumeOf } from '../../core/kernel/group.js'
import { recordsForDrop } from '../../core/library.js'
import { fakeRegistry } from './__fixtures__/fakeRegistry.js'
import { fakeSelection, makeContext } from './__fixtures__/context.js'
import { LIVE_BROWSER_TOOLS, WEBMCP_WITHHELD, WRITE_ORIGINS, createToolRegistry } from './index.js'
import { LIMITS, createTurn } from './limits.js'

describe('a whole "cube, sphere, subtract" session through the registry, in plain Node', () => {
  for (const origin of /** @type {const} */ (['ai', 'mcp'])) {
    it(`builds the part and leaves a document the UI would have written (origin ${origin})`, () => {
      const tools = createToolRegistry()
      const document = createDocument({ replica: 'abcdef' })
      const ctx = makeContext({ document, origin, ...(origin === 'ai' ? { selection: fakeSelection() } : {}) })

      // 1. Look first: an empty scene.
      expect(tools.run(ctx, 'describe_scene', {})).toMatchObject({ count: 0 })

      // 2. What can be made, and what can be done to it.
      const ops = /** @type {any} */ (tools.run(ctx, 'list_ops', {}))
      expect(ops.create.map((/** @type {any} */ row) => row.op)).toContain('primitive.cuboid')
      expect(ops.operate.map((/** @type {any} */ row) => row.op)).toContain('boolean.subtract')

      // 3. A 20 mm cube resting on the grid at the origin.
      const cube = /** @type {any} */ (tools.run(ctx, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] } }))
      expect(cube.error).toBeUndefined()
      const cubeId = cube.applied[0].bodyId

      // 4. A 20 mm sphere centred on the cube's +X face.
      const sphere = /** @type {any} */ (tools.run(ctx, 'create', { op: 'primitive.sphere', positionMm: [10, 0, 0], params: { diameter: 20 } }))
      const sphereId = sphere.applied[0].bodyId
      expect(sphere.scene.count).toBe(2)

      // 5. Point at them for the human (browser only), then subtract.
      if (origin === 'ai') expect(tools.run(ctx, 'select', { ids: [cubeId, sphereId] })).toMatchObject({ ids: [cubeId, sphereId] })
      const cut = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'boolean.subtract', operands: [{ id: cubeId }, { id: sphereId }] }))
      expect(cut.error).toBeUndefined()
      expect(cut.scene.count).toBe(1)

      // The result: one body, the cube's box, with a hemisphere's worth of volume gone.
      const [body] = document.bodies()
      expect(body.op).toBe('boolean.subtract')
      const [min, max] = boundsOf(body.geometry)
      expect(min[0]).toBeCloseTo(-10, 6)
      expect(max[0]).toBeCloseTo(10, 6)
      expect(min[2]).toBeCloseTo(0, 6)
      expect(max[2]).toBeCloseTo(20, 6)
      const hemisphere = ((4 / 3) * Math.PI * 10 ** 3) / 2
      // A faceted sphere removes a little less than the analytic hemisphere: hold the
      // difference to 5% of what was removed.
      expect(volumeOf(body.geometry)).toBeLessThan(8000)
      expect(Math.abs(volumeOf(body.geometry) - (8000 - hemisphere)) / hemisphere).toBeLessThan(0.05)

      // The log is exactly what a human's two drags and a Subtract click would have
      // appended — only the origin differs.
      const human = createDocument({ replica: 'abcdef' })
      human.appendAll(recordsForDrop('primitive.cuboid', { x: 0, y: 0 }, human, { size: [20, 20, 20] }), { origin: 'local' })
      human.appendAll(recordsForDrop('primitive.sphere', { x: 10, y: 0 }, human, { diameter: 20 }), { origin: 'local' })
      human.append(
        { id: human.nextId('bool'), op: 'boolean.subtract', name: human.nextName('Subtract'), target: cubeId, operands: [sphereId], consumes: [cubeId, sphereId] },
        { origin: 'local' }
      )
      expect(document.records).toEqual(human.records)
      expect(document.entries.map((entry) => entry.origin)).toEqual([origin, origin, origin])

      // Never the user's to undo: the AI turn is not on the local stack.
      expect(document.canUndo()).toBe(false)
      const timeline = /** @type {any} */ (tools.run(ctx, 'get_timeline', {}))
      expect(timeline.rows.map((/** @type {any} */ row) => row.origin)).toEqual([origin, origin, origin])
      expect(ctx.turn.stats.records).toBe(3)
    })
  }
})

describe('createToolRegistry', () => {
  it('lists tools sorted by name with deterministic JSON, so the cached prompt prefix never shifts', () => {
    const first = createToolRegistry()
    const second = createToolRegistry()
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) {
      const names = first.toolsFor(transport).map((tool) => tool.name)
      expect(names).toEqual([...names].sort())
      expect(JSON.stringify(first.definitions(transport))).toBe(JSON.stringify(second.definitions(transport)))
    }
  })

  it('offers the spec’s tools, and the browser gets the selection, capture, image and save-proposal tools on top of MCP’s', () => {
    const tools = createToolRegistry()
    const mcp = tools.toolsFor('mcp').map((tool) => tool.name)
    // ai-014: the seven project-variable tools are on both transports, and FIND-core-078's three formula tools.
    expect(mcp).toEqual([
      // ai-079: a stick model split into member forces, reactions and buckling margins; reads only.
      'analyse_frame',
      // ai-083: a model boat's waterline, stability and speed; reads only.
      'analyse_hull',
      // ai-080: a full static or vibration analysis of one body, in the analysis worker; reads only.
      'analyse_stress',
      // ai-085: the angle at which a part standing on a level surface tips over; reads only.
      'analyse_tipping',
      // ai-082: a model wing's lift, root moment, stall speed and spar check; reads only.
      'analyse_wing',
      'apply_records',
      'bind_param',
      'check_clearance',
      'check_printability',
      // ai-078: a body under a stated load, by hand formula; reads only.
      'check_strength',
      // FIND-ai-045: a new body from a body's or a part's op and params, and the read behind it.
      'copy',
      'create',
      'define_formula',
      'define_variable',
      'delete_bodies',
      'delete_variable',
      'describe_body',
      'describe_scene',
      'describe_step',
      'describe_variable',
      'evaluate_formula',
      // io-040: what the next gist publish would contain, and what is still blank. Reads only.
      'get_publish_readiness',
      'get_timeline',
      // ai-081: core-143's topology optimisation of one body, landing one new body; the original hidden.
      'lighten_part',
      'list_ops',
      'list_print_materials',
      'list_variables',
      'measure',
      'operate',
      // ai-031: an external agent records the user's request; the in-app chat does it itself.
      'record_prompt',
      // ai-032: and saves its final reply under it; the in-app chat saves its own at turn end.
      'record_response',
      'rename_variable',
      'repeat',
      // io-023: the project's description for people, on both transports.
      'set_color',
      // ai-060: the Inspector's Condition row.
      'set_condition',
      'set_description',
      'set_formula',
      'set_params',
      // io-040: the project's name, the gist's title.
      'set_project_name',
      'set_variable',
      // io-040: the extra files (ASCII STL, a note) the next gist publish carries.
      'stage_gist_files',
      'unbind_param',
    ])
    // io-040: WebMCP lists every MCP tool, so an in-browser agent can finish the project too.
    const webmcp = tools.toolsFor('webmcp').map((tool) => tool.name)
    for (const name of ['set_project_name', 'stage_gist_files', 'get_publish_readiness']) expect(webmcp).toContain(name)
    // ai-008: the image tools and save_to_library are browser-only too (attachments live in the
    // chat; a library save needs a person to tap Confirm).
    expect(tools.toolsFor('ai').map((tool) => tool.name)).toEqual(
      [...mcp.filter((name) => name !== 'record_prompt' && name !== 'record_response'), 'capture_view', 'get_reference_image', 'get_selection', 'locate_in_image', 'save_to_library', 'select', 'set_reference_scale'].sort()
    )
  })

  it('never lists capture_view over MCP (no GPU there), and refuses it by name if called anyway', () => {
    const tools = createToolRegistry()
    expect(tools.definitions('mcp').map((definition) => definition.name)).not.toContain('capture_view')
    const result = tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }), origin: 'mcp' }), 'capture_view', { view: 'iso' })
    expect(result.error).toMatch(/capture_view/)
    expect(result.error).toMatch(/viewport/)
  })

  it('never offers a catch-all tool that takes any op — creation and operation stay separate', () => {
    const tools = createToolRegistry()
    const create = tools.toolsFor('ai').find((tool) => tool.name === 'create')
    const operate = tools.toolsFor('ai').find((tool) => tool.name === 'operate')
    /** @param {any} schema */
    const opsOf = (schema) => new Set(schema.properties.op.enum)
    const created = opsOf(create?.inputSchema)
    const operated = opsOf(operate?.inputSchema)
    expect(created.size).toBeGreaterThan(10)
    expect(operated.size).toBeGreaterThan(5)
    expect([...created].filter((op) => operated.has(op))).toEqual([])
  })

  it('gives each definition a name, a description and an object input schema (the Messages API requires one)', () => {
    for (const definition of createToolRegistry().definitions('ai')) {
      expect(Object.keys(definition).sort()).toEqual(['description', 'inputSchema', 'name'])
      expect(definition.description.length).toBeGreaterThan(40)
      expect(definition.inputSchema.type).toBe('object')
    }
  })

  it('names the op when params do not fit it, rather than a vague "matches nothing"', () => {
    const tools = createToolRegistry()
    const result = /** @type {any} */ (
      tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }) }), 'create', { op: 'primitive.sphere', positionMm: [0, 0, 0], params: { size: [1, 1, 1] } })
    )
    expect(result.error).toBe('invalid input')
    expect(result.reason).toMatch(/input\.params has unknown field "size"/)
    expect(result.reason).toMatch(/primitive\.sphere/)
  })

  it('answers an unknown tool by name, without throwing', () => {
    const tools = createToolRegistry()
    expect(tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }) }), 'add_feature', {})).toMatchObject({ error: expect.stringMatching(/add_feature/) })
  })

  it('refuses a browser-only tool on the MCP transport', () => {
    const tools = createToolRegistry()
    expect(tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }), origin: 'mcp' }), 'select', { ids: [] })).toMatchObject({ error: expect.stringMatching(/select/) })
  })

  it('checks the input shape before a tool runs, and names what is wrong', () => {
    const tools = createToolRegistry()
    const result = /** @type {any} */ (tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }) }), 'describe_body', { id: 7 }))
    expect(result).toMatchObject({ error: 'invalid input' })
    expect(result.reason).toMatch(/input\.id must be a string/)
  })

  it('stops the turn after three consecutive failures of one tool and says so', () => {
    const tools = createToolRegistry()
    const ctx = makeContext({ document: createDocument({ replica: 'abcdef' }) })
    const call = () => /** @type {any} */ (tools.run(ctx, 'describe_body', { id: 'missing-1' }))
    expect(call().stop).toBeUndefined()
    expect(call().stop).toBeUndefined()
    const third = call()
    expect(third).toMatchObject({ stop: true, limit: 'consecutiveFailures' })
    expect(third.error).toMatch(/missing-1/)
    expect(/** @type {any} */ (tools.run(ctx, 'describe_scene', {}))).toMatchObject({ stop: true })
  })

  it('stops the turn at the step cap', () => {
    const tools = createToolRegistry()
    const ctx = makeContext({ document: createDocument({ replica: 'abcdef' }), turn: createTurn({ limits: { ...LIMITS, stepsPerTurn: 1 } }) })
    expect(/** @type {any} */ (tools.run(ctx, 'describe_scene', {})).stop).toBeUndefined()
    expect(tools.run(ctx, 'describe_scene', {})).toMatchObject({ stop: true, limit: 'stepsPerTurn' })
  })

  it('runs every tool against a fake registry too', () => {
    const tools = createToolRegistry({ registry: fakeRegistry })
    const document = createDocument({ registry: fakeRegistry, replica: 'abcdef' })
    const ctx = makeContext({ document, selection: fakeSelection() })
    const made = /** @type {any} */ (tools.run(ctx, 'create', { op: 'fake.block', positionMm: [0, 0, 0] }))
    const id = made.applied[0].bodyId
    expect(tools.run(ctx, 'describe_body', { id })).toMatchObject({ id, op: 'fake.block' })
    expect(tools.run(ctx, 'select', { ids: [id] })).toMatchObject({ ids: [id] })
    expect(tools.run(ctx, 'get_selection', {})).toMatchObject({ ids: [id] })
    expect(/** @type {any} */ (tools.run(ctx, 'operate', { op: 'transform.translate', operands: [{ id }], params: { deltaMm: [0, 0, 5] } })).error).toBeUndefined()
    expect(/** @type {any} */ (tools.run(ctx, 'get_timeline', {})).rows).toHaveLength(2)
    expect(/** @type {any} */ (tools.run(ctx, 'apply_records', { steps: [{ create: { op: 'fake.block', positionMm: [30, 0, 0] } }] })).error).toBeUndefined()
    expect(document.bodies()).toHaveLength(2)
  })
})

describe('the live-bridge seam (TODO/ai-012): origin mcp, the browser tool list', () => {
  it('names exactly the three browser tools the live bridge adds', () => {
    expect([...LIVE_BROWSER_TOOLS].sort()).toEqual(['capture_view', 'get_selection', 'select'])
  })

  it('lists MCP’s tools plus those three when the capability flag is set — one list, not a third copy', () => {
    const tools = createToolRegistry()
    const closedFile = tools.toolsFor('mcp').map((tool) => tool.name)
    const live = tools.toolsFor('mcp', { live: true }).map((tool) => tool.name)
    expect(live).toEqual([...closedFile, ...LIVE_BROWSER_TOOLS].sort())
    expect(tools.definitions('mcp', { live: true }).map((definition) => definition.name)).toEqual(live)
    // The closed-file list is unchanged (ai-009 as io-010 left it).
    expect(closedFile).not.toContain('get_selection')
    expect(tools.definitions('mcp').map((definition) => definition.name)).toEqual(closedFile)
  })

  it('runs a browser tool over mcp only with ctx.live, and the write still carries origin mcp', () => {
    const tools = createToolRegistry()
    const document = createDocument({ replica: 'abcdef' })
    const selection = fakeSelection([])
    expect(tools.run(makeContext({ document, origin: 'mcp', selection }), 'get_selection', {})).toMatchObject({ error: expect.stringMatching(/not available over MCP/) })
    expect(tools.run({ ...makeContext({ document, origin: 'mcp', selection }), live: true }, 'get_selection', {}).error).toBeUndefined()
    const created = tools.run({ ...makeContext({ document, origin: 'mcp', selection }), live: true }, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0] })
    expect(created.error).toBeUndefined()
    expect(document.originOf(/** @type {string} */ (document.entries[0].record.id))).toBe('mcp')
  })

  it('never offers the image or save-proposal tools over the bridge (they need the in-app chat)', () => {
    const live = createToolRegistry().toolsFor('mcp', { live: true }).map((tool) => tool.name)
    for (const name of ['get_reference_image', 'set_reference_scale', 'locate_in_image', 'save_to_library']) expect(live).not.toContain(name)
  })
})

describe('the WebMCP transport (TODO/ai-021, Decision 13): origin webmcp, the live list minus capture_view', () => {
  it('names capture_view as the one live tool WebMCP withholds (a PNG is no JSON value under the 1.5K budget)', () => {
    expect([...WEBMCP_WITHHELD]).toEqual(['capture_view'])
  })

  it('lists exactly what the live bridge lists, minus capture_view — no tool of its own', () => {
    const tools = createToolRegistry()
    const live = tools.toolsFor('mcp', { live: true }).map((tool) => tool.name)
    const webmcp = tools.toolsFor('webmcp').map((tool) => tool.name)
    expect(webmcp).toEqual(live.filter((name) => name !== 'capture_view'))
    expect(tools.definitions('webmcp').map((definition) => definition.name)).toEqual(webmcp)
    // The same definitions, byte for byte: the registry's own (strict) schemas, not a re-typed copy.
    const mcpByName = new Map(tools.definitions('mcp', { live: true }).map((definition) => [definition.name, definition]))
    for (const definition of tools.definitions('webmcp')) expect(definition).toEqual(mcpByName.get(definition.name))
  })

  it('accepts webmcp as a write origin, so its records carry it — never local', () => {
    expect(WRITE_ORIGINS).toContain('webmcp')
    const tools = createToolRegistry()
    const document = createDocument({ replica: 'abcdef' })
    const ctx = makeContext({ document, origin: 'webmcp', selection: fakeSelection([]) })
    expect(tools.run(ctx, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0] }).error).toBeUndefined()
    expect(document.originOf(/** @type {string} */ (document.entries[0].record.id))).toBe('webmcp')
    expect(document.canUndo()).toBe(false)
    expect(tools.run(ctx, 'get_selection', {}).error).toBeUndefined()
  })

  it('refuses capture_view by name over webmcp, without throwing', () => {
    const tools = createToolRegistry()
    const ctx = makeContext({ document: createDocument({ replica: 'abcdef' }), origin: 'webmcp', selection: fakeSelection([]) })
    expect(tools.run(ctx, 'capture_view', { view: 'iso' })).toMatchObject({ error: expect.stringMatching(/not available over WebMCP/) })
  })
})

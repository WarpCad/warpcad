// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { createResultField, registerResultField } from '../../core/analysis/resultField.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'

/**
 * `TODO/ai-007` — `capture_view`. The tool is the framework-free half: it validates the
 * request, hands the **turn's** bodies (the fork the model is building on, not the live
 * document) to the capture boundary the browser transport passes in, and returns a small
 * JSON result plus the PNG for the provider layer to attach. The three.js half is
 * `src/render/offscreenCapture.js`, covered by `e2e/ai-capture.e2e.js`; here the boundary is a
 * fake (`CLAUDE.md`: mock at the boundary — no GPU in a unit test).
 */

const tools = createToolRegistry()

function fakeCapture() {
  /** @type {any[]} */
  const requests = []
  return {
    requests,
    /** @param {any} request */
    capture(request) {
      requests.push(request)
      return {
        mediaType: /** @type {'image/png'} */ ('image/png'),
        data: 'iVBORw0KGgo=',
        widthPx: request.widthPx,
        heightPx: request.heightPx,
        contentFraction: 0.31,
      }
    },
  }
}

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input */
function create(document, input) {
  const result = /** @type {any} */ (tools.run(makeContext({ document }), 'create', input))
  expect(result.error).toBeUndefined()
  return /** @type {string} */ (result.applied[0].bodyId)
}

describe('capture_view', () => {
  it('renders every body on screen from the named view, and returns the PNG beside small JSON', () => {
    const document = createDocument()
    const a = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } })
    const b = create(document, { op: 'primitive.sphere', positionMm: [30, 0, 0], params: { diameter: 10 } })
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'top' }))
    expect(result.error).toBeUndefined()
    const [request] = capture.requests
    expect(request.view).toBe('top')
    expect(request.bodies.map((/** @type {any} */ body) => body.id)).toEqual([a, b])
    expect(request.bodies[0].geometry).toBe(document.bodies()[0].geometry)
    expect(request.highlightIds).toEqual([])
    expect(request.section).toBeNull()
    expect(request.widthPx).toBe(768)
    expect(request.heightPx).toBe(576)
    expect(result).toMatchObject({ view: 'top', widthPx: 768, heightPx: 576, bodies: [a, b], contentFraction: 0.31 })
    expect(result.image).toEqual({ mediaType: 'image/png', data: 'iVBORw0KGgo=' })
    // Everything but the image is small: the JSON the model reads is a few hundred bytes.
    const { image, ...rest } = result
    expect(JSON.stringify(rest).length).toBeLessThan(600)
  })

  it('takes ids, a highlight, a section and a width (clamped to the image ceiling)', () => {
    const document = createDocument()
    const a = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } })
    create(document, { op: 'primitive.cuboid', positionMm: [40, 0, 0], params: { size: [10, 10, 10] } })
    const capture = fakeCapture()
    tools.run({ ...makeContext({ document }), capture }, 'capture_view', {
      view: 'front',
      ids: [a],
      highlight: [a],
      section: { axis: 'y', offsetMm: 0 },
      width: 4000,
    })
    const [request] = capture.requests
    expect(request.bodies.map((/** @type {any} */ body) => body.id)).toEqual([a])
    expect(request.highlightIds).toEqual([a])
    expect(request.section).toEqual({ axis: 'y', offsetMm: 0 })
    expect(request.widthPx).toBe(1568)
  })

  it('refuses an id that is not on screen, and a view it does not know, before rendering anything', () => {
    const document = createDocument()
    const capture = fakeCapture()
    const ctx = { ...makeContext({ document }), capture }
    expect(tools.run(ctx, 'capture_view', { view: 'iso', ids: ['cuboid-9'] }).error).toMatch(/cuboid-9/)
    expect(tools.run(ctx, 'capture_view', { view: 'sideways' }).error).toBe('invalid input')
    expect(capture.requests).toEqual([])
  })

  it('says so when the image came out nearly empty, rather than letting the model trust it', () => {
    const document = createDocument()
    create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } })
    const capture = {
      capture: (/** @type {any} */ request) => ({ mediaType: /** @type {'image/png'} */ ('image/png'), data: 'x', widthPx: request.widthPx, heightPx: request.heightPx, contentFraction: 0 }),
    }
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso' }))
    expect(result.warning).toMatch(/empty|blank/i)
  })

  it('in a browser with no working viewport it fails with a reason, not a crash', () => {
    const result = tools.run(makeContext({ document: createDocument() }), 'capture_view', { view: 'iso' })
    expect(result.error).toMatch(/viewport/)
  })
})

describe('capture_view — opacity and overlaps (TODO/ai-056)', () => {
  /** @param {import('../../core/document.js').WarpDocument} document @param {string} id @param {number} x */
  const cube = (document, id, x) => document.append({ id, op: 'primitive.cuboid', name: id, params: { size: [10, 10, 10], center: [x, 0, 5] } }, { origin: 'local' })

  it('hands the renderer each body’s opacity, whole-body and per part', () => {
    const document = createDocument()
    cube(document, 'a-1', 0)
    cube(document, 'b-1', 40)
    expect(/** @type {any} */ (tools.run(makeContext({ document }), 'set_color', { id: 'a-1', color: '#336699', opacity: 0.3 })).error).toBeUndefined()
    const capture = fakeCapture()
    tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso' })
    const [a, b] = capture.requests[0].bodies
    expect(a).toMatchObject({ id: 'a-1', color: '#336699', colorAlpha: 0.3 })
    expect(b.colorAlpha).toBeUndefined()
  })

  it('draws the overlap of the named bodies, and reports how many regions', () => {
    const document = createDocument()
    cube(document, 'a-1', 0)
    cube(document, 'b-1', 6)
    cube(document, 'c-1', 80)
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', overlaps: ['a-1', 'b-1'] }))
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].overlapSolids).toHaveLength(1)
    expect(result.overlapsDrawn).toBe(1)
    const none = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', overlaps: ['a-1', 'c-1'] }))
    expect(none.overlapsDrawn).toBe(0)
    expect(none.overlapsNote).toMatch(/no red/)
    expect(capture.requests[1].overlapSolids).toBeUndefined()
  })

  it('refuses fewer than two ids and an unknown id, rendering nothing', () => {
    const document = createDocument()
    cube(document, 'a-1', 0)
    const capture = fakeCapture()
    const ctx = { ...makeContext({ document }), capture }
    expect(/** @type {any} */ (tools.run(ctx, 'capture_view', { view: 'iso', overlaps: ['a-1'] })).error).toMatch(/two or more/)
    expect(/** @type {any} */ (tools.run(ctx, 'capture_view', { view: 'iso', overlaps: ['a-1', 'zzz'] })).error).toMatch(/zzz/)
    expect(capture.requests).toEqual([])
  })

  it('is not offered on the MCP file path, which has no renderer', () => {
    expect(tools.toolsFor('mcp').map((tool) => tool.name)).not.toContain('capture_view')
  })
})

describe('capture_view — an analysis field (TODO/ai-080)', () => {
  it('colours the field’s body: the request carries the field, and the result gives the range with its unit', () => {
    const document = createDocument()
    const a = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } })
    const handle = registerResultField(
      createResultField({ bodyId: a, quantity: 'von Mises stress', unit: 'MPa', originMm: [-5, -5, 0], cellMm: 5, dims: [2, 2, 2], values: [1, 2, 3, 4, 5, 6, 7, null] }),
    )
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', field: handle }))
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].field?.bodyId).toBe(a)
    expect(result.fieldDrawn).toMatchObject({ handle, quantity: 'von Mises stress', unit: 'MPa', lowest: 1, highest: 7 })
    expect(result.fieldDrawn.note).toMatch(/blue is the lowest \(1 MPa\), red the highest \(7 MPa\)/)
  })

  it('refuses a handle that was never made, or whose body is gone', () => {
    const document = createDocument()
    create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } })
    const capture = fakeCapture()
    const unknown = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', field: 'field-999999' }))
    expect(unknown.error).toMatch(/no field "field-999999"/)
    const orphan = registerResultField(createResultField({ bodyId: 'gone', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [1, 1, 1], values: [1] }))
    const gone = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', field: orphan }))
    expect(gone.error).toMatch(/not on screen now/)
    expect(capture.requests).toHaveLength(0)
  })
})

describe('capture_view — a strength marker (TODO/ai-084)', () => {
  const run = (/** @type {any} */ input) => {
    const document = createDocument()
    create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [60, 12, 6] } })
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', ...input }))
    return { result, capture }
  }

  it('draws nothing extra when no marker is asked for', () => {
    const { result, capture } = run({})
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].marker).toBeUndefined()
    expect(result.markerDrawn).toBeUndefined()
  })

  it('hands the renderer the point and label it was given', () => {
    const { result, capture } = run({ marker: { pointMm: [-30, 0, 6], label: '16.3 MPa' } })
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].marker).toEqual({ pointMm: [-30, 0, 6], label: '16.3 MPa' })
    expect(result.markerDrawn).toMatchObject({ pointMm: [-30, 0, 6], label: '16.3 MPa' })
  })

  it('refuses a bad point, a label that is too long, and a marker over a reference overlay, rendering nothing', () => {
    for (const marker of [{ pointMm: [0, 0, NaN] }, { pointMm: [0, 0] }, { pointMm: [0, 0, 0], label: 'x'.repeat(41) }]) {
      const refused = run({ marker })
      expect(refused.result.error).toBeDefined()
      expect(refused.capture.requests).toHaveLength(0)
    }
    const overlay = run({ marker: { pointMm: [0, 0, 0], label: 'x' }, overlay: 'reference' })
    expect(overlay.result.error).toMatch(/marker/)
    expect(overlay.capture.requests).toHaveLength(0)
  })

  it('names its units in the schema', () => {
    const tool = tools.toolsFor('ai').find((entry) => entry.name === 'capture_view')
    const props = /** @type {any} */ (tool?.inputSchema).properties
    expect(props.marker.properties.pointMm.description).toMatch(/millimetres/)
    expect(props.marker.properties.label.description).toMatch(/MPa/)
  })
})

describe('capture_view — outlines on the marker (TODO/ai-087)', () => {
  const run = (/** @type {any} */ input) => {
    const document = createDocument()
    create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [60, 12, 6] } })
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', ...input }))
    return { result, capture }
  }
  const square = [[0, 0, 3], [10, 0, 3], [10, 10, 3], [0, 10, 3], [0, 0, 3]]
  const line = (/** @type {number} */ count) => Array.from({ length: count }, (_, i) => [i, 0, 0])

  it('hands the renderer the outlines, and says what was drawn without echoing them back', () => {
    const { result, capture } = run({ marker: { pointMm: [0, 0, 3], label: '3 mm draught', pathsMm: [square] } })
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].marker).toEqual({ pointMm: [0, 0, 3], label: '3 mm draught', pathsMm: [square] })
    expect(result.markerDrawn).toMatchObject({ pointMm: [0, 0, 3], label: '3 mm draught', outlines: 1, outlinePoints: 5 })
    expect(result.markerDrawn.pathsMm).toBeUndefined()
    expect(result.markerDrawn.note).toMatch(/far side/i)
  })

  it('gives the same call as before without outlines, and for an empty list', () => {
    for (const marker of [{ pointMm: [0, 0, 3], label: 'x' }, { pointMm: [0, 0, 3], label: 'x', pathsMm: [] }]) {
      const { result, capture } = run({ marker })
      expect(capture.requests[0].marker).toEqual({ pointMm: [0, 0, 3], label: 'x' })
      expect(result.markerDrawn.outlines).toBeUndefined()
      expect(result.markerDrawn.note).not.toMatch(/far side/i)
    }
  })

  it('takes exactly the caps and refuses one more, saying what to change, rendering nothing', () => {
    const at = { pointMm: [0, 0, 0] }
    expect(run({ marker: { ...at, pathsMm: Array.from({ length: 16 }, () => line(2)) } }).result.error).toBeUndefined()
    expect(run({ marker: { ...at, pathsMm: [line(300), line(300)] } }).result.error).toBeUndefined()
    for (const [pathsMm, says] of /** @type {const} */ ([
      [Array.from({ length: 17 }, () => line(2)), /at most 16 outlines/],
      [[line(601)], /at most 600 points/],
      [[line(301), line(300)], /at most 600 points/],
    ])) {
      const refused = run({ marker: { ...at, pathsMm } })
      expect(refused.result.error).toMatch(says)
      expect(refused.capture.requests).toHaveLength(0)
    }
  })

  it('refuses a malformed outline: not a list, a short point, a value that is not finite, a single point', () => {
    for (const pathsMm of ['square', [square[0]], [[[0, 0]]], [[[0, 0, 0], [1, 0, NaN]]], [[[0, 0, 0], [1, 0, Infinity]]], [[[0, 0, 0], [1, 0, '0']]], [[[0, 0, 0]]], [[]]]) {
      const refused = run({ marker: { pointMm: [0, 0, 0], pathsMm } })
      expect(refused.result.error === 'invalid input' ? refused.result.reason : refused.result.error, JSON.stringify(pathsMm)).toMatch(/pathsMm/)
      expect(refused.capture.requests).toHaveLength(0)
    }
  })

  it('takes analyse_hull’s waterline as it comes', () => {
    const document = createDocument()
    const made = /** @type {any} */ (tools.run(makeContext({ document }), 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [400, 120, 60] } }))
    const hull = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_hull', { ids: [made.applied[0].bodyId], masses: [{ massKg: 1.5 }] }))
    const { loopsMm, labelPointMm, label } = hull.waterline
    const capture = fakeCapture()
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture }, 'capture_view', { view: 'iso', marker: { pointMm: labelPointMm, label, pathsMm: loopsMm } }))
    expect(result.error).toBeUndefined()
    expect(capture.requests[0].marker.pathsMm).toEqual(loopsMm)
  })
})

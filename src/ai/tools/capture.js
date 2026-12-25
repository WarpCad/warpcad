// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `capture_view` (`TODO/ai-007`): the model looks at its own work.
 *
 * This is the framework-free half. It resolves which bodies to draw — from `ctx.document`,
 * which in the browser is the **turn's fork**, so the picture shows what the model just built
 * and not the live document it has not landed on yet — picks the framing box and the pixel
 * size, and hands a {@link CaptureRequest} to `ctx.capture`, the boundary the browser transport
 * passes in. The three.js half is `src/render/offscreenCapture.js`: it renders the real
 * viewport scene into an offscreen target with its own camera, so the user's camera, selection
 * and screen are untouched.
 *
 * - **Browser only.** The MCP server runs in Node with no GPU, so the tool is not in its list
 *   (`transports: ['ai']`). In the browser, the agent also leaves it out of a turn's list when
 *   no capture was handed over (WebGL failed to start), so the model is never offered a tool
 *   that fails every time.
 * - **Synchronous**, like every tool: WebGL `readPixels` and canvas PNG encoding are both
 *   synchronous calls.
 * - **Small JSON plus one image.** The result carries `image: { mediaType, data }`; the agent
 *   (`src/ai/agent.js`) moves it out of the JSON into an image block in the `tool_result`, and
 *   the chat shows it as the row's thumbnail. The image is rendered at its final size
 *   (`captureSize`, at most `MAX_IMAGE_EDGE`), so it is already downscaled (`ai-004`).
 *
 * @module ai/tools/capture
 */

import modeling from '@jscad/modeling'

import { paintColorOf } from '../../core/colorOverride.js'
import { boundsOf, isGroup, mapGeometry } from '../../core/kernel/group.js'
import { overlapsOf } from '../../core/overlap.js'
import { fieldStats, resultFieldOf } from '../../core/analysis/resultField.js'
import { checkTiltAngleSync, prepareTiltSync, releaseTiltSync, tiltPose } from '../../core/tilt.js'
import { UserFacingError } from '../../core/userError.js'
import { captureSize } from '../image.js'
import { OVERLAY_MODES, resolveOverlay } from './overlay.js'
import { bodySummary, findBody, round, round3 } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'
import { resolveTilt, tiltSchema } from './tilt.js'

const { transforms } = modeling

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */

/** The named views, in the order the viewport's orientation gizmo offers them. */
export const CAPTURE_VIEW_NAMES = Object.freeze(['iso', 'top', 'front', 'right', 'back', 'bottom', 'left'])

/** Below this share of non-background pixels, the result warns that the picture is close to empty. */
const NEARLY_EMPTY = 0.002

/**
 * @typedef {object} CaptureBody
 * @property {string} id
 * @property {import('../../core/document.js').Body['geometry']} geometry Kernel geometry, as
 *   the document reports it; the renderer builds its own meshes from it.
 * @property {string | null} color `#rrggbb` whole-body colour, or `null` for the default.
 * @property {number} [colorAlpha] `TODO/ai-056`: whole-body opacity in `[0.1, 1)`; omitted when solid.
 * @property {Record<string, { color?: number, colorAlpha: number }>} [partPaints] `TODO/ai-056`:
 *   parts of a group that are see-through, by part name, with the colour they show.
 */

/**
 * @typedef {object} CaptureMarker
 * @property {Vec3} pointMm World millimetres.
 * @property {string} label
 * @property {Vec3[][]} [pathsMm] `TODO/ai-087`: outlines in world millimetres (`analyse_hull`'s waterline),
 *   drawn point to point; absent when there are none.
 */

/**
 * @typedef {object} CaptureRequest
 * @property {string} view One of {@link CAPTURE_VIEW_NAMES}.
 * @property {CaptureBody[]} bodies What to draw.
 * @property {string[]} highlightIds Drawn in the selection colour.
 * @property {{ axis: 'x' | 'y' | 'z', offsetMm: number } | null} section Cut away everything
 *   on the + side of the plane `axis = offsetMm`.
 * @property {import('../../core/kernel/transport.js').PackedGeometry[] | any[]} [overlapSolids]
 *   `TODO/ai-056`: the regions where the named bodies overlap (kernel geometry), drawn in the
 *   danger colour over everything, so they show through a see-through case.
 * @property {import('../../core/analysis/resultField.js').ResultField} [field] `TODO/ai-080`: an
 *   analysis result to colour its body by (from `analyse_stress`'s `field` handle), blue low, red high.
 * @property {[Vec3, Vec3] | null} boundsMm The box to frame; `null` for an empty scene.
 * @property {number} widthPx
 * @property {number} heightPx
 * @property {CaptureMarker | null} [marker] `TODO/ai-084`: a strength check's critical point (world
 *   millimetres) and its short label, drawn as a ring and a pill in the danger colour, with any outlines under them.
 * @property {import('./overlay.js').CaptureOverlay | null} [overlay] `TODO/ai-008`: a reference
 *   image to draw under the model, which is then drawn semi-transparent from straight above.
 */

/**
 * @typedef {object} CaptureResult
 * @property {'image/png'} mediaType
 * @property {string} data Base64, no `data:` prefix.
 * @property {number} widthPx
 * @property {number} heightPx
 * @property {number} contentFraction Share of pixels that differ from the background.
 */

/**
 * The capture boundary the browser transport hands a tool context (`ToolContext.capture`).
 *
 * @typedef {object} ToolCapture
 * @property {(request: CaptureRequest) => CaptureResult} capture Throws when the context is
 *   lost; the tool turns that into an error result.
 */

/**
 * @param {readonly [Vec3, Vec3][]} boxes
 * @returns {[Vec3, Vec3] | null}
 */
function unionBox(boxes) {
  if (boxes.length === 0) return null
  /** @type {Vec3} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const [lo, hi] of boxes) {
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], lo[axis])
      max[axis] = Math.max(max[axis], hi[axis])
    }
  }
  return [min, max]
}

/**
 * How a body is painted in the picture: its whole-body opacity, and the see-through parts of a
 * group (`paintColorOf`, so a part's own colour, the whole body's and a recipe's resolve as on
 * screen). Colour alone is left to `bodySummary`, as before.
 *
 * @param {import('../../core/document.js').Body} body
 * @returns {{ colorAlpha?: number, partPaints?: Record<string, { color?: number, colorAlpha: number }> }}
 */
function opacityOf(body) {
  const geometry = body.geometry
  if (!isGroup(geometry)) {
    const alpha = paintColorOf(body.colorOverrides, undefined, undefined)?.colorAlpha
    return alpha !== undefined && alpha < 1 ? { colorAlpha: alpha } : {}
  }
  /** @type {Record<string, { color?: number, colorAlpha: number }>} */
  const partPaints = {}
  for (const name of geometry.names) {
    const paint = paintColorOf(body.colorOverrides, geometry.colors, name)
    // `TODO/FIND-ai-073`: with no colour the picture's theme body colour paints it.
    if (paint?.colorAlpha !== undefined && paint.colorAlpha < 1) {
      partPaints[name] = { ...(paint.color === undefined ? {} : { color: paint.color }), colorAlpha: paint.colorAlpha }
    }
  }
  return Object.keys(partPaints).length > 0 ? { partPaints } : {}
}

/** `TODO/ai-084`: the longest marker label; a card's is ("16.3 MPa") a few characters. */
const MARKER_LABEL_MAX = 40

/** `TODO/ai-087`: the most outlines a marker carries, and the most points in all of them together. */
const MARKER_OUTLINES_MAX = 16
const MARKER_OUTLINE_POINTS_MAX = 600

const ID_LIST = { type: /** @type {'array'} */ ('array'), items: { type: /** @type {'string'} */ ('string') } }

/** @returns {Tool} */
export function createCaptureTool() {
  return {
    name: 'capture_view',
    description:
      'Render the scene as you have built it so far, from a named view, and look at the PNG. Does not move the user’s camera. ' +
      'ids limits it to some bodies (framed to fit); highlight draws bodies in the selection colour; section cuts the scene at a plane ' +
      '(everything on the + side of axis = offsetMm is removed) to see inside a hollow part. width is in pixels (default 768). ' +
      'Bodies are drawn at the opacity set_color gave them. overlaps lists two to eight body ids and draws where they overlap in red, on top, ' +
      'so a fit check shows the hit through a see-through case; check_clearance names the parts and sizes. To check a fit: check_clearance, then capture_view with overlaps. ' +
      'tilt draws one body turned angleDeg about one of its edges (ids from describe_body) with whatever it then overlaps in red, for a part that rocks into place: ' +
      'take the angle from check_clearance’s tilt sweep (captureAtDeg). field takes the handle analyse_stress returned (field-3) and colours that body by the result, blue lowest to red highest; ' +
      'the result gives the range with its unit. marker draws a ring and a label (for example "16.3 MPa") at a point in millimetres, ' +
      'so a strength check\u2019s most stressed point (check_strength\u2019s peak.atMm and stress) shows in the picture; it is not drawn over an overlay. ' +
      'marker.pathsMm also draws outlines: for the waterline analyse_hull found, pass its waterline.labelPointMm as pointMm, waterline.label as label and waterline.loopsMm as pathsMm.',
    inputSchema: objectSchema(
      {
        view: { type: 'string', enum: CAPTURE_VIEW_NAMES, description: 'Which way to look: iso is the 3/4 Home view.' },
        ids: { ...ID_LIST, description: 'Only these bodies; default every body on screen.' },
        highlight: { ...ID_LIST, description: 'Bodies to draw in the selection colour.' },
        section: objectSchema(
          {
            axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'The axis the cut plane is perpendicular to.' },
            offsetMm: { type: 'number', description: 'Where the plane crosses that axis, in millimetres.' },
          },
          ['axis', 'offsetMm'],
          'A section cut.'
        ),
        overlaps: { ...ID_LIST, description: 'Two to eight body ids: draw the regions where they overlap in red. Name every body the check involved.' },
        tilt: tiltSchema(false, 'The angle in degrees to draw it at.'),
        width: { type: 'integer', description: 'Image width in pixels, 128 to 1568; height is 3/4 of it.' },
        overlay: {
          type: 'string',
          enum: OVERLAY_MODES,
          description: 'reference: draw the model semi-transparent over the scaled reference image, from straight above (view must be top), to compare what you built with the drawing.',
        },
        sliceId: { type: 'string', description: 'With overlay: which reference ("attachment-1" or "sketch-1:1"); default the most recent scaled one.' },
        marker: objectSchema(
          {
            pointMm: vectorSchema(3, 'Where to draw the ring, as [x, y, z] in millimetres (world space); for a strength check its peak.atMm.'),
            label: { type: 'string', description: `Short text beside the ring, at most ${MARKER_LABEL_MAX} characters: the figure with its unit as the check reported it, such as "16.3 MPa". Default none.` },
            pathsMm: {
              type: 'array',
              description:
                `Outlines in world millimetres, each a list of [x, y, z] points drawn point to point (repeat the first point to close one): analyse_hull\u2019s waterline.loopsMm as it is. ` +
                `At most ${MARKER_OUTLINES_MAX} outlines and ${MARKER_OUTLINE_POINTS_MAX} points in all, at least 2 points each. Drawn over the picture, so the far side shows through the model. Default none.`,
              items: { type: 'array', items: vectorSchema(3, 'One point, [x, y, z] in millimetres.') },
            },
          },
          ['pointMm'],
          'A ring and a label in the danger colour on one point of the model, and any outlines, as the Assistant\u2019s strength and hull cards draw them on screen.'
        ),
        field: { type: 'string', description: 'A field handle from analyse_stress (field-3): colour its body by that result, blue lowest to red highest.' },
      },
      ['view']
    ),
    transports: ['ai'],
    run: (ctx, input) => {
      if (!ctx.capture) return { error: 'capture_view needs the browser viewport, and it is not available here. Use measure and describe_body instead.' }
      for (const id of [...(input.ids ?? []), ...(input.highlight ?? [])]) {
        const found = findBody(ctx.document, id)
        if (found.reason !== undefined) return { error: found.reason }
      }
      /** @type {any[]} */
      let overlapSolids = []
      if (input.overlaps !== undefined) {
        if (input.overlaps.length < 2) return { error: 'overlaps needs two or more body ids: overlap is between bodies. Name each body the check involved.' }
        try {
          overlapSolids = overlapsOf(ctx.document, input.overlaps).overlaps.filter((overlap) => overlap.a.clearance !== true && overlap.b.clearance !== true).map((overlap) => overlap.geometry)
        } catch (error) {
          if (error instanceof Error) return { error: error.message }
          throw error
        }
      }
      /** @type {{ id: string, geometry: any } | null} */
      let tilted = null
      if (input.tilt !== undefined) {
        if (input.overlaps !== undefined) return { error: 'Give tilt or overlaps, not both: a tilt draws its own overlaps in red.' }
        const tilt = tiltedCopy(ctx.document, input.tilt)
        if (tilt.error !== undefined) return { error: tilt.error }
        tilted = { id: tilt.id, geometry: tilt.geometry }
        overlapSolids = tilt.overlapSolids
      }
      /** @type {import('../../core/analysis/resultField.js').ResultField | null} */
      let field = null
      if (input.field !== undefined) {
        field = resultFieldOf(input.field)
        if (field === null) return { error: `There is no field "${input.field}": it was never made, or it was dropped (only the last few are kept). Run analyse_stress again for a new one.` }
        const owner = findBody(ctx.document, field.bodyId)
        if (owner.reason !== undefined) return { error: `The field "${input.field}" was computed on a body that is not on screen now: ${owner.reason}` }
      }
      const wanted = input.ids && input.ids.length > 0 ? new Set([...input.ids, ...(tilted === null ? [] : [tilted.id])]) : null
      const bodies = ctx.document
        .bodies()
        .filter((body) => wanted === null || wanted.has(body.id))
        .map((body) => (tilted !== null && body.id === tilted.id ? { ...body, geometry: tilted.geometry } : body))
      /** @type {CaptureMarker | null} */
      let marker = null
      if (input.marker !== undefined) {
        const point = input.marker.pointMm
        if (!Array.isArray(point) || point.length !== 3 || !point.every((/** @type {unknown} */ value) => typeof value === 'number' && Number.isFinite(value))) {
          return { error: 'marker.pointMm must be three finite numbers [x, y, z] in millimetres; for a strength check use its peak.atMm.' }
        }
        const label = input.marker.label ?? ''
        if (typeof label !== 'string' || label.length > MARKER_LABEL_MAX) return { error: `marker.label must be text of at most ${MARKER_LABEL_MAX} characters, such as "16.3 MPa".` }
        if (input.overlay !== undefined) return { error: 'marker is drawn in the named perspective views, not over a reference overlay (which is a straight-down plan view). Ask for them in two captures.' }
        const outlines = outlinesOf(input.marker.pathsMm)
        if (typeof outlines === 'string') return { error: outlines }
        marker = { pointMm: [point[0], point[1], point[2]], label, ...(outlines.length > 0 ? { pathsMm: outlines } : {}) }
      }
      const resolved = resolveOverlay(ctx, input)
      if (resolved.error !== undefined) return { error: resolved.error }
      const overlay = resolved.overlay
      const { widthPx, heightPx } = captureSize(input.width)
      const section = input.section ? { axis: input.section.axis, offsetMm: input.section.offsetMm } : null
      /** @type {CaptureRequest} */
      const request = {
        view: input.view,
        bodies: bodies.map((body) => ({ id: body.id, geometry: body.geometry, color: bodySummary(body).color, ...opacityOf(body) })),
        ...(overlapSolids.length > 0 ? { overlapSolids } : {}),
        highlightIds: [...new Set(input.highlight ?? [])],
        section,
        boundsMm: unionBox([
          ...bodies.map((body) => /** @type {[Vec3, Vec3]} */ (boundsOf(body.geometry))),
          ...(overlay ? [overlay.boundsMm] : []),
        ]),
        widthPx,
        heightPx,
        ...(overlay ? { overlay } : {}),
        ...(field === null ? {} : { field }),
        ...(marker === null ? {} : { marker }),
      }
      /** @type {CaptureResult} */
      let image
      try {
        image = ctx.capture.capture(request)
      } catch {
        return { error: 'The viewport could not render the capture (its WebGL context may have been lost).' }
      }
      const framed = request.boundsMm
      return {
        view: input.view,
        widthPx: image.widthPx,
        heightPx: image.heightPx,
        bodies: bodies.map((body) => body.id),
        ...(request.highlightIds.length > 0 ? { highlighted: request.highlightIds } : {}),
        ...(section ? { section } : {}),
        ...(tilted === null ? {} : { tilted: { id: tilted.id, edge: input.tilt.edge, angleDeg: input.tilt.angleDeg }, overlapsDrawn: overlapSolids.length }),
        ...(input.overlaps !== undefined
          ? {
              overlapsDrawn: overlapSolids.length,
              overlapsNote: overlapSolids.length === 0 ? 'None of the named bodies overlap, so no red is drawn.' : 'Red is where the named bodies overlap; check_clearance names the parts and sizes.',
            }
          : {}),
        ...(field === null ? {} : { fieldDrawn: fieldNote(input.field, field, bodies.some((body) => body.id === field?.bodyId)) }),
        ...(marker === null ? {} : { markerDrawn: markerNote(marker) }),
        ...(framed ? { framedMm: [round3(framed[0]), round3(framed[1])] } : {}),
        contentFraction: Math.round(image.contentFraction * 1000) / 1000,
        ...(overlay
          ? {
              overlay: {
                sliceId: overlay.sliceId,
                mmPerPx: round(overlay.placement.mmPerPx),
                imageBoundsMm: [round3(overlay.boundsMm[0]), round3(overlay.boundsMm[1])],
              },
              note:
                'The model is drawn semi-transparent over the reference at its scale, from straight above. Compare edges, holes and connectors with the drawing ' +
                'and report the residual in mm (e.g. "the SD slot is 1.5 mm off"); never claim a match you cannot see.',
            }
          : {}),
        ...(bodies.length === 0 ? { note: 'There are no bodies to draw; the picture shows the empty grid.' } : {}),
        ...(image.contentFraction < NEARLY_EMPTY
          ? { warning: 'The image is almost blank: nothing differs from the background. Do not read anything from it; check the ids and the view.' }
          : {}),
        image: { mediaType: image.mediaType, data: image.data },
      }
    },
  }
}

/**
 * `TODO/ai-087`: the marker's outlines as the renderer takes them, or the sentence that says what is
 * wrong with them. The input is the model's, so its size is capped here.
 *
 * @param {unknown} value `marker.pathsMm`.
 * @returns {Vec3[][] | string}
 */
function outlinesOf(value) {
  if (value === undefined) return []
  const shape = 'marker.pathsMm must be a list of outlines, each a list of at least 2 points [x, y, z] of finite numbers in millimetres; analyse_hull\u2019s waterline.loopsMm is one.'
  if (!Array.isArray(value)) return shape
  if (value.length > MARKER_OUTLINES_MAX) return `marker.pathsMm takes at most ${MARKER_OUTLINES_MAX} outlines and ${value.length} were given: send the outer ones, or ask for them in two captures.`
  let points = 0
  for (const path of value) {
    if (!Array.isArray(path) || path.length < 2) return shape
    points += path.length
    if (points > MARKER_OUTLINE_POINTS_MAX) return `marker.pathsMm takes at most ${MARKER_OUTLINE_POINTS_MAX} points in all: send fewer points in each outline (leave out those on straight stretches).`
  }
  /** @type {Vec3[][]} */
  const outlines = []
  for (const path of value) {
    /** @type {Vec3[]} */
    const out = []
    for (const point of path) {
      if (!Array.isArray(point) || point.length !== 3 || !point.every((/** @type {unknown} */ number) => typeof number === 'number' && Number.isFinite(number))) return shape
      out.push([point[0], point[1], point[2]])
    }
    outlines.push(out)
  }
  return outlines
}

/**
 * What `capture_view` says about the marker it drew: the point and label, and how much outline, not
 * the points themselves, which the caller already has.
 *
 * @param {CaptureMarker} marker
 * @returns {{ pointMm: Vec3, label: string, outlines?: number, outlinePoints?: number, note: string }}
 */
function markerNote(marker) {
  const { pathsMm, ...at } = marker
  const ring = 'A red ring and this label mark that point in the picture; it is drawn over the model, not part of it.'
  if (pathsMm === undefined) return { ...at, note: ring }
  return {
    ...at,
    outlines: pathsMm.length,
    outlinePoints: pathsMm.reduce((sum, path) => sum + path.length, 0),
    note: `${ring} The red outline is drawn over the model too, so its far side shows through where the model would hide it.`,
  }
}

/**
 * The tilted copy `capture_view` draws (`TODO/FIND-ai-057`): the body's geometry turned `angleDeg`
 * about its edge, and the overlap solids that tilt makes with what it can reach (hidden parts such
 * as `clearance-*` zones left out, as for `overlaps`).
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {import('./tilt.js').TiltInput} tilt
 * @returns {{ error: string } | { error?: undefined, id: string, geometry: any, overlapSolids: any[] }}
 */
function tiltedCopy(document, tilt) {
  const resolved = resolveTilt(document, tilt)
  if (resolved.error !== undefined) return { error: resolved.error }
  const { body, edge } = resolved
  /** @type {import('../../core/tilt.js').TiltPreparation | undefined} */
  let preparation
  try {
    preparation = prepareTiltSync(document, body.id, edge)
    const angleDeg = /** @type {number} */ (tilt.angleDeg)
    const overlapSolids = preparation.checked.length === 0 ? [] : checkTiltAngleSync(preparation, angleDeg).overlaps?.map((overlap) => overlap.geometry) ?? []
    const pose = /** @type {import('@jscad/modeling').maths.mat4.Mat4} */ (/** @type {unknown} */ (tiltPose(edge, angleDeg, new Float64Array(16))))
    return { id: body.id, geometry: mapGeometry(body.geometry, (solid) => transforms.transform(pose, solid)), overlapSolids }
  } catch (error) {
    if (error instanceof UserFacingError) return { error: error.message }
    throw error
  } finally {
    if (preparation !== undefined) releaseTiltSync(preparation)
  }
}

/**
 * What `capture_view` says about a field it drew (`TODO/ai-080`): the range the colours span, so
 * the picture can be read without a legend.
 *
 * @param {string} handle
 * @param {import('../../core/analysis/resultField.js').ResultField} field
 * @param {boolean} drawn Whether its body was in the picture.
 * @returns {{ handle: string, quantity: string, unit: string, lowest: number | null, highest: number | null, note: string }}
 */
function fieldNote(handle, field, drawn) {
  const stats = fieldStats(field)
  const lowest = Number.isFinite(stats.min) ? Number(stats.min.toPrecision(3)) : null
  const highest = Number.isFinite(stats.max) ? Number(stats.max.toPrecision(3)) : null
  return {
    handle,
    quantity: field.quantity,
    unit: field.unit,
    lowest,
    highest,
    note: drawn
      ? `The body is coloured by ${field.quantity}: blue is the lowest (${lowest} ${field.unit}), red the highest (${highest} ${field.unit}).`
      : 'The field’s body is not in this picture (ids left it out), so nothing is coloured.',
  }
}

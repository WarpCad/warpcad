// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The viewport, rendered offscreen for the assistant (`TODO/ai-007`): `capture_view`'s
 * three.js half. `src/ai/tools/capture.js` decides *what* to draw; this draws it.
 *
 * ## The real scene, without touching the user's view
 *
 * It renders the viewport's **own** `Scene` — its lights, grid, background and theme — so the
 * picture is what the user would see, not a look-alike that could drift from it (and so a
 * "scene too dark to see" bug, `SECOND-ATTEMPT.md`, shows up here exactly as on screen). What
 * it does not use is anything the user owns:
 *
 * - **Its own camera.** A fresh `PerspectiveCamera` framed on the requested bodies from the
 *   named view. The viewport's camera and orbit state are never read for writing, so the user's
 *   camera cannot move.
 * - **Its own meshes.** The turn's bodies come from the AI's fork of the document, which the
 *   viewport is not showing, so they are built here through the same mesh bridge the viewport
 *   uses (`createBodyObject`), drawn, and disposed. Everything the viewport already had in the
 *   scene (its bodies, ghosts, sketch overlays, the reference photo) is hidden for the one render
 *   and restored straight after. Typed arrays stay in plain locals — never reactive.
 * - **Its own target.** It draws into an offscreen `WebGLRenderTarget`, never the canvas, and the
 *   whole hide–render–read–restore runs inside one synchronous call, so no frame can composite in
 *   between: no flash. The selection is never read for writing either.
 *
 * ## Colour: encoded by the GPU, like the screen
 *
 * three.js applies the sRGB output transfer only when drawing to the screen; a plain render
 * target gets linear values, and a picture read back from one looks much darker than the
 * viewport. The target here is `SRGBColorSpace` + `UnsignedByteType`, which three.js allocates as
 * `SRGB8_ALPHA8`: the hardware encodes on write, the same transfer the screen path applies, at
 * full 8-bit precision. `e2e/ai-capture.e2e.js` compares the captured background with the
 * on-screen one to hold that.
 *
 * Anti-aliasing is supersampling: the target is twice the size and a 2D canvas scales it down.
 * A multisampled target would be cheaper, but reading back from one varies across engines.
 *
 * @module render/offscreenCapture
 */

import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
  WebGLRenderTarget,
} from 'three'

import { STANDARD_VIEWS, positionFromSpherical, upFromSpherical } from './camera.js'
import { createBodyMaterial, createBodyObject, disposeBodyObject } from './mesh.js'
import { referenceImageMatrix } from './referenceImage.js'
import { captureMarkerPoint, captureOutlines, drawAnalysisMarker, drawAnalysisOutlines } from './analysisMarker.js'
import { fieldPaletteOf, paintFieldColors, subdivideTriangles } from './resultField.js'
import { fieldStats } from '../core/analysis/resultField.js'
import { clipMaterial, createSectionCapMaterial, createSectionPlane, createSectionTwin } from './sectionPlane.js'
import { sceneThemeOf } from './theme.js'

/** @typedef {import('../ai/tools/capture.js').CaptureRequest} CaptureRequest */
/** @typedef {import('../ai/tools/capture.js').CaptureResult} CaptureResult */
/** @typedef {import('../ai/tools/capture.js').ToolCapture} ToolCapture */
/** @typedef {[number, number, number]} Vec3 */

/**
 * `capture_view`'s views, as the viewport's own standard views — `iso` is the Home view the
 * orientation gizmo snaps to.
 */
export const CAPTURE_VIEWS = Object.freeze({
  iso: STANDARD_VIEWS.home,
  top: STANDARD_VIEWS.top,
  front: STANDARD_VIEWS.front,
  right: STANDARD_VIEWS.right,
  back: STANDARD_VIEWS.back,
  bottom: STANDARD_VIEWS.bottom,
  left: STANDARD_VIEWS.left,
})

/** What an empty scene frames: a patch of grid around the origin. */
const EMPTY_BOUNDS = /** @type {[Vec3, Vec3]} */ ([
  [-50, -50, 0],
  [50, 50, 20],
])

/** How much room is left around the framed bodies. */
const MARGIN = 1.15

/** Supersampling factor. */
const SUPERSAMPLE = 2

/** `TODO/ai-008`: how opaque the model is drawn over a reference image — enough to read the drawing through it. */
export const OVERLAY_MODEL_OPACITY = 0.55

/** `TODO/ai-056`: how solid overlaps are drawn; their colour is the theme's `overlap`. */
export const OVERLAP_OPACITY = 0.9

/** Room left around an overlay's framed box. */
const OVERLAY_MARGIN = 1.04

/**
 * The camera for a named view, backed off until the box's bounding sphere fits the narrower of
 * the two fields of view.
 *
 * @param {string} view A key of {@link CAPTURE_VIEWS}; unknown falls back to `iso`.
 * @param {[readonly number[], readonly number[]]} boundsMm
 * @param {number} fovDeg Vertical field of view.
 * @param {number} aspect Width over height.
 * @returns {{ azimuthDeg: number, elevationDeg: number, distanceMm: number, target: { x: number, y: number, z: number } }}
 */
export function frameView(view, boundsMm, fovDeg, aspect) {
  const preset = CAPTURE_VIEWS[/** @type {keyof typeof CAPTURE_VIEWS} */ (view)] ?? CAPTURE_VIEWS.iso
  const [min, max] = boundsMm
  const target = { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2, z: (min[2] + max[2]) / 2 }
  const radius = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2)
  const vertical = (fovDeg * Math.PI) / 180
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect)
  const half = Math.min(vertical, horizontal) / 2
  return { azimuthDeg: preset.azimuthDeg, elevationDeg: preset.elevationDeg, distanceMm: (radius * MARGIN) / Math.sin(half), target }
}

/**
 * `TODO/ai-084`: where a request's strength marker falls in the picture, in picture pixels.
 *
 * @param {{ marker?: { pointMm: Vec3, label: string } | null }} request
 * @param {ReturnType<typeof frameView>} framed The capture's camera.
 * @param {number} fovDeg
 * @param {number} widthPx
 * @param {number} heightPx
 * @returns {{ x: number, y: number, label: string } | null} `null` with no marker, or when the point is behind the camera.
 */
export function markerForCapture(request, framed, fovDeg, widthPx, heightPx) {
  if (!request.marker) return null
  const point = captureMarkerPoint(framed, fovDeg, request.marker.pointMm, widthPx, heightPx)
  return point.visible ? { x: point.x, y: point.y, label: request.marker.label } : null
}

/**
 * `TODO/ai-008`: an orthographic camera looking straight down at a box, +Y up the picture, so
 * millimetres are uniform across the image — what a plan-view drawing is, and what an overlay is
 * compared against. The box is fitted inside the aspect with a small margin.
 *
 * @param {[readonly number[], readonly number[]]} boundsMm
 * @param {number} aspect Width over height.
 * @returns {{ centerX: number, centerY: number, halfWidth: number, halfHeight: number, eyeZ: number, depth: number }}
 */
export function frameTopOrthographic(boundsMm, aspect) {
  const [min, max] = boundsMm
  const width = Math.max(1, max[0] - min[0]) * OVERLAY_MARGIN
  const height = Math.max(1, max[1] - min[1]) * OVERLAY_MARGIN
  const halfHeight = Math.max(height, width / aspect) / 2
  const halfWidth = halfHeight * aspect
  const eyeZ = max[2] + 100
  return { centerX: (min[0] + max[0]) / 2, centerY: (min[1] + max[1]) / 2, halfWidth, halfHeight, eyeZ, depth: eyeZ - min[2] + 200 }
}

/**
 * WebGL reads rows bottom-up; an image is top-down.
 *
 * @param {Uint8Array} pixels RGBA, `width × height`.
 * @param {number} width
 * @param {number} height
 * @returns {Uint8ClampedArray<ArrayBuffer>}
 */
export function flipRows(pixels, width, height) {
  const out = new Uint8ClampedArray(new ArrayBuffer(pixels.length))
  const stride = width * 4
  for (let row = 0; row < height; row += 1) {
    out.set(pixels.subarray(row * stride, (row + 1) * stride), (height - 1 - row) * stride)
  }
  return out
}

/**
 * How much of an image is not background, and how varied it is — the non-blank check.
 *
 * @param {Uint8ClampedArray | Uint8Array} rgba
 * @param {readonly number[]} background `[r, g, b]`, 0–255.
 * @returns {{ contentFraction: number, lumaStdDev: number }}
 */
export function pixelStats(rgba, background) {
  const count = rgba.length / 4
  if (count === 0) return { contentFraction: 0, lumaStdDev: 0 }
  let content = 0
  let sum = 0
  let sumSquares = 0
  for (let index = 0; index < rgba.length; index += 4) {
    const r = rgba[index]
    const g = rgba[index + 1]
    const b = rgba[index + 2]
    if (Math.abs(r - background[0]) > 6 || Math.abs(g - background[1]) > 6 || Math.abs(b - background[2]) > 6) content += 1
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    sum += luma
    sumSquares += luma * luma
  }
  const mean = sum / count
  // Rounded to a thousandth of a level, so a uniform image reads exactly 0 rather than float noise.
  const deviation = Math.sqrt(Math.max(0, sumSquares / count - mean * mean))
  return { contentFraction: content / count, lumaStdDev: Math.round(deviation * 1000) / 1000 }
}

/**
 * @param {number} hex
 * @returns {[number, number, number]}
 */
function rgbOf(hex) {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff]
}

/**
 * @param {number} hex
 * @returns {string} `#rrggbb`.
 */
function cssOf(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`
}

/**
 * @typedef {object} OffscreenCaptureOptions
 * @property {import('three').WebGLRenderer} renderer The viewport's renderer.
 * @property {import('./scene.js').SceneGraph} graph The viewport's scene graph.
 * @property {(width: number, height: number) => HTMLCanvasElement} [makeCanvas]
 */

/**
 * Build the capture the viewport hands the assistant (`ToolContext.capture`).
 *
 * @param {OffscreenCaptureOptions} options
 * @returns {ToolCapture}
 */
export function createOffscreenCapture({ renderer, graph, makeCanvas }) {
  const canvasOf =
    makeCanvas ??
    ((width, height) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      return canvas
    })

  return {
    capture(request) {
      // `TODO/render-008`: the capture draws in the colours the viewport is showing right now
      // (`graph.sceneTheme`, read from the theme tokens), so it follows the user's theme.
      //
      // Decision: a capture is NOT forced to one theme for the model. (1) The activity row shows the
      // user "the picture the model saw" (`ActivityRow.vue`), and that only means something if it is
      // the picture the user is looking at. (2) Both themes are designed for a body to read against
      // its ground (the e2e samples real pixels in both), and `contentFraction` is measured against
      // this theme's own background, so the near-empty warning is right in either. (3) Forcing one
      // would mean recolouring the live scene's background, grid and lights for the capture and back,
      // on a scene the user's next frame shares. The cost is that a theme switch between two captures
      // changes their colours, which the model is not told about; revisit if a model is seen reading
      // that as a change to the part.
      const colors = sceneThemeOf(graph.sceneTheme ?? graph.theme)
      const { widthPx, heightPx } = request
      const scale = Math.max(1, Math.min(SUPERSAMPLE, Math.floor(renderer.capabilities.maxTextureSize / Math.max(widthPx, heightPx))))
      const renderWidth = widthPx * scale
      const renderHeight = heightPx * scale

      /** @type {import('three').Material[]} */
      const materials = []
      /** @param {number} color */
      const material = (color) => {
        const made = createBodyMaterial(color)
        materials.push(made)
        return made
      }
      // The section plane the live viewport uses too (`TODO/FIND-render-010`): `-axis`, keeping
      // what is below the offset.
      const plane = request.section ? createSectionPlane(request.section) : null
      const highlighted = new Set(request.highlightIds)
      const overlay = request.overlay ?? null
      const group = new Group()
      group.name = 'ai-capture'
      /** @type {import('three').Object3D[]} */
      const built = []
      /** The field's display geometries, disposed with the capture. @type {BufferGeometry[]} */
      const fieldGeometries = []
      for (const body of request.bodies) {
        const color = highlighted.has(body.id) ? colors.bodySelected : body.color ? Number.parseInt(body.color.slice(1), 16) : colors.body
        const front = material(color)
        if (overlay) {
          // Over a drawing: see-through, so the lines underneath read through the model.
          front.transparent = true
          front.opacity = OVERLAY_MODEL_OPACITY
          front.depthWrite = false
        }
        if (plane) clipMaterial(front, plane)
        if (body.colorAlpha !== undefined && !overlay) {
          // `TODO/ai-056`: the opacity `set_color` gave the whole body, as the viewport draws it.
          front.transparent = true
          front.opacity = body.colorAlpha
          front.depthWrite = false
        }
        const object = createBodyObject(body.geometry, /** @type {any} */ (front), body.id)
        if (body.partPaints) {
          object.traverse((child) => {
            const paint = child instanceof Mesh ? body.partPaints?.[child.userData.partName] : undefined
            if (!paint) return
            // `TODO/FIND-ai-073`: an opacity with no colour wears the body's colour in this picture.
            const own = material(paint.color ?? color)
            own.transparent = true
            own.opacity = paint.colorAlpha
            own.depthWrite = false
            if (plane) clipMaterial(own, plane)
            ;/** @type {Mesh} */ (child).material = own
          })
        }
        // `TODO/ai-080`: capture_view's `field` colours its body by an analysis result, as Show on
        // part does in the live view (`resultField.js`): a split, vertex-coloured copy of each mesh.
        if (request.field && request.field.bodyId === body.id) paintField(object, request.field, fieldPaletteOf(colors), plane, materials, fieldGeometries)
        built.push(object)
        group.add(object)
        if (plane) {
          // The inside of a cut wall: its back faces, in one flat colour, so the section reads.
          const back = createSectionCapMaterial(colors.section, plane)
          materials.push(back)
          object.updateMatrixWorld(true)
          group.add(createSectionTwin(object, back))
        }
      }

      // `TODO/ai-056`: where the named bodies overlap, in one danger colour, drawn last and without
      // a depth test so it shows through a see-through case (and through solid walls).
      if (request.overlapSolids && request.overlapSolids.length > 0) {
        const danger = new MeshBasicMaterial({ color: colors.overlap, transparent: true, opacity: OVERLAP_OPACITY, depthTest: false, depthWrite: false })
        materials.push(danger)
        for (const solid of request.overlapSolids) {
          const object = createBodyObject(solid, /** @type {any} */ (danger), 'overlap')
          object.traverse((child) => {
            child.renderOrder = 10
          })
          built.push(object)
          group.add(object)
        }
      }

      // `TODO/ai-008`: the reference image, as a textured plane under the model — the same
      // matrix the sketch editor draws it with (`referenceImageMatrix`), so it is where Set scale
      // put it. The bitmap is the sanitiser's decoded copy; nothing else reaches the GPU.
      /** @type {{ geometry: PlaneGeometry, material: MeshBasicMaterial, texture: Texture } | null} */
      let reference = null
      if (overlay) {
        const geometry = new PlaneGeometry(1, 1)
        const uv = geometry.getAttribute('uv')
        for (let index = 0; index < uv.count; index += 1) uv.setY(index, 1 - uv.getY(index))
        uv.needsUpdate = true
        const texture = new Texture(/** @type {any} */ (overlay.bitmap))
        texture.flipY = false
        texture.colorSpace = SRGBColorSpace
        texture.needsUpdate = true
        const imageMaterial = new MeshBasicMaterial({ map: texture, depthWrite: false, side: DoubleSide, toneMapped: false })
        const mesh = new Mesh(geometry, imageMaterial)
        mesh.renderOrder = -1
        mesh.matrixAutoUpdate = false
        mesh.matrix.fromArray(referenceImageMatrix(overlay.frame, overlay.zMm, overlay.placement, overlay.size))
        mesh.matrixWorldNeedsUpdate = true
        group.add(mesh)
        reference = { geometry, material: imageMaterial, texture }
      }

      const aspect = widthPx / heightPx
      /** @type {import('three').Camera} */
      let camera
      /** @type {{ x: number, y: number, label: string } | null} */
      let marker = null
      /** @type {{ x: number, y: number }[][]} `TODO/ai-087`: the marker's outlines, picture pixels. */
      let outlines = []
      if (overlay) {
        const top = frameTopOrthographic(request.boundsMm ?? EMPTY_BOUNDS, aspect)
        const ortho = new OrthographicCamera(-top.halfWidth, top.halfWidth, top.halfHeight, -top.halfHeight, 0.1, top.depth)
        ortho.position.set(top.centerX, top.centerY, top.eyeZ)
        ortho.up.set(0, 1, 0)
        ortho.lookAt(top.centerX, top.centerY, 0)
        camera = ortho
      } else {
        const framed = frameView(request.view, request.boundsMm ?? EMPTY_BOUNDS, graph.camera.fov, aspect)
        const perspective = new PerspectiveCamera(graph.camera.fov, aspect, Math.max(0.01, framed.distanceMm / 1000), framed.distanceMm * 20 + 2000)
        const position = { x: 0, y: 0, z: 0 }
        positionFromSpherical(framed.azimuthDeg, framed.elevationDeg, framed.distanceMm, framed.target, position)
        const up = { x: 0, y: 0, z: 1 }
        upFromSpherical(framed.azimuthDeg, framed.elevationDeg, up)
        perspective.position.set(position.x, position.y, position.z)
        perspective.up.set(up.x, up.y, up.z)
        perspective.lookAt(framed.target.x, framed.target.y, framed.target.z)
        camera = perspective
        marker = markerForCapture(request, framed, graph.camera.fov, widthPx, heightPx)
        outlines = captureOutlines(framed, graph.camera.fov, request.marker?.pathsMm ?? [], widthPx, heightPx)
      }
      camera.updateMatrixWorld(true)

      const target = new WebGLRenderTarget(renderWidth, renderHeight, { type: UnsignedByteType, depthBuffer: true })
      target.texture.colorSpace = SRGBColorSpace
      const pixels = new Uint8Array(renderWidth * renderHeight * 4)

      // Hide what the viewport put in the scene (its bodies, ghosts, overlays), keep the lights
      // and the grid, and put everything back however this ends.
      const scene = graph.scene
      /** @type {Array<[import('three').Object3D, boolean]>} */
      const hidden = []
      for (const child of scene.children) {
        // Over a drawing the grid would only be more lines to confuse with the drawing's own.
        if ((child === graph.grid && !overlay) || /** @type {any} */ (child).isLight) continue
        hidden.push([child, child.visible])
        child.visible = false
      }
      const previousTarget = renderer.getRenderTarget()
      const previousClipping = renderer.localClippingEnabled
      scene.add(group)
      try {
        renderer.localClippingEnabled = plane !== null
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, renderWidth, renderHeight, pixels)
      } finally {
        renderer.setRenderTarget(previousTarget)
        renderer.localClippingEnabled = previousClipping
        scene.remove(group)
        for (const [child, visible] of hidden) child.visible = visible
        for (const object of built) disposeBodyObject(/** @type {any} */ (object))
        for (const made of materials) made.dispose()
        for (const geometry of fieldGeometries) geometry.dispose()
        if (reference) {
          reference.geometry.dispose()
          reference.material.dispose()
          reference.texture.dispose()
        }
        target.dispose()
      }

      const full = canvasOf(renderWidth, renderHeight)
      const fullContext = /** @type {CanvasRenderingContext2D} */ (full.getContext('2d'))
      fullContext.putImageData(new ImageData(flipRows(pixels, renderWidth, renderHeight), renderWidth, renderHeight), 0, 0)
      const out = canvasOf(widthPx, heightPx)
      const context = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d'))
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(full, 0, 0, widthPx, heightPx)
      const stats = pixelStats(context.getImageData(0, 0, widthPx, heightPx).data, rgbOf(colors.background))
      // `TODO/ai-084`: drawn after the statistic, so it never hides a blank picture; plain 2D canvas calls.
      drawAnalysisOutlines(context, outlines, cssOf(colors.overlap), widthPx)
      if (marker) drawAnalysisMarker(context, marker, marker.label, cssOf(colors.overlap), widthPx, heightPx, cssOf(colors.background))
      const url = out.toDataURL('image/png')
      return {
        mediaType: 'image/png',
        data: url.slice(url.indexOf(',') + 1),
        widthPx,
        heightPx,
        contentFraction: stats.contentFraction,
      }
    },
  }
}

// --- the one capture the app has ------------------------------------------------------------

/** @type {ToolCapture | null} */
let active = null

/**
 * The viewport registers its capture on mount and clears it on unmount; the assistant reads it
 * per turn (`src/composables/useAgent.js`). A plain module variable, never reactive: it holds a
 * renderer.
 *
 * @param {ToolCapture | null} capture
 */
export function setViewportCapture(capture) {
  active = capture
}

/**
 * @returns {ToolCapture | null} The mounted viewport's capture, or `null` when there is no
 *   working viewport (not mounted, or WebGL never started / was lost).
 */
export function viewportCapture() {
  return active
}

/**
 * Colour a body's meshes by a result field (`TODO/ai-080`, `capture_view`'s `field`): each mesh
 * wears a material that draws nothing and gets a child split until no edge is longer than one
 * field cell, painted from the field at each vertex over the field's own range.
 *
 * @param {import('three').Object3D} object The body's object, from `createBodyObject`.
 * @param {import('../core/analysis/resultField.js').ResultField} field
 * @param {import('./resultField.js').FieldPalette} palette
 * @param {import('three').Plane | null} plane The section plane, if any.
 * @param {import('three').Material[]} materials Where made materials are kept for disposal.
 * @param {BufferGeometry[]} geometries Where made geometries are kept for disposal.
 * @returns {void}
 */
function paintField(object, field, palette, plane, materials, geometries) {
  const range = fieldStats(field)
  const coloured = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })
  const hidden = new MeshBasicMaterial({ visible: false })
  if (plane) clipMaterial(coloured, plane)
  materials.push(coloured, hidden)
  /** @type {Mesh[]} */
  const meshes = []
  object.traverse((child) => {
    if (child instanceof Mesh) meshes.push(child)
  })
  for (const mesh of meshes) {
    const shared = mesh.geometry
    const flat = shared.index ? shared.toNonIndexed() : shared
    const split = subdivideTriangles(flatOf(flat, 'position'), flatOf(flat, 'normal'), field.cellMm)
    if (flat !== shared) flat.dispose()
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(split.positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(split.normals, 3))
    const colors = new Float32Array(split.positions.length)
    paintFieldColors(split.positions, field, range, palette, colors)
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    geometries.push(geometry)
    mesh.material = hidden
    mesh.add(new Mesh(geometry, coloured))
  }
}

/**
 * An attribute's values, flat, three per vertex; zeros when it is missing.
 *
 * @param {BufferGeometry} geometry Non-indexed.
 * @param {string} name
 * @returns {ArrayLike<number>}
 */
function flatOf(geometry, name) {
  const attribute = /** @type {any} */ (geometry.getAttribute(name))
  const count = geometry.getAttribute('position').count
  if (!attribute) return new Float32Array(count * 3)
  if (!attribute.isInterleavedBufferAttribute && attribute.itemSize === 3) return attribute.array
  const out = new Float32Array(count * 3)
  for (let index = 0; index < count; index += 1) {
    out[index * 3] = attribute.getX(index)
    out[index * 3 + 1] = attribute.getY(index)
    out[index * 3 + 2] = attribute.getZ(index)
  }
  return out
}

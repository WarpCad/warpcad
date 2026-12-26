// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect, vi } from 'vitest'
import { BoxGeometry, Color, Light, LineSegments, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three'
import { createSceneGraph, rebuildGpuResources, VIEWPORT_THEMES } from './scene.js'
import { createOrbitCamera, MAX_DISTANCE_MM, MIN_DISTANCE_MM, STANDARD_VIEWS } from './camera.js'
import { SCENE_THEMES } from './theme.js'

/**
 * Only `createSceneGraph` is covered here — it is deliberately WebGL-free so it
 * runs in plain Node. `createViewport`'s renderer half needs a real GL context
 * and is covered by `e2e/viewport-scaffold.e2e.js` against all three engines,
 * per CLAUDE.md's "mock at the boundary" rule.
 */
describe('createSceneGraph', () => {
  it('has light sources — the render-009 regression guard', () => {
    const graph = createSceneGraph()
    const lights = graph.scene.children.filter((child) => child instanceof Light)
    // SECOND-ATTEMPT.md: "the scene is very dark" shipped twice, the second time
    // three days after it was marked fixed. This asserts the fix at the source.
    expect(lights.length).toBeGreaterThanOrEqual(2)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)
    graph.dispose()
  })

  it('uses a dark but non-black background', () => {
    const graph = createSceneGraph()
    const background = graph.scene.background
    expect(background).toBeInstanceOf(Color)
    const { r, g, b } = /** @type {Color} */ (background)
    expect(r + g + b).toBeGreaterThan(0)
    // Dark-mode primary: still clearly a dark ground, not a light theme.
    expect(Math.max(r, g, b)).toBeLessThan(0.5)
    graph.dispose()
  })

  it('draws both grid tiers plus two axis lines, all with distinct colours', () => {
    const graph = createSceneGraph()
    const tiers = graph.grid.children.filter((child) => child instanceof LineSegments)
    expect(tiers).toHaveLength(4)
    const colors = new Set(
      tiers.map((tier) => /** @type {import('three').LineBasicMaterial} */ (tier.material).color.getHex()),
    )
    expect(colors.size).toBe(4)
    expect(colors.has(VIEWPORT_THEMES.dark.gridMinor)).toBe(true)
    expect(colors.has(VIEWPORT_THEMES.dark.gridMajor)).toBe(true)
    graph.dispose()
  })

  it('exposes the grid spacing so the on-screen readout can label it', () => {
    const graph = createSceneGraph()
    expect(graph.gridLines.minorMm).toBe(10)
    expect(graph.gridLines.majorMm).toBe(50)
    graph.dispose()
  })

  it('starts the three.js camera Z-up', () => {
    const graph = createSceneGraph()
    expect(graph.camera.up.z).toBe(1)
    graph.dispose()
  })

  it('applies the orbit model to the three camera, including at the top-view pole', () => {
    const graph = createSceneGraph()
    const orbit = createOrbitCamera({ distanceMm: 300 })
    orbit.snapTo('top')
    graph.applyCamera(orbit)

    expect(graph.camera.position.x).toBeCloseTo(0, 6)
    expect(graph.camera.position.y).toBeCloseTo(0, 6)
    expect(graph.camera.position.z).toBeCloseTo(300, 6)
    // Looking straight down Z would be degenerate with a naive (0,0,1) up.
    expect(graph.camera.up.y).toBeCloseTo(1, 6)

    // The resulting view matrix must be finite — a gimbal-locked lookAt produces
    // NaNs here, which render as a blank canvas rather than an error.
    graph.camera.updateMatrixWorld(true)
    for (const value of graph.camera.matrixWorldInverse.elements) {
      expect(Number.isFinite(value)).toBe(true)
    }
    graph.dispose()
  })

  it('tracks the pan target rather than always looking at the origin', () => {
    const graph = createSceneGraph()
    const orbit = createOrbitCamera({ ...STANDARD_VIEWS.front, distanceMm: 100 })
    orbit.pan(40, 0)
    graph.applyCamera(orbit)
    expect(graph.camera.position.x).toBeCloseTo(orbit.state.target.x, 6)
    graph.dispose()
  })

  it('updates the projection only when the aspect actually changes', () => {
    const graph = createSceneGraph()
    graph.setAspect(2)
    expect(graph.camera.aspect).toBe(2)
    graph.setAspect(0)
    graph.setAspect(Number.NaN)
    expect(graph.camera.aspect).toBe(2)
    graph.dispose()
  })

  it('builds a light scene when the browser asks for one', () => {
    // The canvas has to follow `prefers-color-scheme` too — light DOM chrome
    // around a hardcoded dark scene is a visual bug no DOM assertion can see.
    const graph = createSceneGraph({ theme: 'light' })
    const { r, g, b } = /** @type {Color} */ (graph.scene.background)
    expect((r + g + b) / 3).toBeGreaterThan(0.5)
    graph.dispose()
  })

  it('repaints background and every grid tier when the theme changes', () => {
    const graph = createSceneGraph({ theme: 'dark' })
    const tierColor = () =>
      graph.grid.children
        .filter((child) => child instanceof LineSegments)
        .map((tier) => /** @type {import('three').LineBasicMaterial} */ (tier.material).color.getHex())

    expect(tierColor()).toEqual([
      VIEWPORT_THEMES.dark.gridMinor,
      VIEWPORT_THEMES.dark.gridMajor,
      VIEWPORT_THEMES.dark.axisX,
      VIEWPORT_THEMES.dark.axisY,
    ])

    expect(graph.setTheme('light')).toBe(true)
    expect(graph.theme).toBe('light')
    expect(/** @type {Color} */ (graph.scene.background).getHex()).toBe(
      VIEWPORT_THEMES.light.background,
    )
    expect(tierColor()).toEqual([
      VIEWPORT_THEMES.light.gridMinor,
      VIEWPORT_THEMES.light.gridMajor,
      VIEWPORT_THEMES.light.axisX,
      VIEWPORT_THEMES.light.axisY,
    ])

    // Idempotent, and unknown names are ignored rather than blanking the scene.
    expect(graph.setTheme('light')).toBe(false)
    expect(graph.setTheme('solarized')).toBe(false)
    expect(graph.theme).toBe('light')
    graph.dispose()
  })

  it('takes a SceneTheme read from the tokens and recolours the existing instances in place (TODO/render-008)', () => {
    const graph = createSceneGraph({ theme: 'dark' })
    const tiers = graph.grid.children.filter((child) => child instanceof LineSegments)
    const materials = tiers.map((tier) => tier.material)
    const background = graph.scene.background
    const lights = graph.scene.children.filter((child) => child instanceof Light)
    const lightColors = lights.map((light) => light.color)

    // Not either fallback: proves the colours come from the object handed in, not a name lookup.
    const custom = Object.freeze({
      ...SCENE_THEMES.light,
      background: 0x101010,
      gridMinor: 0x202020,
      gridMajor: 0x303030,
      axisX: 0x404040,
      axisY: 0x505050,
      lightSky: 0x606060,
      lightGround: 0x707070,
      lightFill: 0x808080,
      lightKey: 0x909090,
    })
    expect(graph.setTheme(custom)).toBe(true)
    expect(graph.sceneTheme).toBe(custom)
    expect(graph.theme).toBe('light')

    // Same instances: a theme change allocates nothing the render path then has to pick up.
    expect(graph.scene.background).toBe(background)
    expect(graph.grid.children.filter((child) => child instanceof LineSegments).map((tier) => tier.material)).toEqual(materials)
    for (const [index, light] of lights.entries()) expect(light.color, light.type).toBe(lightColors[index])

    expect(/** @type {Color} */ (graph.scene.background).getHex()).toBe(0x101010)
    expect(materials.map((m) => /** @type {import('three').LineBasicMaterial} */ (m).color.getHex())).toEqual([0x202020, 0x303030, 0x404040, 0x505050])
    const hemisphere = /** @type {import('three').HemisphereLight} */ (lights.find((light) => light.type === 'HemisphereLight'))
    expect(hemisphere.color.getHex()).toBe(0x606060)
    expect(hemisphere.groundColor.getHex()).toBe(0x707070)
    const directional = lights.filter((light) => light.type === 'DirectionalLight').map((light) => light.color.getHex())
    expect(directional.sort()).toEqual([0x808080, 0x909090].sort())
    expect(lights.find((light) => light.type === 'AmbientLight')?.color.getHex()).toBe(0x909090)

    // A fresh read with the same values is not a change.
    expect(graph.setTheme({ ...custom })).toBe(false)
    graph.dispose()
  })

  it('builds its lights from the theme it starts with', () => {
    const graph = createSceneGraph({ theme: SCENE_THEMES.dark })
    const hemisphere = /** @type {import('three').HemisphereLight} */ (graph.scene.children.find((child) => child.type === 'HemisphereLight'))
    expect(hemisphere.color.getHex()).toBe(SCENE_THEMES.dark.lightSky)
    expect(hemisphere.groundColor.getHex()).toBe(SCENE_THEMES.dark.lightGround)
    expect(/** @type {Color} */ (graph.scene.background).getHex()).toBe(SCENE_THEMES.dark.background)
    graph.dispose()
  })

  it('keeps both palettes legible: grid tiers contrast with their background', () => {
    // Measured on the authored sRGB bytes, not three.js `Color` channels —
    // `setHex` converts to linear working space, which squashes the difference
    // between two dark colours to near nothing and would make this check pass or
    // fail for reasons that have nothing to do with what a user sees.
    /** @param {number} hex @returns {[number, number, number]} */
    const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
    /** @param {number} a @param {number} b */
    const contrast = (a, b) => {
      const [ar, ag, ab] = rgb(a)
      const [br, bg, bb] = rgb(b)
      return (Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb)) / 255
    }

    for (const [name, palette] of Object.entries(VIEWPORT_THEMES)) {
      const tiers = /** @type {const} */ ([
        ['gridMinor', palette.gridMinor],
        ['gridMajor', palette.gridMajor],
        ['axisX', palette.axisX],
        ['axisY', palette.axisY],
      ])
      for (const [tier, color] of tiers) {
        expect(contrast(color, palette.background), `${name}.${tier}`).toBeGreaterThan(0.15)
      }
      // Major lines must read as brighter/stronger than minor ones, or the grid
      // has no readable 50mm rhythm.
      expect(
        contrast(palette.gridMajor, palette.background),
        `${name}: major vs minor emphasis`,
      ).toBeGreaterThan(contrast(palette.gridMinor, palette.background))
    }
  })

  it('empties the scene on dispose', () => {
    const graph = createSceneGraph()
    graph.dispose()
    expect(graph.scene.children).toHaveLength(0)
  })
})

/**
 * `TODO/render-006`: after a context restore, every material and every texture with image data is
 * marked for re-upload. The renderer is a stub: only its context's `isContextLost` is read.
 */
describe('rebuildGpuResources', () => {
  /** @param {boolean} lost */
  const rendererWith = (lost) => /** @type {any} */ ({ getContext: () => ({ isContextLost: () => lost }) })

  it('marks every material once, lights and grid included, and only textures that have an image', () => {
    const graph = createSceneGraph()
    const shared = new MeshStandardMaterial()
    const mapped = new MeshStandardMaterial()
    mapped.map = new Texture(/** @type {any} */ ({ width: 2, height: 2 }))
    const empty = new Texture()
    mapped.emissiveMap = empty
    graph.scene.add(new Mesh(new BoxGeometry(), shared), new Mesh(new BoxGeometry(), shared), new Mesh(new BoxGeometry(), mapped))
    const sharedVersion = shared.version
    const mapVersion = mapped.map.version
    const emptyVersion = empty.version

    const marked = rebuildGpuResources(rendererWith(false), graph.scene)

    // Four grid tiers plus the two body materials; the lights have no material and need none.
    expect(marked).toEqual({ materials: 6, textures: 1 })
    expect(shared.version).toBe(sharedVersion + 1)
    expect(mapped.map.version).toBe(mapVersion + 1)
    expect(empty.version).toBe(emptyVersion)
    expect(graph.scene.children.filter((child) => child instanceof Light).length).toBeGreaterThan(0)
  })

  it('does nothing while the context is still lost', () => {
    const graph = createSceneGraph()
    const material = new MeshStandardMaterial()
    graph.scene.add(new Mesh(new BoxGeometry(), material))
    const version = material.version
    expect(rebuildGpuResources(rendererWith(true), graph.scene)).toBeNull()
    expect(material.version).toBe(version)
  })

  it('handles a mesh with an array of materials and an empty scene', () => {
    const graph = createSceneGraph()
    const a = new MeshStandardMaterial()
    const b = new MeshStandardMaterial()
    graph.scene.add(new Mesh(new BoxGeometry(), [a, b, a]))
    expect(rebuildGpuResources(rendererWith(false), graph.scene)?.materials).toBe(6)
    graph.dispose()
    expect(rebuildGpuResources(rendererWith(false), graph.scene)).toEqual({ materials: 0, textures: 0 })
  })
})

/**
 * The camera's depth range (`TODO/render-013`): the far plane was fixed at 40 m while the camera goes
 * to 100 m, so a large model vanished when zoomed out.
 */
describe('createSceneGraph depth range', () => {
  /** The corners of a cube of edge `sizeMm` centred on the origin. @param {number} sizeMm */
  function corners(sizeMm) {
    const h = sizeMm / 2
    return [-h, h].flatMap((x) => [-h, h].flatMap((y) => [-h, h].map((z) => new Vector3(x, y, z))))
  }

  /** Each corner's distance ahead of the camera, along the view axis. */
  function depths(/** @type {ReturnType<typeof createSceneGraph>} */ graph, /** @type {number} */ sizeMm) {
    graph.camera.updateMatrixWorld(true)
    return corners(sizeMm).map((corner) => -corner.applyMatrix4(graph.camera.matrixWorldInverse).z)
  }

  it.each(
    [14000, 20000].flatMap((size) => [MIN_DISTANCE_MM, 1000, 46959, MAX_DISTANCE_MM].map((distance) => [size, distance])),
  )('keeps the far corners of a %i mm cube inside near and far at %i mm', (size, distanceMm) => {
    const graph = createSceneGraph()
    graph.applyCamera(createOrbitCamera({ distanceMm }))
    const farthest = Math.max(...depths(graph, size))
    expect(farthest).toBeGreaterThan(graph.camera.near)
    expect(farthest).toBeLessThan(graph.camera.far)
    graph.dispose()
  })

  it.each([14000, 20000])('draws a %i mm cube whole from where the view frames it', (size) => {
    for (const aspect of [390 / 844, 1440 / 900]) {
      const orbit = createOrbitCamera()
      const h = size / 2
      orbit.frameBounds([-h, -h, -h], [h, h, h], aspect)
      const graph = createSceneGraph()
      graph.setAspect(aspect)
      graph.applyCamera(orbit)
      const all = depths(graph, size)
      expect(Math.min(...all)).toBeGreaterThan(graph.camera.near)
      expect(Math.max(...all)).toBeLessThan(graph.camera.far)
      graph.dispose()
    }
  })

  it('keeps a long model inside the far plane with the camera close to one end of it', () => {
    const graph = createSceneGraph()
    const orbit = createOrbitCamera({ distanceMm: 100, target: { x: -100000, y: 0, z: 0 } })
    orbit.snapTo('left')
    graph.applyCamera(orbit)
    graph.camera.updateMatrixWorld(true)
    const otherEnd = -new Vector3(100000, 0, 0).applyMatrix4(graph.camera.matrixWorldInverse).z
    expect(otherEnd).toBeLessThan(graph.camera.far)
    graph.dispose()
  })

  it('keeps the near plane at 1 mm up to 1 m out, well in front of a surface at the closest zoom', () => {
    const graph = createSceneGraph()
    for (const distanceMm of [MIN_DISTANCE_MM, 420, 1000]) {
      graph.applyCamera(createOrbitCamera({ distanceMm }))
      expect(graph.camera.near).toBe(1)
    }
    expect(graph.camera.near).toBeLessThan(MIN_DISTANCE_MM)
    graph.dispose()
  })

  it('moves the near plane out with the camera past 1 m, for depth precision', () => {
    const graph = createSceneGraph()
    for (const distanceMm of [5000, 46959, MAX_DISTANCE_MM]) {
      graph.applyCamera(createOrbitCamera({ distanceMm }))
      expect(graph.camera.near).toBeCloseTo(distanceMm / 1000, 9)
    }
    graph.dispose()
  })

  it('rebuilds the projection only when the near plane changes', () => {
    const graph = createSceneGraph()
    const orbit = createOrbitCamera({ distanceMm: 420 })
    graph.applyCamera(orbit)
    const update = vi.spyOn(graph.camera, 'updateProjectionMatrix')
    orbit.orbit(10, 5)
    orbit.dolly(2)
    graph.applyCamera(orbit)
    expect(update).not.toHaveBeenCalled()
    orbit.dolly(10)
    graph.applyCamera(orbit)
    expect(update).toHaveBeenCalledTimes(1)
    orbit.pan(50, 50)
    graph.applyCamera(orbit)
    expect(update).toHaveBeenCalledTimes(1)
    // The matrix in use is the one built from the new planes.
    const fresh = graph.camera.clone()
    fresh.updateProjectionMatrix()
    expect(graph.camera.projectionMatrix.equals(fresh.projectionMatrix)).toBe(true)
    graph.dispose()
  })
})

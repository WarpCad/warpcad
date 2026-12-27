// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { acceptsOperandCount, assertOperandCount, getEntry, registry } from './registry.js'
import { add, calcCenterWith, calcSnap, centroidOf, combine, createGroup, isGroup, pick } from './group.js'
import { evaluate, evaluateOp, expand } from './index.js'
import { HARDWARE_LIBRARY, PRIMITIVE_LIBRARY } from '../library.js'

const { booleans, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Geom2 */

/**
 * Call a native entry's builder directly, bypassing the fold.
 *
 * Returns `Geom3 | Geom2` rather than a solid: `profile.roundedRectangle` builds a
 * flat profile (TODO/core-012), and the tests below measure it the same way.
 *
 * @param {string} op
 * @param {{ params?: Record<string, any>, inputs?: any[] }} [args]
 * @returns {Geom3 | Geom2}
 */
function build(op, { params = {}, inputs = [] } = {}) {
  const entry = getEntry(op)
  if (!entry.build) throw new Error(`${op} is not a native op`)
  // A `rawOperands` entry is handed `{ value, pieces }` rather than geometry, so
  // bare geometry passed here is wrapped for it (TODO/core-024 made the two
  // `transform.*` ops raw, and every call below predates that). An input that is
  // already an operand — how the `group.snap`/`group.align` cases call this — has a
  // `value` key and is passed through untouched; neither a `Geom3` nor a `Group`
  // has one.
  const resolved =
    entry.rawOperands === true
      ? inputs.map((input) => (input && input.value !== undefined ? input : { value: input }))
      : inputs
  // A `group.*` entry may hand back a Group (TODO/core-013); no test below calls
  // this helper on one, and the two that measure a group go through `evaluate`.
  return /** @type {Geom3 | Geom2} */ (entry.build({ params, inputs: resolved }))
}

/** @param {Geom3 | Geom2} geometry */
const boundsOf = (geometry) => measurements.measureBoundingBox(geometry)

describe('registry shape', () => {
  it('tags every entry composite or native and gives every one an operandCount', () => {
    const ops = Object.keys(registry)
    expect(ops.length).toBeGreaterThan(0)
    for (const op of ops) {
      const entry = registry[op]
      expect(['native', 'composite']).toContain(entry.kind)
      expect([0, 1, '2+']).toContain(entry.operandCount)
      if (entry.kind === 'native') expect(typeof entry.build).toBe('function')
      else expect(typeof entry.recipe).toBe('function')
    }
  })

  it('carries the three native entries this spike is built on', () => {
    expect(registry['primitive.cuboid']).toMatchObject({ kind: 'native', operandCount: 0 })
    expect(registry['boolean.union']).toMatchObject({ kind: 'native', operandCount: '2+' })
    expect(registry['boolean.subtract']).toMatchObject({ kind: 'native', operandCount: '2+' })
  })

  it('says per entry whether an operand may be addressed by sub-part (TODO/core-024)', () => {
    // The decision, pinned as data rather than as prose. Two orthogonal flags:
    // `rawOperands` asks whether `build` sees the value un-combined, and
    // `subPartOperands` asks whether the *record* may name a subset of its parts.
    for (const op of ['boolean.union', 'boolean.subtract', 'boolean.intersect']) {
      // A boolean consumes its operands into one new solid, so naming a subset
      // costs nothing that was not already being discarded — but it still wants
      // flat geometry, exactly as before.
      expect(registry[op].subPartOperands, op).toBe(true)
      expect(registry[op].rawOperands, op).toBeUndefined()
    }
    for (const op of ['group.snap', 'group.align']) {
      expect(registry[op].subPartOperands, op).toBe(true)
      expect(registry[op].rawOperands, op).toBe(true)
    }
    for (const op of ['transform.translate', 'transform.rotate', 'transform.mirror']) {
      // A transform edits one body in place: it must see a group to keep it whole,
      // and must refuse a sub-part address, since honouring one would silently
      // delete the parts it did not name. `transform.mirror` (TODO/core-028) makes a
      // new body rather than editing one, but the same argument holds for the copy:
      // a mirrored bolt must still be a whole bolt.
      expect(registry[op].rawOperands, op).toBe(true)
      expect(registry[op].subPartOperands, op).toBeUndefined()
    }
    // And nothing else has quietly acquired either flag.
    const addressable = Object.keys(registry).filter((op) => registry[op].subPartOperands)
    expect(addressable.sort()).toEqual([
      'boolean.intersect',
      'boolean.subtract',
      'boolean.union',
      'group.align',
      'group.snap',
    ])
  })

  it('carries all seven base creation primitives, each creating geometry from nothing', () => {
    // §6's Base creation rows, and the set TODO/ui-010's Library panel lists. The
    // panel is built by iterating this registry, so a missing entry here is a
    // missing row there — that is the point of asserting the whole set.
    for (const op of [
      'primitive.cuboid',
      'primitive.cylinder',
      'primitive.cone',
      'primitive.hexagon',
      'primitive.triangle',
      'primitive.tube',
      'primitive.sphere',
    ]) {
      expect(registry[op], op).toMatchObject({ kind: 'native', operandCount: 0 })
    }
  })

  it('gives every creation op the UI metadata the Library panel is built from', () => {
    // CLAUDE.md's creation-vs-operation rule: "read the registry, don't hardcode a
    // list" only produces a working UI if the registry itself encodes what the UI
    // needs. A row needs a human label and a set of default params to drop with.
    for (const [op, entry] of Object.entries(registry)) {
      const ui = entry.ui
      if (!ui) continue
      expect(typeof ui.label, op).toBe('string')
      expect(ui.label.length, op).toBeGreaterThan(0)
      expect(typeof ui.defaults, op).toBe('object')
      // A composite has no `build` of its own to call — TODO/ui-030 gave the
      // `hardware.*` four this same metadata — so it is checked through the fold
      // that actually builds it. The claim is identical either way: a row's
      // defaults must really produce geometry, or the panel offers a drag that
      // throws on release.
      if (entry.kind === 'composite') {
        expect(() => evaluateOp(op, ui.defaults), op).not.toThrow()
      } else {
        expect(() => build(op, { params: ui.defaults }), op).not.toThrow()
      }
    }
    for (const op of Object.keys(registry).filter((key) => key.startsWith('primitive.'))) {
      expect(registry[op]?.ui, `${op} has no ui metadata`).toBeTruthy()
    }
  })

  it('carries hardware.bolt as a composite that creates geometry from nothing', () => {
    expect(registry['hardware.bolt']).toMatchObject({ kind: 'composite', operandCount: 0 })
  })

  it('carries §6’s three kit parts as composites that create geometry from nothing', () => {
    for (const op of ['kit.board', 'kit.boardFrame', 'kit.anchor']) {
      expect(registry[op], op).toMatchObject({ kind: 'composite', operandCount: 0 })
    }
  })

  it('keeps the 2D profile ops out of the primitive.* namespace, and out of the panel', () => {
    // TODO/core-012: `src/core/library.js` filters registry keys on `primitive.` and
    // throws on any match without `ui` metadata, so naming a geom2-producing op
    // `primitive.roundedRectangle` would either break the Library panel's build or
    // offer a flat profile as a draggable body. Neither of these is a placeable row.
    for (const op of ['profile.roundedRectangle', 'profile.extrudeLinear']) {
      expect(op.startsWith('primitive.'), op).toBe(false)
      expect(registry[op]?.ui, `${op} must not be offered as a catalogue row`).toBeUndefined()
    }
  })
})

describe('the 2D profile layer (TODO/core-012)', () => {
  const { geometries } = modeling

  it('builds a rounded rectangle as a 2D profile, not a solid', () => {
    const profile = build('profile.roundedRectangle', {
      params: { size: [40, 30], roundRadius: 3 },
    })
    expect(geometries.geom2.isA(profile)).toBe(true)
    expect(geometries.geom3.isA(profile)).toBe(false)
    const [min, max] = boundsOf(profile)
    expect(max[0] - min[0]).toBeCloseTo(40, 6)
    expect(max[1] - min[1]).toBeCloseTo(30, 6)
  })

  it('treats a zero corner radius as a square corner rather than an error', () => {
    const profile = build('profile.roundedRectangle', { params: { size: [10, 10] } })
    const [min, max] = boundsOf(profile)
    expect(max[0] - min[0]).toBeCloseTo(10, 6)
  })

  it('names the op and the parameter when a corner radius cannot fit', () => {
    // Upstream's own message — "roundRadius must be smaller than the radius of all
    // dimensions" — names neither, and fires for the sliver just under half too.
    expect(() =>
      build('profile.roundedRectangle', { params: { size: [10, 10], roundRadius: 5 } })
    ).toThrow(/profile\.roundedRectangle: roundRadius must be smaller than half/)
    expect(() =>
      build('profile.roundedRectangle', { params: { size: [10, 10], roundRadius: 4.999999 } })
    ).toThrow(/profile\.roundedRectangle: roundRadius/)
    expect(() =>
      build('profile.roundedRectangle', { params: { size: [0, 10], roundRadius: 1 } })
    ).toThrow(/profile\.roundedRectangle: size\[0\]/)
  })

  it('extrudes a profile into a solid of the requested height, based on z = 0', () => {
    const profile = build('profile.roundedRectangle', {
      params: { size: [40, 30], roundRadius: 3 },
    })
    const prism = build('profile.extrudeLinear', { params: { height: 1.62 }, inputs: [profile] })
    expect(geometries.geom3.isA(prism)).toBe(true)
    const [min, max] = boundsOf(prism)
    expect(min[2]).toBeCloseTo(0, 6)
    expect(max[2]).toBeCloseTo(1.62, 6)
  })

  it('rejects a solid operand instead of silently passing it through', () => {
    // Upstream `extrudeLinear` returns anything that is neither geom2 nor path2
    // *unchanged*, so without this guard the mistake would surface as wrong geometry
    // several records later, with nothing pointing back at the cause.
    const solid = build('primitive.cuboid', { params: { size: [10, 10, 10] } })
    expect(() =>
      build('profile.extrudeLinear', { params: { height: 2 }, inputs: [solid] })
    ).toThrow(/profile\.extrudeLinear: operand must be a 2D profile \(geom2\), got a 3D solid/)
  })

  it('rejects a non-positive extrusion height', () => {
    const profile = build('profile.roundedRectangle', { params: { size: [10, 10] } })
    expect(() => build('profile.extrudeLinear', { params: { height: 0 }, inputs: [profile] })).toThrow(
      /profile\.extrudeLinear: height/
    )
  })

  it('needs exactly one operand to extrude, and none to build a profile', () => {
    expect(acceptsOperandCount('profile.roundedRectangle', 0)).toBe(true)
    expect(acceptsOperandCount('profile.roundedRectangle', 1)).toBe(false)
    expect(acceptsOperandCount('profile.extrudeLinear', 1)).toBe(true)
    expect(acceptsOperandCount('profile.extrudeLinear', 0)).toBe(false)
  })

  it('getEntry names the unknown op and does not return undefined', () => {
    expect(() => getEntry('primitive.dodecahedron')).toThrow(/primitive\.dodecahedron/)
  })

  it('getEntry/acceptsOperandCount/assertOperandCount all honour a caller-supplied registry', () => {
    // Regression: found while building core-002's replay engine against a fake
    // registry (CLAUDE.md's "always mock at the boundary") — these three used to
    // always check the real, hardcoded registry regardless of what `ops` a record
    // was actually resolved against, so `evaluate({ registry: fakeRegistry })`
    // rejected every op in the fake registry as "unknown", even ones it defined.
    const fakeOps = Object.freeze({
      'fake.thing': /** @type {import('./registry.js').RegistryEntry} */ ({
        kind: 'native',
        operandCount: '2+',
      }),
    })
    expect(() => getEntry('fake.thing')).toThrow(/fake\.thing/)
    expect(getEntry('fake.thing', fakeOps)).toBe(fakeOps['fake.thing'])
    expect(acceptsOperandCount('fake.thing', 2, fakeOps)).toBe(true)
    expect(acceptsOperandCount('fake.thing', 1, fakeOps)).toBe(false)
    expect(() => assertOperandCount('fake.thing', 1, fakeOps)).toThrow(/2 or more/)
    expect(() => assertOperandCount('fake.thing', 2, fakeOps)).not.toThrow()
  })
})

describe('acceptsOperandCount — the UI tool-enablement gate', () => {
  it('lets a creation op run with no selection and blocks it with one', () => {
    expect(acceptsOperandCount('primitive.cuboid', 0)).toBe(true)
    expect(acceptsOperandCount('primitive.cuboid', 1)).toBe(false)
    expect(acceptsOperandCount('hardware.bolt', 0)).toBe(true)
    expect(acceptsOperandCount('hardware.bolt', 2)).toBe(false)
  })

  it('requires exactly one operand for a single-object edit', () => {
    expect(acceptsOperandCount('transform.translate', 0)).toBe(false)
    expect(acceptsOperandCount('transform.translate', 1)).toBe(true)
    expect(acceptsOperandCount('transform.translate', 2)).toBe(false)
  })

  it('requires two or more operands for a boolean', () => {
    expect(acceptsOperandCount('boolean.union', 1)).toBe(false)
    expect(acceptsOperandCount('boolean.union', 2)).toBe(true)
    expect(acceptsOperandCount('boolean.union', 5)).toBe(true)
    expect(acceptsOperandCount('boolean.subtract', 1)).toBe(false)
    expect(acceptsOperandCount('boolean.subtract', 2)).toBe(true)
  })
})

describe('native builders', () => {
  it('primitive.cuboid is centred on the origin, V3-style', () => {
    expect(boundsOf(build('primitive.cuboid', { params: { size: [40, 20, 10] } }))).toEqual([
      [-20, -10, -5],
      [20, 10, 5],
    ])
  })

  it('primitive.cuboid honours an explicit centre in millimetres', () => {
    expect(
      boundsOf(build('primitive.cuboid', { params: { size: [2, 2, 2], center: [0, 0, 5] } }))
    ).toEqual([
      [-1, -1, 4],
      [1, 1, 6],
    ])
  })

  it('primitive.cylinder takes a diameter, not a radius', () => {
    const bounds = boundsOf(build('primitive.cylinder', { params: { diameter: 10, height: 20 } }))
    expect(bounds[0][0]).toBeCloseTo(-5, 9)
    expect(bounds[1][2]).toBeCloseTo(10, 9)
  })

  it('primitive.hexagon has a vertex on +X and flats at r*sqrt(3)/2, like jscad-utils', () => {
    const bounds = boundsOf(build('primitive.hexagon', { params: { diameter: 18, height: 6.5 } }))
    expect(bounds[1][0]).toBeCloseTo(9, 9)
    expect(bounds[1][1]).toBeCloseTo((9 * Math.sqrt(3)) / 2, 9)
    expect(bounds[1][2]).toBeCloseTo(3.25, 9)
  })

  it('transform.translate moves its single input by a millimetre vector', () => {
    const cube = build('primitive.cuboid', { params: { size: [2, 2, 2] } })
    const moved = build('transform.translate', {
      params: { vector: [0, 0, 5] },
      inputs: [cube],
    })
    expect(boundsOf(moved)).toEqual([
      [-1, -1, 4],
      [1, 1, 6],
    ])
  })

  it('transform.rotate takes degrees and turns its input about its own centre', () => {
    // Degrees in, radians at the registry boundary — this module's own documented
    // unit convention, and the reason no component ever sees a radian.
    const bar = build('primitive.cuboid', { params: { size: [20, 4, 4], center: [0, 0, 10] } })
    const turned = build('transform.rotate', {
      params: { angles: [0, 0, 90], center: [0, 0, 10] },
      inputs: [bar],
    })
    const bounds = boundsOf(turned)
    // A quarter turn about Z swaps the 20 mm and 4 mm extents...
    expect(bounds[1][0] - bounds[0][0]).toBeCloseTo(4, 6)
    expect(bounds[1][1] - bounds[0][1]).toBeCloseTo(20, 6)
    // ...and rotating about the body's *own* centre leaves it where it was,
    // rather than flinging it around the world origin.
    expect((bounds[0][0] + bounds[1][0]) / 2).toBeCloseTo(0, 6)
    expect((bounds[0][2] + bounds[1][2]) / 2).toBeCloseTo(10, 6)
  })

  it('transform.rotate defaults its centre to the world origin', () => {
    const bar = build('primitive.cuboid', { params: { size: [20, 4, 4], center: [20, 0, 0] } })
    const turned = build('transform.rotate', { params: { angles: [0, 0, 90] }, inputs: [bar] })
    const bounds = boundsOf(turned)
    // Rotated about [0,0,0], the bar swings from +X onto +Y.
    expect((bounds[0][0] + bounds[1][0]) / 2).toBeCloseTo(0, 6)
    expect((bounds[0][1] + bounds[1][1]) / 2).toBeCloseTo(20, 6)
  })

  it('transform.rotate rejects a non-finite angle rather than emitting NaN geometry', () => {
    const cube = build('primitive.cuboid', { params: { size: [2, 2, 2] } })
    expect(() =>
      build('transform.rotate', { params: { angles: [0, Number.NaN, 0] }, inputs: [cube] })
    ).toThrow(/angles/)
  })

  it('transform.rotate is a single-operand edit, like transform.translate', () => {
    expect(registry['transform.rotate']).toMatchObject({ kind: 'native', operandCount: 1 })
    expect(acceptsOperandCount('transform.rotate', 0)).toBe(false)
    expect(acceptsOperandCount('transform.rotate', 1)).toBe(true)
    expect(acceptsOperandCount('transform.rotate', 2)).toBe(false)
  })

  describe('transform.mirror — TODO/core-028', () => {
    it('is a single-operand op, whole-group, never sub-part addressed', () => {
      expect(registry['transform.mirror']).toMatchObject({
        kind: 'native',
        operandCount: 1,
        rawOperands: true,
      })
      expect(registry['transform.mirror'].subPartOperands).toBeUndefined()
      expect(acceptsOperandCount('transform.mirror', 0)).toBe(false)
      expect(acceptsOperandCount('transform.mirror', 1)).toBe(true)
      expect(acceptsOperandCount('transform.mirror', 2)).toBe(false)
    })

    it('carries no lineage marker: nothing about the entry says "supersede your operand"', () => {
      // The decision, pinned as data: a mirror is creation-shaped, and the registry
      // has no field that would make a caller treat it like `modify.*`. The document
      // layer's own default — a record with no `supersedes`/`consumes` is a new
      // lineage root — is the whole mechanism. See the entry's comment.
      const entry = /** @type {Record<string, unknown>} */ (registry['transform.mirror'])
      expect(Object.keys(entry).sort()).toEqual(['build', 'kind', 'operandCount', 'rawOperands'])
      expect(entry.ui).toBeUndefined()
    })

    it('reflects about an explicit point in millimetres', () => {
      const cube = build('primitive.cuboid', { params: { size: [4, 4, 4], center: [0, 20, 0] } })
      const reflected = build('transform.mirror', {
        params: { axis: 'y', pointMm: [0, 0, 0] },
        inputs: [cube],
      })
      const [min, max] = boundsOf(reflected)
      expect(min[1]).toBeCloseTo(-22, 9)
      expect(max[1]).toBeCloseTo(-18, 9)
      expect(min[0]).toBeCloseTo(-2, 9)
    })

    it('defaults the point to the body’s own centre, as group.js does', () => {
      const cube = build('primitive.cuboid', { params: { size: [4, 4, 4], center: [0, 20, 0] } })
      const reflected = build('transform.mirror', { params: { axis: 'y' }, inputs: [cube] })
      const [min, max] = boundsOf(reflected)
      expect(min[1]).toBeCloseTo(18, 9)
      expect(max[1]).toBeCloseTo(22, 9)
    })

    it('rejects a missing or unknown axis rather than defaulting to one', () => {
      const cube = build('primitive.cuboid', { params: { size: [2, 2, 2] } })
      expect(() => build('transform.mirror', { params: {}, inputs: [cube] })).toThrow(/axis/)
      expect(() => build('transform.mirror', { params: { axis: 'xy' }, inputs: [cube] })).toThrow(/axis/)
    })

    it('in a fold, leaves the source record’s value untouched and adds a second one', () => {
      const { byId } = evaluate([
        { id: 'cube', op: 'primitive.cuboid', params: { size: [4, 4, 4], center: [20, 0, 0] } },
        { id: 'cube-mirror', op: 'transform.mirror', target: 'cube', params: { axis: 'x', pointMm: [0, 0, 0] } },
      ])
      const source = /** @type {Geom3} */ (byId.get('cube'))
      const copy = /** @type {Geom3} */ (byId.get('cube-mirror'))
      expect(boundsOf(source)[0][0]).toBeCloseTo(18, 9)
      expect(boundsOf(copy)[0][0]).toBeCloseTo(-22, 9)
    })

    it('keeps a composite whole: a mirrored bolt still has its head, thread and tap', () => {
      const defaults = registry['hardware.bolt'].ui?.defaults
      const { byId } = evaluate([
        { id: 'bolt', op: 'hardware.bolt', params: defaults },
        { id: 'bolt-mirror', op: 'transform.mirror', target: 'bolt', params: { axis: 'z', pointMm: [0, 0, 0] } },
      ])
      const source = byId.get('bolt')
      const copy = byId.get('bolt-mirror')
      if (!isGroup(source) || !isGroup(copy)) throw new Error('a bolt is a group, and so is its mirror')
      expect(copy.names).toEqual(source.names)
      expect(Object.keys(copy.parts).sort()).toEqual(Object.keys(source.parts).sort())
    })
  })

  it('boolean.union merges every input', () => {
    const a = build('primitive.cuboid', { params: { size: [2, 2, 2], center: [-3, 0, 0] } })
    const b = build('primitive.cuboid', { params: { size: [2, 2, 2], center: [3, 0, 0] } })
    expect(boundsOf(build('boolean.union', { inputs: [a, b] }))).toEqual([
      [-4, -1, -1],
      [4, 1, 1],
    ])
  })

  it('boolean.subtract removes every input after the first', () => {
    const a = build('primitive.cuboid', { params: { size: [10, 10, 10] } })
    const b = build('primitive.cuboid', { params: { size: [10, 10, 6], center: [0, 0, 5] } })
    const result = build('boolean.subtract', { inputs: [a, b] })
    expect(boundsOf(result)[1][2]).toBeCloseTo(2, 6)
  })

  it('boolean.intersect keeps only the volume every input shares (TODO/ui-014)', () => {
    // Two 10 mm cubes offset by 6 mm along X overlap in a 4 × 10 × 10 slab.
    const a = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [-3, 0, 0] } })
    const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [3, 0, 0] } })
    expect(boundsOf(build('boolean.intersect', { inputs: [a, b] }))).toEqual([
      [-2, -5, -5],
      [2, 5, 5],
    ])
  })

  it('boolean.intersect is a 2-or-more operand op, like the other two booleans', () => {
    expect(registry['boolean.intersect']).toMatchObject({ kind: 'native', operandCount: '2+' })
    expect(acceptsOperandCount('boolean.intersect', 1)).toBe(false)
    expect(acceptsOperandCount('boolean.intersect', 2)).toBe(true)
    expect(acceptsOperandCount('boolean.intersect', 5)).toBe(true)
    // It is an *operation*, not a catalogue row: the Library panel is built by
    // iterating `primitive.*` entries with `ui` metadata, and an operation that
    // leaked in there would be the undifferentiated create/operate dropdown
    // CLAUDE.md's Interaction Model rules out.
    expect(registry['boolean.intersect'].ui).toBeUndefined()
  })

  describe('group.assemble params.colors — TODO/io-027', () => {
    const cube = () => primitives.cuboid({ size: [1, 1, 1] })
    const assemble = (/** @type {any} */ extra) =>
      /** @type {any} */ (build('group.assemble', { params: { names: ['a', 'b'], ...extra }, inputs: [cube(), cube()].map((value) => ({ value })) }))

    it('without colors folds exactly as before (no colours)', () => {
      expect(assemble({}).colors).toEqual({})
    })

    it('bakes one recipe colour per operand; null leaves a part uncoloured', () => {
      const group = assemble({ colors: [{ color: 0x447766 }, null] })
      expect(group.colors.a).toMatchObject({ color: 0x447766, alpha: 1 })
      expect(group.colors.b).toBeUndefined()
      const alpha = assemble({ colors: [null, { color: 0xe8ad23, colorAlpha: 0.5 }] })
      expect(alpha.colors.b.alpha).toBeCloseTo(0.5, 6)
    })

    it('refuses a wrong-length array, a non-array, and a bad entry', () => {
      expect(() => assemble({ colors: [{ color: 1 }] })).toThrow(/colors/)
      expect(() => assemble({ colors: 'red' })).toThrow(/colors/)
      expect(() => assemble({ colors: [{ color: 0x1000000 }, null] })).toThrow(/colour/)
      expect(() => assemble({ colors: [{ colorAlpha: 0.5 }, null] })).toThrow(/color/)
      expect(() => assemble({ colors: [3, null] })).toThrow(/colors/)
    })
  })

  // TODO/core-076: `group.assemble`'s sibling, which keeps a group's own parts.
  describe('group.merge — TODO/core-076', () => {
    const solid = (/** @type {number} */ x) => transforms.translate([x, 0, 0], primitives.cuboid({ size: [2, 2, 2] }))
    /** @param {string} label @param {Array<[string, number, boolean?]>} parts */
    const group = (label, parts) => {
      let value = createGroup(label)
      for (const [name, x, hidden] of parts) value = add(value, solid(x), name, hidden ? { hidden } : {})
      return value
    }
    /** @param {any[]} values */
    const raw = (values) => values.map((value) => ({ value }))
    /** @param {any[]} members @param {any[]} values */
    const merge = (members, values) => /** @type {any} */ (build('group.merge', { params: { members }, inputs: raw(values) }))

    it('is a whole-group native taking 2+ operands, and offers no Library row', () => {
      expect(registry['group.merge']).toMatchObject({ kind: 'native', operandCount: '2+', rawOperands: true })
      expect(registry['group.merge'].subPartOperands).toBeUndefined()
      expect(registry['group.merge'].ui).toBeUndefined()
      expect(acceptsOperandCount('group.merge', 1)).toBe(false)
      expect(acceptsOperandCount('group.merge', 2)).toBe(true)
    })

    it('flattens two groups, in input order, keeping hidden parts hidden', () => {
      const value = merge(
        [{}, { prefix: 'c-', hidden: true }],
        [group('a', [['PCB', 0], ['tap', 40, true]]), group('b', [['Screen', 10], ['Mic', 20]])]
      )
      expect(Object.keys(value.parts)).toEqual(['PCB', 'tap', 'c-Screen', 'c-Mic'])
      expect(value.names).toEqual(['PCB'])
    })

    it('a member with `name` is one part: a plain solid, or a group kept whole', () => {
      const value = merge(
        [{}, { name: 'Cube 1' }, { name: 'Whole', hidden: true, colors: { Whole: { color: 0xff0000 } } }],
        [group('a', [['PCB', 0]]), solid(10), group('b', [['x', 20], ['y', 30]])]
      )
      expect(value.names).toEqual(['PCB', 'Cube 1'])
      expect(Object.keys(value.parts)).toEqual(['PCB', 'Cube 1', 'Whole'])
      expect(value.colors.Whole).toEqual({ color: 0xff0000, alpha: 1 })
      expect(measurements.measureBoundingBox(value.parts.Whole)[1][0]).toBeCloseTo(31, 6)
    })

    it('every member a `name`: the same parts `group.assemble` makes', () => {
      const value = merge([{ name: 'A' }, { name: 'B' }], [solid(0), solid(10)])
      expect(value.names).toEqual(['A', 'B'])
    })

    it('refuses a wrong-length `members`, and names the operand count', () => {
      expect(() => merge([{}], [group('a', [['p', 0]]), group('b', [['q', 1]])])).toThrow(/group\.merge.*one member per operand \(2\)/)
      expect(() => build('group.merge', { params: {}, inputs: raw([solid(0), solid(1)]) })).toThrow(/one member per operand/)
    })

    it('refuses a plain solid with no `name`, naming the member', () => {
      expect(() => merge([{}, {}], [group('a', [['p', 0]]), solid(1)])).toThrow(/group\.merge: member 2.*plain solid.*name/)
    })

    it('refuses `prefix` beside `name`, since `name` is already the whole name', () => {
      expect(() => merge([{}, { name: 'x', prefix: 'y' }], [group('a', [['p', 0]]), solid(1)])).toThrow(/member 2.*prefix.*name/)
    })

    it('refuses a field it does not know, and a `hidden` that is not a boolean', () => {
      expect(() => merge([{}, { nmae: 'x' }], [group('a', [['p', 0]]), solid(1)])).toThrow(/member 2.*"nmae"/)
      expect(() => merge([{}, { name: 'x', hidden: 'yes' }], [group('a', [['p', 0]]), solid(1)])).toThrow(/member 2.*hidden/)
    })

    it('refuses a collision, a `name` member included, with the member in front', () => {
      expect(() => merge([{}, {}], [group('a', [['p', 0]]), group('b', [['p', 1]])])).toThrow(/group\.merge: member 2.*"p"/)
      expect(() => merge([{}, { name: 'p' }], [group('a', [['p', 0]]), solid(1)])).toThrow(/group\.merge: member 2.*"p"/)
    })

    it.each(['__proto__', 'constructor', 'prototype'])('refuses %s as a `name`', (name) => {
      expect(() => merge([{}, { name }], [group('a', [['p', 0]]), solid(1)])).toThrow(/cannot be a part name/)
    })

    it('refuses a result with nothing visible, which could be neither drawn nor combined', () => {
      expect(() => merge([{ name: 'A', hidden: true }, { name: 'B', hidden: true }], [solid(0), solid(1)])).toThrow(/group\.merge: .*visible/)
    })

    it('refuses a `pieces` address in the fold, instead of ignoring it', () => {
      const records = [
        { id: 'a', op: 'primitive.cuboid', params: { size: [1, 1, 1] } },
        { id: 'b', op: 'primitive.cuboid', params: { size: [1, 1, 1], center: [5, 0, 0] } },
        { id: 'c', op: 'primitive.cuboid', params: { size: [1, 1, 1], center: [9, 0, 0] } },
        { id: 'g', op: 'group.assemble', target: 'a', operands: ['b'], params: { names: ['A', 'B'] } },
        { id: 'm', op: 'group.merge', target: { id: 'g', pieces: 'A' }, operands: ['c'], params: { members: [{}, { name: 'c' }] } },
      ]
      expect(() => evaluate(records)).toThrow(/group\.merge.*names pieces/)
    })

    it('leaves group.assemble as it was: two groups fold to two opaque parts', () => {
      const records = [
        { id: 'a', op: 'primitive.cuboid', params: { size: [2, 2, 2] } },
        { id: 'b', op: 'primitive.cuboid', params: { size: [2, 2, 2], center: [5, 0, 0] } },
        { id: 'c', op: 'primitive.cuboid', params: { size: [2, 2, 2], center: [10, 0, 0] } },
        { id: 'd', op: 'primitive.cuboid', params: { size: [2, 2, 2], center: [15, 0, 0] } },
        { id: 'g1', op: 'group.assemble', target: 'a', operands: ['b'], params: { names: ['A', 'B'] } },
        { id: 'g2', op: 'group.assemble', target: 'c', operands: ['d'], params: { names: ['C', 'D'] } },
        { id: 'g3', op: 'group.assemble', target: 'g1', operands: ['g2'], params: { names: ['One', 'Two'] } },
      ]
      const value = /** @type {any} */ (evaluate(records).byId.get('g3'))
      expect(value.names).toEqual(['One', 'Two'])
      expect(measurements.measureBoundingBox(value.parts.One)[1][0]).toBeCloseTo(6, 6)
      expect(measurements.measureBoundingBox(value.parts.Two)[0][0]).toBeCloseTo(9, 6)
    })
  })

  // TODO/ui-015: unlike the booleans above, `group.assemble` keeps every operand's
  // own geometry intact — addressable by name — rather than collapsing them into one
  // combined solid. Its `combine()` still unions the same way `boolean.union` does,
  // which is the cross-check every test below leans on: grouping must not silently
  // lose or double geometry relative to the boolean it otherwise resembles.
  describe('group.assemble — TODO/ui-015', () => {
    it('is a 2-or-more operand op, like the booleans, and carries no ui metadata', () => {
      expect(registry['group.assemble']).toMatchObject({ kind: 'native', operandCount: '2+' })
      expect(acceptsOperandCount('group.assemble', 1)).toBe(false)
      expect(acceptsOperandCount('group.assemble', 2)).toBe(true)
      expect(acceptsOperandCount('group.assemble', 5)).toBe(true)
      // Same reasoning as boolean.intersect above: an operation must never leak
      // into the Library panel's creation rows.
      expect(registry['group.assemble'].ui).toBeUndefined()
    })

    it('builds a Group whose names/parts match the given names 1:1, one part per operand', () => {
      const a = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [-10, 0, 0] } })
      const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [10, 0, 0] } })
      const result = /** @type {any} */ (
        build('group.assemble', { params: { names: ['Cube 1', 'Cube 2'] }, inputs: [a, b] })
      )
      expect(isGroup(result)).toBe(true)
      expect(result.names).toEqual(['Cube 1', 'Cube 2'])
      expect(result.parts['Cube 1']).toBe(a)
      expect(result.parts['Cube 2']).toBe(b)
    })

    it('accepts 3 or more operands, one part per name, in order', () => {
      const a = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [-20, 0, 0] } })
      const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [0, 0, 0] } })
      const c = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [20, 0, 0] } })
      const result = /** @type {any} */ (
        build('group.assemble', { params: { names: ['A', 'B', 'C'] }, inputs: [a, b, c] })
      )
      expect(result.names).toEqual(['A', 'B', 'C'])
      expect(result.parts).toEqual({ A: a, B: b, C: c })
    })

    it("combine()'s output volume equals boolean.union's for the same inputs — grouping loses nothing", () => {
      // Overlapping, not just adjacent, so a naive implementation that dropped or
      // double-counted a part would show up as a volume mismatch rather than
      // being masked by the two solids not sharing any space at all.
      const a = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [-3, 0, 0] } })
      const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [3, 0, 0] } })
      const grouped = /** @type {any} */ (
        build('group.assemble', { params: { names: ['A', 'B'] }, inputs: [a, b] })
      )
      const groupVolume = measurements.measureVolume(combine(grouped))
      const unionVolume = measurements.measureVolume(
        /** @type {Geom3} */ (build('boolean.union', { inputs: [a, b] }))
      )
      expect(groupVolume).toBeCloseTo(unionVolume, 6)
    })

    it('throws when names has a different length than inputs', () => {
      const a = build('primitive.cuboid', { params: { size: [10, 10, 10] } })
      const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [20, 0, 0] } })
      expect(() =>
        build('group.assemble', { params: { names: ['only-one'] }, inputs: [a, b] })
      ).toThrow(/one name per operand/)
      expect(() => build('group.assemble', { params: {}, inputs: [a, b] })).toThrow(
        /one name per operand/
      )
      expect(() =>
        build('group.assemble', { params: { names: ['a', 'b', 'c'] }, inputs: [a, b] })
      ).toThrow(/one name per operand/)
    })

    it('throws on duplicate names rather than silently overwriting a part (group.js add() assigns by name)', () => {
      const a = build('primitive.cuboid', { params: { size: [10, 10, 10] } })
      const b = build('primitive.cuboid', { params: { size: [10, 10, 10], center: [20, 0, 0] } })
      expect(() =>
        build('group.assemble', { params: { names: ['Cube 1', 'Cube 1'] }, inputs: [a, b] })
      ).toThrow(/unique/)
    })
  })

  it('rejects degenerate primitive dimensions instead of emitting an empty solid', () => {
    expect(() => build('primitive.cylinder', { params: { diameter: 10, height: 0 } })).toThrow(
      /height/
    )
    expect(() => build('primitive.hexagon', { params: { diameter: 0, height: 5 } })).toThrow(
      /diameter/
    )
  })

  it('modify.filletRim rounds one face rim and defaults to the top', () => {
    const cube = build('primitive.cuboid', { params: { size: [20, 20, 20] } })
    const filleted = build('modify.filletRim', { params: { radius: 3, segments: 64 }, inputs: [cube] })
    expect(measurements.measureVolume(filleted)).toBeLessThan(measurements.measureVolume(cube))
    // Same bounding box: a rim op removes material, it does not resize the solid.
    expect(boundsOf(filleted)[1][2]).toBeCloseTo(10, 3)
    const bottom = build('modify.filletRim', {
      params: { radius: 3, segments: 64, orientation: 'z-' },
      inputs: [cube],
    })
    expect(measurements.measureVolume(bottom)).toBeCloseTo(measurements.measureVolume(filleted), 6)
  })

  it('modify.chamferRim bevels the same rim and takes more material than the fillet', () => {
    const cube = build('primitive.cuboid', { params: { size: [20, 20, 20] } })
    const chamfered = build('modify.chamferRim', { params: { radius: 3 }, inputs: [cube] })
    const filleted = build('modify.filletRim', { params: { radius: 3, segments: 64 }, inputs: [cube] })
    expect(measurements.measureVolume(chamfered)).toBeLessThan(measurements.measureVolume(filleted))
  })

  // TODO/core-019. These three are wiring over `group.js`'s ported arithmetic, which
  // `group.spec.js` already diffs against measured V1 output — so what is checked here
  // is the *dispatch*: that each entry reads the param names its doc comment promises
  // and hands them to the right function in the right order.
  it('modify.enlarge grows each axis by its own millimetre delta, holding the centroid', () => {
    const brick = build('primitive.cuboid', { params: { size: [10, 20, 30] } })
    const grown = build('modify.enlarge', { params: { deltaMm: [2, 0, -4] }, inputs: [brick] })
    const bounds = boundsOf(grown)
    expect(bounds[1][0] - bounds[0][0]).toBeCloseTo(12, 9)
    expect(bounds[1][1] - bounds[0][1]).toBeCloseTo(20, 9)
    expect(bounds[1][2] - bounds[0][2]).toBeCloseTo(26, 9)
    expect(bounds[0][0] + bounds[1][0]).toBeCloseTo(0, 9)
    // The param is a per-axis vector, so a missing one must fail loudly rather than
    // be read as a scalar the way `group.snap`'s same-named `deltaMm` is.
    expect(() => build('modify.enlarge', { params: {}, inputs: [brick] })).toThrow(/three finite/)
  })

  // TODO/ai-049. The arithmetic is `offset.js`'s and `offset.spec.js` measures it; this
  // checks the dispatch: one scalar `distanceMm`, every face moved by it.
  it('modify.offset moves every face by one scalar distance, refusing a vector', () => {
    const brick = build('primitive.cuboid', { params: { size: [10, 20, 30] } })
    const grown = build('modify.offset', { params: { distanceMm: 0.5 }, inputs: [brick] })
    const bounds = boundsOf(grown)
    expect(bounds[1][0] - bounds[0][0]).toBeCloseTo(11, 9)
    expect(bounds[1][1] - bounds[0][1]).toBeCloseTo(21, 9)
    expect(bounds[1][2] - bounds[0][2]).toBeCloseTo(31, 9)
    expect(bounds[0][0] + bounds[1][0]).toBeCloseTo(0, 9)
    expect(() => build('modify.offset', { params: { distanceMm: [1, 1, 1] }, inputs: [brick] })).toThrow(/finite/)
    expect(registry['modify.offset']).toMatchObject({ kind: 'native', operandCount: 1 })
    expect(registry['modify.offset'].ui).toBeUndefined()
  })

  it('modify.fit scales to absolute target sizes and honours keepAspectRatio', () => {
    const brick = build('primitive.cuboid', { params: { size: [10, 20, 30] } })
    const independent = boundsOf(
      build('modify.fit', { params: { sizeMm: [5, 5, 5] }, inputs: [brick] })
    )
    expect(independent[1][0] - independent[0][0]).toBeCloseTo(5, 9)
    expect(independent[1][2] - independent[0][2]).toBeCloseTo(5, 9)

    const uniform = boundsOf(
      build('modify.fit', {
        params: { sizeMm: [5, 5, 5], keepAspectRatio: true },
        inputs: [brick],
      })
    )
    // One factor (1/6) across all three axes, not three independent ones.
    expect(uniform[1][0] - uniform[0][0]).toBeCloseTo(10 / 6, 9)
    expect(uniform[1][2] - uniform[0][2]).toBeCloseTo(5, 9)
  })

  it('modify.bisect cuts one solid into a two-part negative/positive group', () => {
    const cube = build('primitive.cuboid', { params: { size: [10, 10, 10] } })
    const entry = getEntry('modify.bisect')
    if (!entry.build) throw new Error('modify.bisect must be a native op')
    const halves = /** @type {any} */ (
      entry.build({ params: { axis: 'z', offsetMm: 2 }, inputs: [/** @type {Geom3} */ (cube)] })
    )
    expect(isGroup(halves)).toBe(true)
    // V1's order and V1's names, verbatim — see group.js's bisect doc comment.
    expect(halves.names).toEqual(['negative', 'positive'])
    const negative = boundsOf(halves.parts.negative)
    const positive = boundsOf(halves.parts.positive)
    expect(negative[1][2] - negative[0][2]).toBeCloseTo(2, 6)
    expect(positive[1][2] - positive[0][2]).toBeCloseTo(8, 6)
    expect(() =>
      /** @type {NonNullable<typeof entry.build>} */ (entry.build)({
        params: {},
        inputs: [/** @type {Geom3} */ (cube)],
      })
    ).toThrow(/bisect: unknown axis/)
  })

  it('modify.bisect forwards the angled params by name, and works without them', () => {
    // TODO/core-021. The registry's job here is threading three optional params
    // through under the right names — a silent typo would land as `undefined` and
    // degrade to a straight cut with no error anywhere, which is exactly the failure
    // a registry-level test exists to catch.
    const brick = build('primitive.cuboid', { params: { size: [10, 20, 30] } })
    const entry = getEntry('modify.bisect')
    if (!entry.build) throw new Error('modify.bisect must be a native op')
    /** @param {Record<string, unknown>} params */
    const cut = (params) =>
      /** @type {any} */ (entry.build?.({ params, inputs: [/** @type {Geom3} */ (brick)] }))

    const straight = cut({ axis: 'z', offsetMm: 8 })
    const tilted = cut({ axis: 'z', offsetMm: 8, angleDeg: 25, rotateAxis: 'x', rotateOffsetMm: 0 })
    expect(tilted.names).toEqual(['negative', 'positive'])
    // `angleDeg` reached the kernel: a 25° tilt hinged off the y min face lifts the
    // negative half's top well above the straight cut's flat one.
    expect(boundsOf(tilted.parts.negative)[1][2]).toBeGreaterThan(
      boundsOf(straight.parts.negative)[1][2] + 1
    )
    // `rotateAxis` reached it too: tilting about y instead of x is a different cut.
    const aboutY = cut({ axis: 'z', offsetMm: 8, angleDeg: 25, rotateAxis: 'y', rotateOffsetMm: 0 })
    expect(boundsOf(aboutY.parts.negative)[1][2]).not.toBeCloseTo(
      boundsOf(tilted.parts.negative)[1][2],
      3
    )
    // And `rotateOffsetMm`: hinging on the third axis's centre instead of its min
    // face leaves the cut balanced, so the negative half's top drops back down.
    const centred = cut({ axis: 'z', offsetMm: 8, angleDeg: 25, rotateAxis: 'x' })
    expect(boundsOf(centred.parts.negative)[1][2]).toBeLessThan(
      boundsOf(tilted.parts.negative)[1][2]
    )
    // Omitting all three still dispatches, unchanged from before this task.
    expect(boundsOf(straight.parts.negative)[1][2]).toBeCloseTo(-7, 6)
  })

  it('gates all five modify ops on a single selected object', () => {
    for (const op of ['modify.enlarge', 'modify.fit', 'modify.bisect']) {
      expect(registry[op]).toMatchObject({ kind: 'native', operandCount: 1 })
      expect(acceptsOperandCount(op, 1)).toBe(true)
      expect(acceptsOperandCount(op, 0)).toBe(false)
      expect(acceptsOperandCount(op, 2)).toBe(false)
      // An operation is never a creation row: `src/core/library.js` builds the
      // Library panel from `primitive.*` alone, and these must not leak into it.
      expect(op.startsWith('primitive.')).toBe(false)
      expect(registry[op].ui).toBeUndefined()
    }
  })

  it('gates both rim ops on a single selected object', () => {
    for (const op of ['modify.filletRim', 'modify.chamferRim']) {
      expect(registry[op]).toMatchObject({ kind: 'native', operandCount: 1 })
      expect(acceptsOperandCount(op, 1)).toBe(true)
      expect(acceptsOperandCount(op, 0)).toBe(false)
      expect(acceptsOperandCount(op, 2)).toBe(false)
    }
  })

  it('primitive.sphere takes a diameter and centres on the origin', () => {
    const bounds = boundsOf(build('primitive.sphere', { params: { diameter: 24 } }))
    expect(bounds[0][0]).toBeCloseTo(-12, 9)
    expect(bounds[1][0]).toBeCloseTo(12, 9)
    expect(bounds[1][2]).toBeCloseTo(12, 9)
    const moved = boundsOf(build('primitive.sphere', { params: { diameter: 10, center: [0, 0, 5] } }))
    expect(moved[0][2]).toBeCloseTo(0, 9)
    expect(moved[1][2]).toBeCloseTo(10, 9)
  })

  it('primitive.cone tapers from a full base diameter to a point', () => {
    const cone = build('primitive.cone', { params: { diameter: 20, height: 30 } })
    const bounds = boundsOf(cone)
    expect(bounds[0][0]).toBeCloseTo(-10, 6)
    expect(bounds[1][0]).toBeCloseTo(10, 6)
    expect(bounds[0][2]).toBeCloseTo(-15, 9)
    expect(bounds[1][2]).toBeCloseTo(15, 9)
    // A cone is a third of the cylinder that encloses it — the tolerance is the
    // 32-segment polygonal approximation of both, not the arithmetic.
    const cylinder = build('primitive.cylinder', { params: { diameter: 20, height: 30 } })
    expect(measurements.measureVolume(cone)).toBeCloseTo(
      measurements.measureVolume(cylinder) / 3,
      3
    )
  })

  it('primitive.cone accepts a truncated top (a frustum) via topDiameter', () => {
    const frustum = build('primitive.cone', {
      params: { diameter: 20, topDiameter: 10, height: 10 },
    })
    const bounds = boundsOf(frustum)
    expect(bounds[1][0]).toBeCloseTo(10, 6)
    // Cross-section at the top is half the base, so the frustum holds more than a
    // full cone and less than a cylinder of the same base.
    const cone = build('primitive.cone', { params: { diameter: 20, height: 10 } })
    const cylinder = build('primitive.cylinder', { params: { diameter: 20, height: 10 } })
    const volume = measurements.measureVolume(frustum)
    expect(volume).toBeGreaterThan(measurements.measureVolume(cone))
    expect(volume).toBeLessThan(measurements.measureVolume(cylinder))
  })

  it('primitive.tube is hollow: same envelope as its cylinder, less material', () => {
    const tube = build('primitive.tube', {
      params: { diameter: 20, innerDiameter: 12, height: 20 },
    })
    const bounds = boundsOf(tube)
    expect(bounds[0][0]).toBeCloseTo(-10, 6)
    expect(bounds[1][2]).toBeCloseTo(10, 9)
    const solid = build('primitive.cylinder', { params: { diameter: 20, height: 20 } })
    const bore = build('primitive.cylinder', { params: { diameter: 12, height: 20 } })
    expect(measurements.measureVolume(tube)).toBeCloseTo(
      measurements.measureVolume(solid) - measurements.measureVolume(bore),
      6
    )
  })

  it('primitive.tube rejects a bore that is not strictly inside the outer wall', () => {
    const params = { diameter: 20, height: 10 }
    expect(() => build('primitive.tube', { params: { ...params, innerDiameter: 20 } })).toThrow(
      /innerDiameter/
    )
    expect(() => build('primitive.tube', { params: { ...params, innerDiameter: 25 } })).toThrow(
      /innerDiameter/
    )
    expect(() => build('primitive.tube', { params: { ...params, innerDiameter: 0 } })).toThrow(
      /innerDiameter/
    )
  })

  it('primitive.triangle is a prism, centred like every other primitive', () => {
    const prism = build('primitive.triangle', { params: { sides: [30, 30, 30], height: 10 } })
    const bounds = boundsOf(prism)
    expect(bounds[1][2] - bounds[0][2]).toBeCloseTo(10, 9)
    // Equilateral, side 30: width 30, altitude 30*sqrt(3)/2.
    expect(bounds[1][0] - bounds[0][0]).toBeCloseTo(30, 6)
    expect(bounds[1][1] - bounds[0][1]).toBeCloseTo((30 * Math.sqrt(3)) / 2, 6)
    // Centred on the origin, not sitting in the +X/+Y quadrant the way
    // @jscad/modeling's own 2D triangle is.
    expect((bounds[0][0] + bounds[1][0]) / 2).toBeCloseTo(0, 6)
    expect((bounds[0][1] + bounds[1][1]) / 2).toBeCloseTo(0, 6)
    expect((bounds[0][2] + bounds[1][2]) / 2).toBeCloseTo(0, 9)
    // Area * height, within the exact arithmetic — a prism has no curved surface
    // to approximate, so this one is not a tolerance-of-segments case.
    const area = ((30 * Math.sqrt(3)) / 2 / 2) * 30
    expect(measurements.measureVolume(prism)).toBeCloseTo(area * 10, 6)
  })

  it('primitive.triangle rejects degenerate side lengths', () => {
    expect(() => build('primitive.triangle', { params: { sides: [1, 1, 5], height: 5 } })).toThrow()
    expect(() => build('primitive.triangle', { params: { sides: [10, 10, 0], height: 5 } })).toThrow(
      /sides\[2\]/
    )
    expect(() =>
      build('primitive.triangle', { params: { sides: [10, 10, 10], height: 0 } })
    ).toThrow(/height/)
  })

  it('rejects degenerate dimensions on every one of the seven base primitives', () => {
    /** @type {[string, Record<string, any>, RegExp][]} */
    const cases = [
      ['primitive.cuboid', { size: [0, 10, 10] }, /size\[0\]/],
      ['primitive.cylinder', { diameter: 10, height: -1 }, /height/],
      ['primitive.hexagon', { diameter: Number.NaN, height: 5 }, /diameter/],
      ['primitive.sphere', { diameter: 0 }, /diameter/],
      ['primitive.cone', { diameter: 0, height: 5 }, /diameter/],
      ['primitive.tube', { diameter: Number.POSITIVE_INFINITY, innerDiameter: 4, height: 5 }, /diameter/],
      ['primitive.triangle', { sides: [10, 10, 10], height: Number.NaN }, /height/],
    ]
    for (const [op, params, message] of cases) {
      expect(() => build(op, { params }), `${op} accepted ${JSON.stringify(params)}`).toThrow(message)
    }
  })

  it('registers no general edge fillet or chamfer — TODO/core-003 found none is possible', () => {
    // Guards the naming decision, not just the absence: if a later task adds an edge
    // fillet it has to come with its own evidence, and it must not be these rim ops
    // renamed, because the UI gates tools on what an op claims to accept.
    expect(registry['modify.fillet']).toBeUndefined()
    expect(registry['modify.chamfer']).toBeUndefined()
  })
})

describe('hardware.bearing (TODO/core-023) — composite, registered once a spec table existed', () => {
  it('is registered as a composite op that creates geometry from nothing', () => {
    expect(registry['hardware.bearing']).toMatchObject({ kind: 'composite', operandCount: 0 })
  })

  it('dispatches through the registry the same as hardware.bolt/nut/washer', () => {
    const records = expand('hardware.bearing', { spec: '608' })
    expect(records).toEqual([
      {
        id: 'bearing',
        op: 'primitive.tube',
        params: { diameter: 22, innerDiameter: 8, height: 7 },
        name: 'bearing',
      },
    ])
    const group = evaluateOp('hardware.bearing', { spec: '608' })
    expect(isGroup(group) && group.names).toEqual(['bearing'])
  })

  it('is a Hardware row, never a Primitives one (TODO/ui-030 replaced core-023\'s "invisible to the panel")', () => {
    // Until `ui-030` this read "is not visible to buildRows at all" — true then,
    // and the gap every one of core-010/011/023's retirement notes flagged. The
    // claim that matters now is the *section*: creation rows are grouped by what
    // they are, and a composite recipe must not leak into the primitives list.
    expect(PRIMITIVE_LIBRARY.map((row) => row.op)).not.toContain('hardware.bearing')
    expect(PRIMITIVE_LIBRARY).toHaveLength(8)
    expect(HARDWARE_LIBRARY.map((row) => row.op)).toContain('hardware.bearing')
  })
})

// ---------------------------------------------------------------------------
// TODO/ui-030 — `composite()`'s catalogue metadata
// ---------------------------------------------------------------------------

describe('composite() ui metadata — what earns a recipe a Library row', () => {
  it('threads and freezes a `ui` argument, exactly as native() already does', () => {
    const entry = registry['hardware.bolt']
    expect(entry.kind).toBe('composite')
    // TODO/core-060: one fastener row; defaults stay today's bolt exactly (hex, m10, 20, loose).
    expect(entry.ui).toMatchObject({ label: 'Bolt / screw', defaults: { type: 'hex', spec: 'm10', length: 20, fit: 'loose' } })
    expect(Object.isFrozen(entry.ui)).toBe(true)
  })

  it('gives all four hardware recipes a label and defaults that really build', () => {
    for (const op of ['hardware.bolt', 'hardware.nut', 'hardware.washer', 'hardware.bearing']) {
      const { ui } = registry[op]
      expect(ui?.label, op).toMatch(/\S/)
      expect(() => evaluateOp(op, /** @type {any} */ (ui).defaults), op).not.toThrow()
    }
  })

  it('gives the kit.* and raspberrypi.* families one too, and they really build (TODO/ui-031)', () => {
    // This test asserted the *opposite* until `ui-031` — `ui-030` scoped those two
    // families out, and the claim it was pinning was that nothing hardcodes a
    // list, so a family joins the panel the moment its entries gain `ui`
    // metadata. That is precisely what happened: fifteen entries gained metadata
    // here and neither `library.js` nor `LibraryPanel.vue` learned a recipe name.
    //
    // TODO/core-058 then took six of them back out: the six screens became one
    // `raspberrypi.screen` row with a Screen model choice, and their own entries stay
    // registered with no `ui` so a project saved before the collapse still replays.
    const replayOnly = [
      'raspberrypi.touchDisplay7inch',
      'raspberrypi.touchScreen2',
      'raspberrypi.hyperPixel4Rectangular',
      'raspberrypi.miniPiTFT',
      'raspberrypi.piTFT22',
      'raspberrypi.piTFT24',
    ]
    for (const op of replayOnly) {
      expect(registry[op], op).toMatchObject({ kind: 'composite', operandCount: 0 })
      expect(registry[op].ui, op).toBeUndefined()
    }
    const ops = Object.keys(registry).filter(
      (op) => (op.startsWith('kit.') || op.startsWith('raspberrypi.')) && !replayOnly.includes(op)
    )
    expect(ops).toHaveLength(11)
    for (const op of ops) {
      const { ui } = registry[op]
      expect(ui?.label, op).toMatch(/\S/)
      expect(Object.isFrozen(ui), op).toBe(true)
      expect(() => evaluateOp(op, /** @type {any} */ (ui).defaults), op).not.toThrow()
    }
  })

  it('offers a variant choice on the model-parameterised recipes (three Pi rows, the phone) the fastener\'s Type and the gear\'s tooth style, and no others', () => {
    // `core-014a`'s "one factory, not one draggable per revision", as a registry
    // contract rather than a comment: an op is a row, and a revision is a value.
    // TODO/core-060 adds the one fastener row, whose variant is its Type.
    const withChoice = Object.keys(registry).filter((op) => registry[op].ui?.choice)
    expect(withChoice).toEqual([
      'hardware.bolt',
      'kit.phone',
      'raspberrypi.bplus',
      'raspberrypi.cameraModule',
      'raspberrypi.screen',
      'gear.spur',
      // TODO/ui-165: a hinge's Pin, picked before the drag.
      'hinge.butt',
      'hinge.clevis',
    ])

    for (const op of withChoice) {
      const choice = /** @type {any} */ (registry[op].ui).choice
      // TODO/ui-057: the spur gear's tooth style presets its helix angle.
      const param = { 'hardware.bolt': 'type', 'gear.spur': 'helixAngleDeg', 'hinge.butt': 'pin', 'hinge.clevis': 'pin' }[op] ?? 'model'
      expect(choice.param, op).toBe(param)
      expect(Object.isFrozen(choice.options), op).toBe(true)
      // The row's own default has to be one of the values it offers, or the panel
      // opens showing a selection the control cannot represent.
      expect(
        choice.options.map((/** @type {any} */ option) => option.value),
        op
      ).toContain(/** @type {any} */ (registry[op].ui).defaults[choice.param])
    }
  })
})

// ---------------------------------------------------------------------------
// TODO/core-013 — group.snap / group.align
//
// Every case below reproduces a **real** call from the user's own `.jscad`
// projects, cited by file:line, rather than an invented arrangement of boxes;
// `recipes/__fixtures__/group-snap-align.real-usage.md` is the table those
// citations come from. The arithmetic itself is `core-001`'s, already covered by
// `group.spec.js` — what these tests are for is the *wiring*: that a document
// record can reach it, and that a sub-part address survives the fold.
// ---------------------------------------------------------------------------

/** Params every bolt in these tests is built from — the shape `index.spec.js` uses. */
const BOLT = { spec: 'm10 hex', length: 20, fit: 'loose' }

/**
 * Evaluate records and hand back the value bound to `id`.
 *
 * @param {any[]} records
 * @param {string} id
 * @returns {any}
 */
function valueOf(records, id) {
  return got(evaluate(records).byId, id)
}

/**
 * The value bound to `id`, failing the test rather than handing back `undefined` —
 * every id these tests ask for is one they just evaluated.
 *
 * @param {Map<string, any>} byId
 * @param {string} id
 * @returns {any}
 */
function got(byId, id) {
  const value = byId.get(id)
  if (value === undefined) throw new Error(`nothing bound to id "${id}"`)
  return value
}

describe('group.snap — TODO/core-013', () => {
  it('registers as a two-operand operation, not a creation row', () => {
    // CLAUDE.md's creation-vs-operation rule: snapping needs a thing to move *and*
    // a thing to move against, so it must never be offered at zero or one selected.
    expect(registry['group.snap']).toMatchObject({ kind: 'native' })
    expect(acceptsOperandCount('group.snap', 0)).toBe(false)
    expect(acceptsOperandCount('group.snap', 1)).toBe(false)
    expect(acceptsOperandCount('group.snap', 2)).toBe(true)
    expect(registry['group.snap']?.ui).toBeUndefined()
  })

  it('snaps a whole solid against another, both delta signs (laptop-stand.jscad:52-53)', () => {
    // `.snap(body, "x", "inside-", 2.5)` / `.snap(body, "y", "inside+", -2.5)` —
    // survey pattern 1: `this` is a bare solid, so no piece names anywhere.
    const base = [
      { id: 'body', op: 'primitive.cuboid', params: { size: [100, 60, 20] } },
      { id: 'foot', op: 'primitive.cuboid', params: { size: [10, 10, 5] } },
    ]
    const inside = valueOf(
      [
        ...base,
        {
          id: 'placed',
          op: 'group.snap',
          target: 'foot',
          operands: ['body'],
          params: { axes: 'x', orientation: 'inside-', deltaMm: 2.5 },
        },
      ],
      'placed'
    )
    // `inside-` flushes the moving min to the reference min; +2.5 holds it proud of it.
    expect(boundsOf(inside)[0][0]).toBeCloseTo(-50 + 2.5, 9)

    const outside = valueOf(
      [
        ...base,
        {
          id: 'placed',
          op: 'group.snap',
          target: 'foot',
          operands: ['body'],
          params: { axes: 'y', orientation: 'inside+', deltaMm: -2.5 },
        },
      ],
      'placed'
    )
    expect(boundsOf(outside)[1][1]).toBeCloseTo(30 - 2.5, 9)

    // A bare solid in is a bare solid out — nothing is wrapped in a group on the way.
    expect(isGroup(inside)).toBe(false)
  })

  it('drives the offset from a named moving piece and moves the whole group (PiPiece.jscad:263)', () => {
    // `.snap('head', picase, 'z', 'outside+')` — survey pattern 2. The offset comes
    // from the bolt's *head* alone; the thread and tap travel with it.
    const records = [
      { id: 'picase', op: 'primitive.cuboid', params: { size: [80, 50, 30] } },
      { id: 'bolt1', op: 'hardware.bolt', params: BOLT },
      {
        id: 'placed',
        op: 'group.snap',
        target: { id: 'bolt1', pieces: 'head' },
        operands: ['picase'],
        params: { axes: 'z', orientation: 'outside+' },
      },
    ]
    const placed = valueOf(records, 'placed')

    // The group survives the op — this is what lets V1's `.snap(...).snap(...)` chain
    // work at all, and what keeps the hidden `tap` reachable for a later subtract.
    expect(isGroup(placed)).toBe(true)
    // `tap` is hidden by default as of TODO/render-004 (2026-09-26).
    expect(placed.names).toEqual(['head', 'thread'])

    // head 0..6.5 → its max lands on the case's min (-15), so the offset is -21.5.
    expect(boundsOf(placed.parts.head)[1][2]).toBeCloseTo(-15, 9)
    // and every other part moved by that same -21.5, not by its own offset.
    expect(boundsOf(placed.parts.thread)[0][2]).toBeCloseTo(6.5 - 21.5, 9)
    expect(boundsOf(placed.parts.tap)[1][2]).toBeCloseTo(27.5 - 21.5, 9)

    // Naming no piece measures the whole bolt via its default combine() — head+
    // thread only now that `tap` is hidden by default (TODO/render-004, max z
    // 26.5, not the old tap-inclusive 27.5) — and lands somewhere else entirely,
    // which is what makes the assertion above about `pieces`, not luck. The
    // resulting offset (41.5, not the old 42.5) is exactly 1 mm less, the 'loose'
    // fit's clearance that used to widen the default envelope via `tap`.
    const whole = valueOf(
      [...records.slice(0, 2), { ...records[2], target: 'bolt1' }],
      'placed'
    )
    expect(boundsOf(whole.parts.head)[1][2]).toBeCloseTo(6.5 - 41.5, 9)
  })

  it('reaches a named piece of a *different* placed item as the reference (pvc-joints2.jscad:302-303)', () => {
    // `.snap('head', hinge.parts.body, 'x', 'outside-')` — survey pattern 3, the one
    // shape nothing in this project could express before this task: a sub-part on
    // the moving side *and* a sub-part of another document item on the reference side.
    const records = [
      { id: 'hinge', op: 'hardware.bolt', params: BOLT },
      { id: 'anchor1', op: 'kit.anchor', params: {} },
      {
        id: 'placed',
        op: 'group.snap',
        target: { id: 'anchor1', pieces: 'post' },
        operands: [{ id: 'hinge', pieces: 'thread' }],
        params: { axes: 'x', orientation: 'outside-' },
      },
    ]
    const placed = valueOf(records, 'placed')

    // post min x −2.5 flushed to thread max x +5 ⇒ offset 7.5. Each of the three
    // less-specific addressings gives a different number (12, 10, 14.5), so this
    // asserts both piece names were honoured, not just one of them.
    expect(boundsOf(placed.parts.post)[0][0]).toBeCloseTo(5, 9)
    expect(boundsOf(placed.parts.hole)[0][0]).toBeCloseTo(-5 + 7.5, 9)
    expect(placed.names).toEqual(['hole', 'post'])

    /** @param {any} target @param {any} operand */
    const offsetFor = (target, operand) =>
      boundsOf(
        valueOf([...records.slice(0, 2), { ...records[2], target, operands: [operand] }], 'placed')
          .parts.post
      )[0][0] + 2.5
    // A bare 'hinge' operand resolves through the group's default combine(), which
    // is head+thread only now that `tap` is hidden by default (TODO/render-004,
    // 2026-09-26) — 0.5 mm less reach on this axis than the old tap-inclusive
    // envelope (half the 'loose' fit's 1 mm diameter clearance growth), so both
    // bare-'hinge' numbers below shift by exactly that amount from their old
    // 12 / 14.5. The explicit `{ pieces: 'thread' }` case is unaffected.
    expect(offsetFor({ id: 'anchor1', pieces: 'post' }, 'hinge')).toBeCloseTo(11.5, 9)
    expect(offsetFor('anchor1', { id: 'hinge', pieces: 'thread' })).toBeCloseTo(10, 9)
    expect(offsetFor('anchor1', 'hinge')).toBeCloseTo(14, 9)
  })

  it('keeps a negative delta negative (solar-panel-bracket.jscad:110,113)', () => {
    // `.snap(mount.parts.negative, 'y', 'outside+', 5)` against
    // `.snap(mount.parts.negative, 'x', 'inside+', -2)` — the same call shape with the
    // delta pointing both ways. A sign silently flipped or clamped to zero here would
    // turn a deliberate clearance into an interference, and both still evaluate.
    const base = [
      { id: 'panel', op: 'primitive.cuboid', params: { size: [100, 60, 10] } },
      { id: 'mount', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
    ]
    /** @param {number} deltaMm */
    const snapWith = (deltaMm) =>
      boundsOf(
        valueOf(
          [
            ...base,
            {
              id: 'placed',
              op: 'group.snap',
              target: 'mount',
              operands: ['panel'],
              params: { axes: 'y', orientation: 'outside+', deltaMm },
            },
          ],
          'placed'
        )
      )[1][1]

    expect(snapWith(5)).toBeCloseTo(-30 + 5, 9)
    expect(snapWith(-2)).toBeCloseTo(-30 - 2, 9)
    expect(snapWith(5) - snapWith(-2)).toBeCloseTo(7, 9)
    // and no delta at all is flush, not silently offset by something
    expect(snapWith(0)).toBeCloseTo(-30, 9)
  })

  it('chains, the way every real V1 call site does', () => {
    // `.snap(...).snap(...)` is the dominant idiom in the survey. It only works if
    // the first op's result is still a group whose pieces the second can name.
    const placed = valueOf(
      [
        { id: 'picase', op: 'primitive.cuboid', params: { size: [80, 50, 30] } },
        { id: 'rail', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [40, 0, 0] } },
        { id: 'bolt1', op: 'hardware.bolt', params: BOLT },
        {
          id: 'first',
          op: 'group.snap',
          target: { id: 'bolt1', pieces: 'head' },
          operands: ['picase'],
          params: { axes: 'z', orientation: 'outside+' },
        },
        {
          id: 'second',
          op: 'group.snap',
          target: { id: 'first', pieces: 'head' },
          operands: ['rail'],
          params: { axes: 'x', orientation: 'outside+' },
        },
      ],
      'second'
    )
    // `tap` is hidden by default as of TODO/render-004 (2026-09-26).
    expect(placed.names).toEqual(['head', 'thread'])
    // the second snap moved x only; the first snap's z result is still standing
    expect(boundsOf(placed.parts.head)[1][2]).toBeCloseTo(-15, 9)
    expect(boundsOf(placed.parts.head)[1][0]).toBeCloseTo(35, 9)
  })

  it('agrees with calcSnap called directly on the same two solids', () => {
    // The op is wiring, not arithmetic — so it must produce exactly what the ported
    // function produces, with no re-derivation of its own.
    const { byId } = evaluate([
      { id: 'body', op: 'primitive.cuboid', params: { size: [100, 60, 20] } },
      { id: 'foot', op: 'primitive.cuboid', params: { size: [10, 10, 5] } },
      {
        id: 'placed',
        op: 'group.snap',
        target: 'foot',
        operands: ['body'],
        params: { axes: 'xy', orientation: 'center+', deltaMm: 1.25 },
      },
    ])
    const expected = calcSnap(got(byId, 'foot'), got(byId, 'body'), 'xy', 'center+', 1.25)
    const before = boundsOf(got(byId, 'foot'))[0]
    const after = boundsOf(got(byId, 'placed'))[0]
    for (const axis of [0, 1, 2]) {
      expect(after[axis] - before[axis]).toBeCloseTo(expected[axis], 9)
    }
  })

  it('rejects the degenerate cases by their existing names, not new messages', () => {
    const base = [
      { id: 'picase', op: 'primitive.cuboid', params: { size: [80, 50, 30] } },
      { id: 'bolt1', op: 'hardware.bolt', params: BOLT },
    ]
    /** @param {any} record */
    const run = (record) => () => evaluate([...base, { id: 'placed', ...record }])
    const ok = { axes: 'z', orientation: 'outside+' }

    // a moving piece that isn't in the group — group.js's own resolvePieces message
    expect(
      run({
        op: 'group.snap',
        target: { id: 'bolt1', pieces: 'nosuchpart' },
        operands: ['picase'],
        params: ok,
      })
    ).toThrow(/no part named "nosuchpart"/)

    // the same on the reference side
    expect(
      run({
        op: 'group.snap',
        target: 'picase',
        operands: [{ id: 'bolt1', pieces: 'nosuchpart' }],
        params: ok,
      })
    ).toThrow(/no part named "nosuchpart"/)

    // an unknown orientation — calcSnap's existing check
    expect(
      run({
        op: 'group.snap',
        target: 'bolt1',
        operands: ['picase'],
        params: { axes: 'z', orientation: 'sideways' },
      })
    ).toThrow(/unknown orientation "sideways"/)

    // pieces named against a bare solid, which has no parts to name
    expect(
      run({
        op: 'group.snap',
        target: { id: 'picase', pieces: 'head' },
        operands: ['bolt1'],
        params: ok,
      })
    ).toThrow(/picase/)
    expect(
      run({
        op: 'group.snap',
        target: 'bolt1',
        operands: [{ id: 'picase', pieces: 'head' }],
        params: ok,
      })
    ).toThrow(/picase/)

    // an unknown axis — axisApply's existing check
    expect(
      run({ op: 'group.snap', target: 'bolt1', operands: ['picase'], params: { axes: 'w', orientation: 'outside+' } })
    ).toThrow(/unknown axis w/)

    // more operands than it can use, rather than silently ignoring the extras
    expect(
      run({ op: 'group.snap', target: 'bolt1', operands: ['picase', 'picase'], params: ok })
    ).toThrow(/group\.snap/)
  })
})

describe('group.align — TODO/core-013', () => {
  it('registers as a two-operand operation with no orientation of its own', () => {
    expect(registry['group.align']).toMatchObject({ kind: 'native' })
    expect(acceptsOperandCount('group.align', 1)).toBe(false)
    expect(acceptsOperandCount('group.align', 2)).toBe(true)
  })

  it('centres a solid on a named piece of a placed group, on all three axes (leafblower.jscad:114)', () => {
    // `.align(part.parts.collar, 'xyz')` — a bare solid centred on another item's
    // sub-part, the reference-side half of survey pattern 3.
    const records = [
      { id: 'part', op: 'hardware.bolt', params: BOLT },
      {
        id: 'drain',
        op: 'primitive.cylinder',
        params: { diameter: 4, height: 20, center: [20, 10, 40] },
      },
      {
        id: 'holes',
        op: 'group.align',
        target: 'drain',
        operands: [{ id: 'part', pieces: 'head' }],
        params: { axes: 'xyz' },
      },
    ]
    const { byId } = evaluate(records)
    const head = pick(got(byId, 'part'), 'head')
    const centred = centroidOf(got(byId, 'holes'))
    const target = centroidOf(head)
    for (const axis of [0, 1, 2]) expect(centred[axis]).toBeCloseTo(target[axis], 9)

    // head's centre is z 3.25; the whole bolt's is 13.75 — so naming the piece is
    // what puts it there, and the test would still pass on the wrong one otherwise.
    expect(centred[2]).toBeCloseTo(3.25, 9)
  })

  it('moves the whole group when a moving piece is named (pvc-joints2.jscad:302)', () => {
    // `.align('head', hinge.parts.pipe, 'xz')` — both sides named, align flavour.
    const { byId } = evaluate([
      { id: 'hinge', op: 'hardware.bolt', params: BOLT },
      { id: 'anchor1', op: 'kit.anchor', params: {} },
      {
        id: 'placed',
        op: 'group.align',
        target: { id: 'anchor1', pieces: 'post' },
        operands: [{ id: 'hinge', pieces: 'thread' }],
        params: { axes: 'xz' },
      },
    ])
    const placed = got(byId, 'placed')
    expect(placed.names).toEqual(['hole', 'post'])

    const expected = calcCenterWith(
      pick(got(byId, 'anchor1'), 'post'),
      'xz',
      pick(got(byId, 'hinge'), 'thread')
    )
    const before = centroidOf(got(byId, 'anchor1').parts.hole)
    const after = centroidOf(placed.parts.hole)
    for (const axis of [0, 1, 2]) {
      expect(after[axis] - before[axis]).toBeCloseTo(expected[axis], 9)
    }
    // y was not named, so nothing moved on it
    expect(after[1]).toBeCloseTo(before[1], 9)
  })

  it('takes a delta, scalar or per-axis, the way calcCenterWith does', () => {
    const base = [
      { id: 'panel', op: 'primitive.cuboid', params: { size: [100, 60, 10] } },
      { id: 'mount', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [30, 20, 10] } },
    ]
    /** @param {any} deltaMm */
    const alignWith = (deltaMm) =>
      centroidOf(
        valueOf(
          [
            ...base,
            {
              id: 'placed',
              op: 'group.align',
              target: 'mount',
              operands: ['panel'],
              params: { axes: 'xy', ...(deltaMm === undefined ? {} : { deltaMm }) },
            },
          ],
          'placed'
        )
      )
    expect(alignWith(undefined)[0]).toBeCloseTo(0, 9)
    expect(alignWith(4)[0]).toBeCloseTo(4, 9)
    expect(alignWith(-3)[1]).toBeCloseTo(-3, 9)
    expect(alignWith([1, 2, 0])[0]).toBeCloseTo(1, 9)
    expect(alignWith([1, 2, 0])[1]).toBeCloseTo(2, 9)
  })

  it('a scalar delta lands on the named axes only (TODO/core-117)', () => {
    const base = [
      { id: 'panel', op: 'primitive.cuboid', params: { size: [100, 60, 10] } },
      { id: 'mount', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [30, 20, 10] } },
    ]
    /** @param {string} axes */
    const alignOn = (axes) =>
      centroidOf(
        valueOf(
          [
            ...base,
            {
              id: 'placed',
              op: 'group.align',
              target: 'mount',
              operands: ['panel'],
              params: { axes, deltaMm: 13.5 },
            },
          ],
          'placed'
        )
      )
    // Centred on the panel (0, 0, 0) on the named axes, plus 13.5; the rest stays put.
    const y = alignOn('y')
    expect([y[0], y[1], y[2]].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([30, 13.5, 10])
    const xy = alignOn('xy')
    expect([xy[0], xy[1], xy[2]].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([13.5, 13.5, 10])
  })

  it('rejects the same degenerate cases as group.snap', () => {
    const base = [
      { id: 'picase', op: 'primitive.cuboid', params: { size: [80, 50, 30] } },
      { id: 'bolt1', op: 'hardware.bolt', params: BOLT },
    ]
    /** @param {any} record */
    const run = (record) => () => evaluate([...base, { id: 'placed', ...record }])

    expect(
      run({
        op: 'group.align',
        target: { id: 'bolt1', pieces: 'nosuchpart' },
        operands: ['picase'],
        params: { axes: 'z' },
      })
    ).toThrow(/no part named "nosuchpart"/)
    expect(
      run({
        op: 'group.align',
        target: { id: 'picase', pieces: 'head' },
        operands: ['bolt1'],
        params: { axes: 'z' },
      })
    ).toThrow(/picase/)
    expect(
      run({ op: 'group.align', target: 'bolt1', operands: ['picase'], params: { axes: 'q' } })
    ).toThrow(/unknown axis q/)
  })
})

describe('group.removePart — a body minus one named part (TODO/ui-051)', () => {
  /** @param {any} value */
  const groupBounds = (value) => measurements.measureBoundingBox(combine(value))

  function placedPi() {
    const records = [
      { id: 'pi', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1', params: { model: 4 } },
      { id: 'pi-move', op: 'transform.translate', target: 'pi', params: { vector: [10, 20, 0] } },
    ]
    const { byId } = evaluate(records)
    return { records, pi: /** @type {any} */ (byId.get('pi-move')) }
  }

  it('a real Pi minus usb1: usb1 is gone, every other part keeps its exact bounds', () => {
    const { records, pi } = placedPi()
    expect(isGroup(pi)).toBe(true)
    expect(pi.names).toContain('usb1')

    const { byId } = evaluate([
      ...records,
      { id: 'pi-rm', op: 'group.removePart', target: 'pi-move', params: { part: 'usb1' } },
    ])
    const without = /** @type {any} */ (byId.get('pi-rm'))

    expect(isGroup(without)).toBe(true)
    expect(without.names).not.toContain('usb1')
    expect(Object.keys(without.parts)).not.toContain('usb1')
    expect(without.names).toEqual(pi.names.filter((/** @type {string} */ name) => name !== 'usb1'))
    expect(Object.keys(without.parts)).toEqual(Object.keys(pi.parts).filter((name) => name !== 'usb1'))
    for (const name of Object.keys(without.parts)) {
      const [min, max] = measurements.measureBoundingBox(without.parts[name])
      const [wasMin, wasMax] = measurements.measureBoundingBox(pi.parts[name])
      for (let axis = 0; axis < 3; axis += 1) {
        expect(min[axis]).toBeCloseTo(wasMin[axis], 6)
        expect(max[axis]).toBeCloseTo(wasMax[axis], 6)
      }
    }
    // Whole-body bounds are exactly the union of what is left: they shrink only
    // where usb1 was on the envelope, and nowhere else.
    const [min, max] = groupBounds(without)
    const [expectMin, expectMax] = measurements.measureBoundingBox(
      combine(pick(pi, without.names.join(',')))
    )
    const [wasMin, wasMax] = groupBounds(pi)
    for (let axis = 0; axis < 3; axis += 1) {
      expect(min[axis]).toBeCloseTo(expectMin[axis], 6)
      expect(max[axis]).toBeCloseTo(expectMax[axis], 6)
      expect(min[axis]).toBeGreaterThanOrEqual(wasMin[axis] - 1e-6)
      expect(max[axis]).toBeLessThanOrEqual(wasMax[axis] + 1e-6)
    }
    // The input group is untouched (geometry is immutable).
    expect(pi.names).toContain('usb1')
  })

  it('a hidden part can be removed too, leaving every visible part alone', () => {
    const { records, pi } = placedPi()
    const hidden = Object.keys(pi.parts).find((name) => !pi.names.includes(name))
    expect(hidden).toBeDefined()
    const { byId } = evaluate([
      ...records,
      { id: 'pi-rm', op: 'group.removePart', target: 'pi-move', params: { part: hidden } },
    ])
    const without = /** @type {any} */ (byId.get('pi-rm'))
    expect(without.names).toEqual(pi.names)
    expect(Object.keys(without.parts)).not.toContain(hidden)
  })

  it('a group.assemble of two Cubes minus Cube 2 is still a Group, with Cube 1 as its one part', () => {
    const { byId } = evaluate([
      { id: 'c1', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 5] } },
      { id: 'c2', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [30, 0, 5] } },
      { id: 'g', op: 'group.assemble', target: 'c1', operands: ['c2'], params: { names: ['Cube 1', 'Cube 2'] } },
      { id: 'g-rm', op: 'group.removePart', target: 'g', params: { part: 'Cube 2' } },
    ])
    const without = /** @type {any} */ (byId.get('g-rm'))
    expect(isGroup(without)).toBe(true)
    expect(without.names).toEqual(['Cube 1'])
    expect(Object.keys(without.parts)).toEqual(['Cube 1'])
    const [min, max] = groupBounds(without)
    expect(min[0]).toBeCloseTo(-5, 6)
    expect(max[0]).toBeCloseTo(5, 6)
  })

  it('refuses an unknown part by name', () => {
    const { records } = placedPi()
    expect(() =>
      evaluate([...records, { id: 'x', op: 'group.removePart', target: 'pi-move', params: { part: 'nope' } }])
    ).toThrow(/no part named "nope"/)
  })

  it('refuses to remove the last visible part — delete the whole body instead', () => {
    expect(() =>
      evaluate([
        { id: 'c1', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
        { id: 'c2', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
        { id: 'g', op: 'group.assemble', target: 'c1', operands: ['c2'], params: { names: ['Cube 1', 'Cube 2'] } },
        { id: 'g1', op: 'group.removePart', target: 'g', params: { part: 'Cube 2' } },
        { id: 'g2', op: 'group.removePart', target: 'g1', params: { part: 'Cube 1' } },
      ])
    ).toThrow(/last visible part/)
  })

  it('refuses a bare solid, which has no parts to remove', () => {
    expect(() =>
      evaluate([
        { id: 'c1', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
        { id: 'x', op: 'group.removePart', target: 'c1', params: { part: 'Cube 1' } },
      ])
    ).toThrow(/no parts/)
  })

  it('a later Subtract naming the removed part is refused by name', () => {
    const { records } = placedPi()
    expect(() =>
      evaluate([
        ...records,
        { id: 'pi-rm', op: 'group.removePart', target: 'pi-move', params: { part: 'usb1' } },
        { id: 'box', op: 'primitive.cuboid', params: { size: [200, 200, 5] } },
        { id: 'cut', op: 'boolean.subtract', target: 'box', operands: [{ id: 'pi-rm', pieces: 'usb1' }] },
      ])
    ).toThrow(/no part named "usb1"/)
  })

  it('is a whole-group, one-operand op that refuses a sub-part address', () => {
    const entry = getEntry('group.removePart')
    expect(entry.operandCount).toBe(1)
    expect(entry.rawOperands).toBe(true)
    expect(entry.subPartOperands).toBeFalsy()
  })
})

describe('paramOptions — editable composite params (TODO/ui-052)', () => {
  it('raspberrypi.bplus: model lists exactly BPLUS_MODELS, labelled as the Library picker labels them', async () => {
    const { BPLUS_MODELS } = await import('./recipes/raspberrypi.bplus.js')
    const { paramOptions } = await import('./registry.js')
    const schema = paramOptions('raspberrypi.bplus', { model: 4 })
    expect(schema.model.kind).toBe('enum')
    const model = /** @type {any} */ (schema.model)
    expect(model.options.map((/** @type {any} */ option) => option.value)).toEqual([...BPLUS_MODELS])
    // The same option objects the Library's pre-drag choice offers — one label per model.
    expect(model.options).toBe(registry['raspberrypi.bplus'].ui?.choice?.options)
    expect(model.options.find((/** @type {any} */ option) => option.value === 5).label).toBe('Pi 5')
  })

  it('raspberrypi.bplus: clearance is a positive millimetre number with the recipe default', async () => {
    const { paramOptions } = await import('./registry.js')
    const clearance = /** @type {any} */ (paramOptions('raspberrypi.bplus', {}).clearance)
    expect(clearance).toMatchObject({ kind: 'number', unit: 'mm', exclusiveMin: 0, default: 5 })
  })

  it('raspberrypi.cameraModule: model lists exactly CAMERA_MODULE_MODELS', async () => {
    const { CAMERA_MODULE_MODELS } = await import('./recipes/raspberrypi.cameraModule.js')
    const { paramOptions } = await import('./registry.js')
    const model = /** @type {any} */ (paramOptions('raspberrypi.cameraModule', { model: 'v3' }).model)
    expect(model.options.map((/** @type {any} */ option) => option.value)).toEqual([...CAMERA_MODULE_MODELS])
  })

  it('hardware.bolt: fit options follow the chosen spec, read off that spec\'s own table row', async () => {
    const { paramOptions } = await import('./registry.js')
    // A fake table (CLAUDE.md: mock at the boundary) — the real three specs happen to
    // share one fit list, so only a table where they differ can prove the dependency.
    const tables = /** @type {any} */ ({
      boltSpecs: {
        'm3 socket': { fitDiameterMm: { tap: 2.5, close: 3.2 } },
        'm10 hex': { fitDiameterMm: { tap: 8.5, close: 10.5, loose: 11 } },
      },
      nutSpecs: {},
      washerSpecs: {},
      bearingSpecs: {},
      screwSpecs: {},
      FIT_CLEARANCE_MM: {},
    })
    const fitsOf = (/** @type {string} */ spec) =>
      /** @type {any} */ (paramOptions('hardware.bolt', { spec }, tables).fit).options.map(
        (/** @type {any} */ option) => option.value,
      )
    expect(fitsOf('m3 socket')).toEqual(['tap', 'close'])
    expect(fitsOf('m10 hex')).toEqual(['tap', 'close', 'loose'])
    const spec = /** @type {any} */ (paramOptions('hardware.bolt', { spec: 'm3 socket' }, tables).spec)
    expect(spec.options.map((/** @type {any} */ option) => option.value)).toEqual(['m3 socket', 'm10 hex'])
  })

  it('hardware.bolt against the real tables: spec is every boltSpecs key, length a positive mm number', async () => {
    const { paramOptions } = await import('./registry.js')
    const { boltSpecs } = await import('./tables/bolt-specs.js')
    const schema = /** @type {any} */ (paramOptions('hardware.bolt', { spec: 'm10 hex' }))
    expect(schema.spec.options.map((/** @type {any} */ option) => option.value)).toEqual(Object.keys(boltSpecs))
    expect(schema.length).toMatchObject({ kind: 'number', unit: 'mm', exclusiveMin: 0 })
    expect(schema.fit.options.map((/** @type {any} */ option) => option.value)).toEqual(
      Object.keys(boltSpecs['m10 hex'].fitDiameterMm),
    )
  })

  it('nut, washer and bearing expose their spec (and fit) lists', async () => {
    const { paramOptions } = await import('./registry.js')
    expect(Object.keys(paramOptions('hardware.nut', { spec: 'm4' }))).toEqual(['spec', 'fit'])
    expect(Object.keys(paramOptions('hardware.washer', { spec: 'm6' }))).toEqual(['spec', 'fit'])
    expect(Object.keys(paramOptions('hardware.bearing', { spec: '608' }))).toEqual(['spec'])
  })

  it('hardware.screw: spec and head are dropdowns read off the recipe\'s own lists, length a positive mm number', async () => {
    const { paramOptions } = await import('./registry.js')
    const { screwSpecs } = await import('./tables/screw-specs.js')
    const schema = /** @type {any} */ (paramOptions('hardware.screw', { spec: 'm4' }))
    expect(Object.keys(schema)).toEqual(['spec', 'head', 'length'])
    expect(schema.spec.options.map((/** @type {any} */ option) => option.value)).toEqual(Object.keys(screwSpecs))
    expect(schema.head.options.map((/** @type {any} */ option) => option.value)).toEqual(['PanHead', 'FlatHead'])
    expect(schema.length).toMatchObject({ kind: 'number', unit: 'mm', exclusiveMin: 0 })
  })

  it('a composite with no schema, and a native op, return none — so they stay read-only', async () => {
    const { paramOptions, hasEditableParams } = await import('./registry.js')
    expect(paramOptions('raspberrypi.hat', {})).toEqual({})
    expect(paramOptions('kit.board', { width: 40 })).toEqual({})
    expect(paramOptions('primitive.cylinder', { diameter: 1, height: 1 })).toEqual({})
    // TODO/core-080: the Cube's one exception — its two optional params, never its Size.
    expect(Object.keys(paramOptions('primitive.cuboid', { size: [1, 1, 1] }))).toEqual(['roundRadius', 'roundAxis'])
    expect(hasEditableParams('raspberrypi.hat')).toBe(false)
    expect(hasEditableParams('raspberrypi.bplus')).toBe(true)
  })

  it('partAliasesOf: the Pi declares its real renames, and nothing for the AV jack', async () => {
    const { partAliasesOf } = await import('./registry.js')
    const aliases = partAliasesOf('raspberrypi.bplus')
    expect(aliases.camera).toBe('camera0')
    expect(aliases.avjack).toBeUndefined()
    expect(partAliasesOf('hardware.bolt')).toEqual({})
  })
})

describe('primitive.sketch — a sketch is a primitive that always extrudes to a solid (TODO/sketch-001)', () => {
  /** @param {string} id @param {string} role @param {number} radiusMm @param {number[]} [centerMm] */
  const circle = (id, role, radiusMm, centerMm = [0, 0]) => ({ id, kind: 'circle', role, centerMm, radiusMm })
  /** @param {string} id @param {string} role @param {number[]} centerMm @param {number} widthMm @param {number} heightMm */
  const rect = (id, role, centerMm, widthMm, heightMm) => ({ id, kind: 'rect', role, centerMm, widthMm, heightMm })
  /** @param {any[]} profiles @param {number} [zMm] */
  const slices = (profiles, zMm = 0) => [{ id: 's1', zMm, profiles }]

  /** @param {Record<string, any>} params */
  const sketch = (params) => /** @type {Geom3} */ (build('primitive.sketch', { params: { center: [0, 0, 0], ...params } }))

  it('is a 0-operand creation row labelled Sketch, ordered straight after Tube', () => {
    const entry = getEntry('primitive.sketch')
    expect(entry.operandCount).toBe(0)
    expect(entry.ui?.label).toBe('Sketch')
    const ops = PRIMITIVE_LIBRARY.map((row) => row.op)
    expect(ops.indexOf('primitive.sketch')).toBe(ops.indexOf('primitive.tube') + 1)
  })

  it('Linear: a r20/r15 × 30 tube has volume π(20² − 15²)·30 within 1% (circle segmentation)', () => {
    const tube = sketch({
      slices: slices([circle('p1', 'solid', 20), circle('p2', 'hole', 15)]),
      extrusion: { method: 'linear', heightMm: 30, twistDeg: 0, twistSteps: 1 },
    })
    const expected = Math.PI * (20 ** 2 - 15 ** 2) * 30
    expect(Math.abs(measurements.measureVolume(tube) - expected) / expected).toBeLessThan(0.01)
    const [min, max] = measurements.measureBoundingBox(tube)
    expect(min[2]).toBeCloseTo(0, 6)
    expect(max[2]).toBeCloseTo(30, 6)
  })

  describe('Linear twist (TODO/core-083): the default Twist steps no longer fold the solid', () => {
    /** @param {number} twistDeg @param {number} [twistSteps] */
    const twisted = (twistDeg, twistSteps = 1) =>
      sketch({
        slices: slices([rect('p', 'solid', [0, 0], 30, 16)]),
        extrusion: { method: 'linear', heightMm: 30, twistDeg, twistSteps },
      })
    const TRUE_VOLUME_MM3 = 30 * 16 * 30

    it('Twist 90 at the default steps keeps the prism volume within 3% (was 3 820 mm³, a bow-tie)', () => {
      const volume = measurements.measureVolume(twisted(90))
      expect(Math.abs(volume - TRUE_VOLUME_MM3) / TRUE_VOLUME_MM3).toBeLessThan(0.03)
      expect(volume).toBeGreaterThan(0.97 * TRUE_VOLUME_MM3)
    })

    it('Twist 0 is the exact untwisted prism', () => {
      expect(measurements.measureVolume(twisted(0))).toBeCloseTo(TRUE_VOLUME_MM3, 6)
    })

    it('a negative twist matches the positive one', () => {
      const negative = measurements.measureVolume(twisted(-90))
      expect(Math.abs(negative - TRUE_VOLUME_MM3) / TRUE_VOLUME_MM3).toBeLessThan(0.03)
      // Mirror images of one another (TODO/core-179).
      expect(Math.abs(negative - measurements.measureVolume(twisted(90))) / TRUE_VOLUME_MM3).toBeLessThan(1e-10)
    })

    it('a full 360° twist stays a prism (within 3%) and ends on the base footprint', () => {
      const body = twisted(360)
      expect(Math.abs(measurements.measureVolume(body) - TRUE_VOLUME_MM3) / TRUE_VOLUME_MM3).toBeLessThan(0.03)
      const [min, max] = measurements.measureBoundingBox(body)
      expect(min[2]).toBeCloseTo(0, 6)
      expect(max[2]).toBeCloseTo(30, 6)
    })

    describe('thin profiles (TODO/core-084)', () => {
      /** @param {number} w @param {number} h @param {number} twistDeg */
      const loss = (w, h, twistDeg) => {
        const body = sketch({
          slices: slices([rect('p', 'solid', [0, 0], w, h)]),
          extrusion: { method: 'linear', heightMm: 30, twistDeg, twistSteps: 1 },
        })
        return 1 - measurements.measureVolume(body) / (w * h * 30)
      }
      it.each([
        [30, 5, 90],
        [30, 5, 360],
        [60, 4, 90],
        [20, 20, 90],
        [20, 20, 360],
        [31, 4.92, 90],
        [100, 3, 90],
      ])('a %d × %d mm rectangle at Twist %d stays within 3% of the prism', (w, h, twistDeg) => {
        expect(loss(w, h, twistDeg)).toBeLessThan(0.03)
        expect(loss(w, h, twistDeg)).toBeGreaterThan(-0.03)
      })
    })

    it('an explicit count at or above the floor is used as given', () => {
      const volume = measurements.measureVolume(twisted(90, 60))
      expect(Math.abs(volume - TRUE_VOLUME_MM3) / TRUE_VOLUME_MM3).toBeLessThan(0.03)
    })

    it('an explicit count below the floor is refused, naming the minimum', () => {
      expect(() => twisted(90, 2)).toThrow(/twistSteps 2 is too few[\s\S]*at least \d+/)
    })
  })

  it('Linear starts at the slice’s own Z and moves with center', () => {
    const body = sketch({
      center: [100, -50, 10],
      slices: slices([rect('p', 'solid', [0, 0], 10, 10)], 5),
      extrusion: { method: 'linear', heightMm: 20, twistDeg: 0, twistSteps: 1 },
    })
    const [min, max] = measurements.measureBoundingBox(body)
    expect(min).toEqual([95, -55, 15])
    expect(max).toEqual([105, -45, 35])
  })

  it('Revolve: 360° of a 10×10 square at x = 10..20 is π(20² − 10²)·10', () => {
    const ring = sketch({
      slices: slices([rect('p', 'solid', [15, 5], 10, 10)]),
      extrusion: { method: 'revolve', angleDeg: 360, startAngleDeg: 0, segments: 256 },
    })
    const expected = Math.PI * (20 ** 2 - 10 ** 2) * 10
    expect(Math.abs(measurements.measureVolume(ring) - expected) / expected).toBeLessThan(0.001)
  })

  it('Revolve across the axis throws, naming the axis, rather than silently capping', () => {
    expect(() =>
      sketch({
        slices: slices([rect('p', 'solid', [0, 5], 10, 10)]),
        extrusion: { method: 'revolve', angleDeg: 360, startAngleDeg: 0, segments: 32 },
      })
    ).toThrow(/axis/)
  })

  it('Helical makes a coil whose height follows pitch × turns', () => {
    const coil = sketch({
      slices: slices([circle('p', 'solid', 2, [10, 0])]),
      extrusion: { method: 'helical', pitchMm: 8, turns: 3, endOffsetMm: 0, segmentsPerTurn: 32 },
    })
    const [min, max] = measurements.measureBoundingBox(coil)
    expect(max[2] - min[2]).toBeCloseTo(3 * 8 + 4, 0)
    expect(measurements.measureVolume(coil)).toBeGreaterThan(0)
  })

  it('Outline thickens each outline into a wall — hollow, roles ignored', () => {
    const shell = sketch({
      slices: slices([rect('p', 'hole', [0, 0], 40, 40)]),
      extrusion: { method: 'outline', wallMm: 2, heightMm: 10 },
    })
    const volume = measurements.measureVolume(shell)
    // A 2 mm wall centred on a 40 mm square: between the inner and outer square rings.
    expect(volume).toBeGreaterThan((42 * 42 - 38 * 38) * 10 * 0.95)
    expect(volume).toBeLessThan(42 * 42 * 10 - 38 * 38 * 10 + 1)
  })

  it('Loft of two identical squares equals a Linear of the same height', () => {
    const square = (/** @type {string} */ id) => rect(id, 'solid', [0, 0], 30, 20)
    const lofted = sketch({
      slices: [
        { id: 's1', zMm: 0, profiles: [square('a')] },
        { id: 's2', zMm: 25, profiles: [square('b')] },
      ],
      extrusion: { method: 'loft', resolution: 0 },
    })
    const linear = sketch({ slices: slices([square('a')]), extrusion: { method: 'linear', heightMm: 25, twistDeg: 0, twistSteps: 1 } })
    expect(measurements.measureVolume(lofted)).toBeCloseTo(measurements.measureVolume(linear), 6)
  })

  describe('Loft joins matching corners, whatever the proportions (TODO/core-168)', () => {
    /** @param {any[]} profiles @param {number} [resolution] */
    const lofted = (profiles, resolution = 0) =>
      sketch({
        slices: profiles.map((profile, index) => ({ id: `s${index}`, zMm: 6 * index, profiles: [profile] })),
        extrusion: { method: 'loft', resolution },
      })
    /** Distinct vertices of the built solid. @param {any} solid */
    const corners = (solid) =>
      new Set(
        modeling.geometries.geom3
          .toPolygons(solid)
          .flatMap((polygon) => polygon.vertices.map((vertex) => Array.from(vertex, (value) => (Math.round(value * 1e6) / 1e6 + 0).toFixed(6)).join()))
      ).size
    /** @param {string} id @param {number[][]} pointsMm */
    const outline = (id, pointsMm) => ({ id, kind: 'polyline', role: 'solid', closed: true, pointsMm })

    it.each([
      ['20 × 10 to 16 × 6', 16, 6, 872],
      ['20 × 10 to 16 × 8 (same proportions)', 16, 8, 976],
      ['20 × 10 to 10 × 20', 10, 20, 1300],
    ])('%s mm, 6 mm up: 8 corners, the exact volume, closed', async (_label, width, height, exactMm3) => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const solid = lofted([rect('a', 'solid', [0, 0], 20, 10), rect('b', 'solid', [0, 0], width, height)])
      expect(corners(solid)).toBe(8)
      expect(measurements.measureVolume(solid)).toBeCloseTo(exactMm3, 3)
      expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    })

    it('three slices and a point count above four keep the same solid', () => {
      const solids = [rect('a', 'solid', [0, 0], 20, 10), rect('b', 'solid', [0, 0], 16, 6), rect('c', 'solid', [0, 0], 10, 20)]
      expect(corners(lofted(solids))).toBe(12)
      expect(measurements.measureVolume(lofted(solids))).toBeCloseTo(872 + 972, 3)
      expect(measurements.measureVolume(lofted(solids, 32))).toBeCloseTo(872 + 972, 3)
    })

    it('a repeated point is dropped; a point in the middle of one side still builds a closed solid', async () => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const base = rect('a', 'solid', [0, 0], 20, 10)
      const doubled = lofted([base, outline('b', [[-8, -3], [8, -3], [8, -3], [8, 3], [-8, 3]])])
      expect(corners(doubled)).toBe(8)
      expect(measurements.measureVolume(doubled)).toBeCloseTo(872, 3)
      const split = lofted([base, outline('b', [[-8, -3], [0, -3], [8, -3], [8, 3], [-8, 3]])])
      expect(openEdgesOf(makeWatertight(split)).openEdges).toBe(0)
      expect(measurements.measureVolume(split)).toBeGreaterThan(860)
    })
  })

  describe('Loft looks past points on a straight side (TODO/core-172)', () => {
    /** @typedef {[number, number][]} Ring */
    /** @param {Ring[]} rings @param {number} [resolution] */
    const lofted = (rings, resolution = 0) =>
      sketch({
        slices: rings.map((pointsMm, index) => ({
          id: `s${index}`,
          zMm: 6 * index,
          profiles: [{ id: `p${index}`, kind: 'polyline', role: 'solid', closed: true, pointsMm }],
        })),
        extrusion: { method: 'loft', resolution },
      })
    /** @type {Ring} */
    const base = [[-10, -5], [10, -5], [10, 5], [-10, 5]]
    /** @type {Ring} */
    const five = [[-8, -3], [0, -3], [8, -3], [8, 3], [-8, 3]]
    /** @type {Ring} */
    const fiveBelow = [[-10, -5], [10, -5], [10, 5], [0, 5], [-10, 5]]
    /** @type {Ring} */
    const fiveTop = [[-5, -10], [5, -10], [5, 2], [5, 10], [-5, 10]]
    /** @type {Ring} */
    const top = [[-5, -10], [5, -10], [5, 10], [-5, 10]]
    /** @type {Ring} */
    const rhombus = [[-10, 0], [-5, -2.5], [0, -5], [10, 0], [0, 5]]

    /** Each corner cut by two chords of a 2 mm arc. @param {number} w @param {number} h @returns {Ring} */
    const rounded = (w, h) => {
      const half = 2 * Math.SQRT1_2
      const [x, y] = [w / 2 - 2, h / 2 - 2]
      return [[x + 2, y], [x + half, y + half], [x, y + 2], [-x, y + 2], [-x - half, y + half], [-x - 2, y], [-x - 2, -y], [-x - half, -y - half], [-x, -y - 2], [x, -y - 2], [x + half, -y - half], [x + 2, -y]]
    }
    /** @type {Ring} */
    const roundedAndPoint = [...rounded(16, 6).slice(0, 3), [0, 3], ...rounded(16, 6).slice(3)]
    // Each corner loses the square of the arc less its two triangles: 4 × (4 − 2√2) mm² per slice.
    const roundedMm3 = 872 - 6 * 4 * (4 - 2 * Math.SQRT2)

    /** @type {[string, Ring[], number, number][]} */
    const rows = [
      ['a point on one side above', [base, five], 0, 872],
      ['a point on one side below', [five, base], 0, 872],
      ['three slices, the point in the middle one', [base, five, top], 0, 872 + 972],
      ['more points than corners', [base, five], 32, 872],
      ['warped walls: to a rhombus with a point on one side', [base, rhombus], 0, 800],
      // TODO/core-180: as many points on each slice, on different sides.
      ['a point on each, on different sides', [fiveBelow, five], 0, 872],
      ['a point on each of three slices, on different sides', [fiveBelow, five, fiveTop], 0, 872 + 972],
      // TODO/core-181: rounded corners, and a point in the middle of one side.
      ['rounded corners, a point on one side above', [rounded(20, 10), roundedAndPoint], 0, roundedMm3],
    ]
    it.each(rows)('%s: the exact volume, closed, and still closed after a cut and a union', async (_label, rings, resolution, exactMm3) => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const solid = lofted(rings, resolution)
      const { booleans, primitives } = modeling
      expect(measurements.measureVolume(solid)).toBeCloseTo(exactMm3, 6)
      const drill = primitives.cylinder({ radius: 1, height: 60, segments: 24, center: [0.3, -2.9, 0] })
      const peg = primitives.cuboid({ size: [4, 30, 2], center: [0.5, 0, 3] })
      const cut = booleans.subtract(solid, drill)
      const joined = booleans.union(solid, peg)
      for (const result of [solid, cut, joined]) expect(openEdgesOf(makeWatertight(/** @type {any} */ (result))).openEdges).toBe(0)
      expect(measurements.measureVolume(cut)).toBeLessThan(exactMm3)
      expect(measurements.measureVolume(joined)).toBeGreaterThan(exactMm3)
    })
  })

  describe('Loft builds warped walls on the smooth surface (TODO/core-171)', () => {
    /** @typedef {[number, number][]} Ring */
    /** @param {Ring[]} rings @param {{ stepMm?: number, resolution?: number }} [options] */
    const lofted = (rings, { stepMm = 6, resolution = 0 } = {}) =>
      sketch({
        slices: rings.map((pointsMm, index) => ({
          id: `s${index}`,
          zMm: stepMm * index,
          profiles: [{ id: `p${index}`, kind: 'polyline', role: 'solid', closed: true, pointsMm }],
        })),
        extrusion: { method: 'loft', resolution },
      })
    /** @param {number} width @param {number} height @returns {Ring} */
    const block = (width, height) => [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]]
    /** @param {number} width @param {number} height @returns {Ring} */
    const rhombus = (width, height) => [[width / 2, 0], [0, height / 2], [-width / 2, 0], [0, -height / 2]]
    /** @param {Ring} ring @param {number} deg @returns {Ring} */
    const turned = (ring, deg) => {
      const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
      return ring.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos])
    }
    /** @param {Ring} ring @returns {Ring} */
    const mirrored = (ring) => /** @type {Ring} */ (ring.map(([x, y]) => [-x, y])).reverse()
    /** @param {any} solid */
    const volume = (solid) => measurements.measureVolume(solid)
    /** @type {Ring} */
    const ell = [[-10, -10], [10, -10], [10, -5], [-5, -5], [-5, 10], [-10, 10]]

    /** @type {[string, Ring[], number][]} */
    const rows = [
      ['a rectangle to a rhombus', [block(20, 10), rhombus(20, 10)], 800],
      ['a square to a diamond', [block(20, 20), rhombus(20, 20)], 1600],
      ['a rectangle to a rhombus and back', [block(20, 10), rhombus(20, 10), block(20, 10)], 1600],
      ['a rectangle to a trapezoid', [block(20, 10), [[-10, -5], [10, -5], [5, 5], [-5, 5]]], 1050],
    ]
    it.each(rows)('%s has the smooth walls’ volume and is closed', async (_label, rings, smoothMm3) => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const solid = lofted(rings)
      expect(volume(solid)).toBeCloseTo(smoothMm3, 6)
      expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    })

    it.each([
      ['a square', block(20, 20)],
      ['an L', ell],
    ])('%s twisted left and right encloses the same volume, closed, and mirrors point for point', async (_label, ring) => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const base = /** @type {Ring} */ (ring)
      const left = lofted([base, turned(base, 25)], { stepMm: 15 })
      const right = lofted([mirrored(base), mirrored(turned(base, 25))], { stepMm: 15 })
      expect(volume(right)).toBeCloseTo(volume(left), 6)
      /** @param {any} solid @param {number} sign */
      const corners = (solid, sign) =>
        [
          ...new Set(
            modeling.geometries.geom3
              .toPolygons(solid)
              .flatMap((polygon) => polygon.vertices.map(([x, y, z]) => [x * sign, y, z].map((v) => (Math.round(v * 1e6) / 1e6 + 0).toFixed(6)).join()))
          ),
        ].sort()
      expect(corners(right, -1)).toEqual(corners(left, 1))
      for (const solid of [left, right]) expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    })

    it('a point count above the corners keeps the smooth volume', () => {
      for (const resolution of [16, 32]) {
        expect(volume(lofted([block(20, 10), rhombus(20, 10)], { resolution }))).toBeCloseTo(800, 6)
      }
    })

    it('stays closed after a cut through a warped wall', async () => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const cut = modeling.booleans.subtract(
        lofted([block(20, 10), rhombus(20, 10)]),
        modeling.primitives.cylinder({ radius: 2, height: 40, segments: 32, center: [6, 1, 0] })
      )
      expect(openEdgesOf(makeWatertight(/** @type {any} */ (cut))).openEdges).toBe(0)
      expect(volume(cut)).toBeLessThan(800)
      expect(volume(cut)).toBeGreaterThan(700)
    })
  })

  it('Loft skins three differently sized ribs into one solid spanning all of them', () => {
    const wing = sketch({
      slices: [
        { id: 's1', zMm: 0, profiles: [circle('a', 'solid', 30)] },
        { id: 's2', zMm: 100, profiles: [circle('b', 'solid', 20)] },
        { id: 's3', zMm: 200, profiles: [circle('c', 'solid', 10)] },
      ],
      extrusion: { method: 'loft', resolution: 64 },
    })
    const [min, max] = measurements.measureBoundingBox(wing)
    expect(min[2]).toBeCloseTo(0, 6)
    expect(max[2]).toBeCloseTo(200, 6)
    // Between a cone frustum of the end radii and a cylinder of the largest one.
    expect(measurements.measureVolume(wing)).toBeLessThan(Math.PI * 900 * 200)
    expect(measurements.measureVolume(wing)).toBeGreaterThan(0)
  })

  it('Loft with holes throws with the v1 scope limit, stated', () => {
    expect(() =>
      sketch({
        slices: [
          { id: 's1', zMm: 0, profiles: [circle('a', 'solid', 30), circle('h', 'hole', 5)] },
          { id: 's2', zMm: 100, profiles: [circle('b', 'solid', 20)] },
        ],
        extrusion: { method: 'loft', resolution: 0 },
      })
    ).toThrow(/one Solid outline and no Holes/)
  })

  it('refuses a sketch with nothing to extrude, and a hole that cancels its solid', () => {
    expect(() => sketch({ slices: slices([]), extrusion: { method: 'linear', heightMm: 10 } })).toThrow(/closed solid outline/)
    expect(() =>
      sketch({
        slices: slices([rect('a', 'solid', [0, 0], 10, 10), rect('b', 'hole', [0, 0], 10, 10)]),
        extrusion: { method: 'linear', heightMm: 10 },
      })
    ).toThrow(/nothing left/)
  })

  it('refuses malformed params with a reason rather than building garbage', () => {
    expect(() => sketch({ slices: 'nope', extrusion: { method: 'linear', heightMm: 10 } })).toThrow(/primitive\.sketch/)
    expect(() =>
      sketch({ slices: slices([circle('p', 'solid', 10)]), extrusion: { method: 'linear', heightMm: -1 } })
    ).toThrow(/heightMm/)
  })

  it('keeps a solid drawn inside a hole as an island', () => {
    const nested = sketch({
      slices: slices([rect('o', 'solid', [0, 0], 40, 40), rect('h', 'hole', [0, 0], 30, 30), rect('i', 'solid', [0, 0], 10, 10)]),
      extrusion: { method: 'linear', heightMm: 1 },
    })
    // jscad's 2D booleans snap to their own epsilon grid, so the exact 800 mm³ lands a few
    // hundredths off; 0.01% is far tighter than "the island vanished" (which is −100 mm³).
    const expected = 40 * 40 - 30 * 30 + 10 * 10
    expect(Math.abs(measurements.measureVolume(nested) - expected) / expected).toBeLessThan(1e-4)
  })

  it('ignores slice.image entirely — a reference photo is never geometry', () => {
    const plain = sketch({ slices: slices([circle('p', 'solid', 10)]), extrusion: { method: 'linear', heightMm: 5 } })
    const withImage = sketch({
      slices: [{ id: 's1', zMm: 0, profiles: [circle('p', 'solid', 10)], image: { assetId: 'img-1', offsetMm: [0, 0], rotationDeg: 0, opacity: 0.5, mmPerPx: 0.1 } }],
      extrusion: { method: 'linear', heightMm: 5 },
    })
    expect(measurements.measureVolume(withImage)).toBeCloseTo(measurements.measureVolume(plain), 9)
  })
})

describe('primitive.sketch — curve outlines, per-slice offset/twist, airfoil lofts (TODO/sketch-008)', () => {
  /** @param {Record<string, any>} params */
  const sketch = (params) => /** @type {Geom3} */ (build('primitive.sketch', { params: { center: [0, 0, 0], ...params } }))
  /** @param {string} id @param {number[][]} pointsMm */
  const outline = (id, pointsMm) => ({ id, kind: 'polyline', role: 'solid', closed: true, pointsMm })
  /** @param {number[][]} ring */
  const area = (ring) => {
    let twice = 0
    ring.forEach((a, index) => {
      const b = ring[(index + 1) % ring.length]
      twice += a[0] * b[1] - b[0] * a[1]
    })
    return Math.abs(twice / 2)
  }

  it('a slice’s offset shifts and its twist turns a Linear extrusion', () => {
    const bar = { id: 'p', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 40, heightMm: 10 }
    const turned = sketch({
      slices: [{ id: 's1', zMm: 0, offsetMm: [100, 50], rotateDeg: 90, profiles: [bar] }],
      extrusion: { method: 'linear', heightMm: 5, twistDeg: 0, twistSteps: 1 },
    })
    const [min, max] = measurements.measureBoundingBox(turned)
    expect(max[0] - min[0]).toBeCloseTo(10, 6)
    expect(max[1] - min[1]).toBeCloseTo(40, 6)
    expect((min[0] + max[0]) / 2).toBeCloseTo(100, 6)
    expect((min[1] + max[1]) / 2).toBeCloseTo(50, 6)
  })

  it('a tapered, swept, washed-out airfoil Loft is watertight, with the frustum’s volume', async () => {
    const { naca4 } = await import('../../sketch/curves.js')
    const { makeWatertight, openEdgesOf } = await import('./watertight.js')
    const root = naca4('2412', 120, { points: 80 })
    const tipRaw = naca4('2412', 70, { points: 61 })
    // The tip's list starts half-way round — at the leading edge, 180° from the root's start.
    const half = Math.floor(tipRaw.length / 2)
    const tip = [...tipRaw.slice(half), ...tipRaw.slice(0, half)]
    const wing = sketch({
      slices: [
        { id: 's1', zMm: 0, profiles: [outline('root', root)] },
        { id: 's2', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [outline('tip', tip)] },
      ],
      extrusion: { method: 'loft', resolution: 0 },
    })
    const [min, max] = measurements.measureBoundingBox(wing)
    expect(min[2]).toBeCloseTo(0, 6)
    expect(max[2]).toBeCloseTo(200, 6)
    expect(min[0]).toBeCloseTo(0, 3)
    expect(max[0]).toBeCloseTo(120, 3)
    expect(openEdgesOf(makeWatertight(wing)).openEdges).toBe(0)
    // Similar sections: the frustum h/3·(A1 + A2 + √(A1·A2)). A sweep or 2° turn does not change it.
    const a1 = area(root)
    const a2 = area(tipRaw)
    const frustum = (200 / 3) * (a1 + a2 + Math.sqrt(a1 * a2))
    expect(Math.abs(measurements.measureVolume(wing) - frustum) / frustum).toBeLessThan(0.01)
  })

  it('a three-slice airfoil wing (root, mid, tip) is one watertight solid', async () => {
    const { naca4 } = await import('../../sketch/curves.js')
    const { makeWatertight, openEdgesOf } = await import('./watertight.js')
    const wing = sketch({
      slices: [
        { id: 's1', zMm: 0, profiles: [outline('a', naca4('2412', 120, { points: 80 }))] },
        { id: 's2', zMm: 100, offsetMm: [15, 0], rotateDeg: -1, profiles: [outline('b', naca4('2412', 95, { points: 70 }))] },
        { id: 's3', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [outline('c', naca4('2412', 70, { points: 60 }))] },
      ],
      extrusion: { method: 'loft', resolution: 0 },
    })
    expect(openEdgesOf(makeWatertight(wing)).openEdges).toBe(0)
    expect(measurements.measureVolume(wing)).toBeGreaterThan(0)
  })
})

describe('primitive.sketch — a Loft turns by the Twist typed, corner to its own corner (TODO/core-173)', () => {
  /** @param {any[]} slices @param {number} [resolution] */
  const loft = (slices, resolution = 0) =>
    /** @type {Geom3} */ (build('primitive.sketch', { params: { center: [0, 0, 0], slices, extrusion: { method: 'loft', resolution } } }))
  /** @param {number} widthMm @param {number} heightMm */
  const rect = (widthMm, heightMm) => ({ id: 'p', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm, heightMm })
  /** @param {number[][]} pointsMm */
  const outline = (pointsMm) => ({ id: 'p', kind: 'polyline', role: 'solid', closed: true, pointsMm })
  /** Slices 6 mm apart. @param {[any, number?][]} list Outline and Twist. */
  const stack = (...list) => list.map(([profile, rotateDeg = 0], index) => ({ id: `s${index}`, zMm: 6 * index, rotateDeg, profiles: [profile] }))
  const volume = measurements.measureVolume
  const five = outline([[-8, -3], [0, -3], [8, -3], [8, 3], [-8, 3]])
  /** Rectangle 20 × 10 to 16 × 6, each corner on a straight line to its own corner. @param {number} deg */
  const turnedMm3 = (deg) => 592 + 280 * Math.cos((deg * Math.PI) / 180)
  /** @param {Geom3} solid */
  const openEdges = async (solid) => {
    const { makeWatertight, openEdgesOf } = await import('./watertight.js')
    return openEdgesOf(makeWatertight(solid)).openEdges
  }

  it.each([['4 points', rect(16, 6)], ['5 points', five]])('sweeping Twist from 0 to 90° never jumps to the next corner: %s', (_label, upper) => {
    let before = volume(loft(stack([rect(20, 10)], [upper, 0])))
    expect(before).toBeCloseTo(872, 6)
    for (const deg of [...Array.from({ length: 89 }, (_, index) => index + 1), 64.6, 64.7, 90]) {
      for (const sign of [1, -1]) {
        expect(volume(loft(stack([rect(20, 10)], [upper, sign * deg]))), `${sign * deg}°`).toBeCloseTo(turnedMm3(deg), 6)
      }
    }
    // The steepest step of a tenth of a degree is under 0.5 mm³; it was 223.5.
    for (let deg = 60; deg < 70; deg += 0.1) {
      const now = volume(loft(stack([rect(20, 10)], [upper, deg])))
      if (deg > 60) expect(Math.abs(now - before), `${deg}°`).toBeLessThan(0.5)
      before = now
    }
  })

  it('is closed at every twist, alone, after a cut and after a union', async () => {
    const drill = primitives.cylinder({ radius: 1.5, height: 30, center: [0, 0, 3], segments: 24 })
    const pad = primitives.cuboid({ size: [30, 4, 2], center: [0, 0, 0] })
    for (const deg of [-120, -90, -64.7, -30, 30, 64.6, 90, 120, 135, 150, 170, 180, 270, 360]) {
      for (const upper of [rect(16, 6), five]) {
        const solid = loft(stack([rect(20, 10)], [upper, deg]))
        expect(await openEdges(solid), `${deg}°`).toBe(0)
        expect(await openEdges(booleans.subtract(solid, drill)), `${deg}° cut`).toBe(0)
        expect(await openEdges(booleans.union(solid, pad)), `${deg}° union`).toBe(0)
      }
    }
  })

  it('goes by the turn between neighbours, so whole turns count for nothing', () => {
    expect(volume(loft(stack([rect(20, 10), 40], [rect(16, 6), 120])))).toBeCloseTo(turnedMm3(80), 6)
    expect(volume(loft(stack([rect(20, 10), 70], [rect(16, 6)])))).toBeCloseTo(turnedMm3(70), 6)
    for (const deg of [360, -360, 720]) expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), deg])))).toBeCloseTo(872, 6)
    expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), 450])))).toBeCloseTo(turnedMm3(90), 6)
    // A full turn, a quarter at a time: every slice a square, so nothing but Twist could tell.
    const quarter = volume(loft(stack([rect(20, 20)], [rect(20, 20), 90])))
    expect(quarter).toBeCloseTo((2 / 3) * 2400, 6)
    expect(volume(loft(stack(...[0, 90, 180, 270, 360].map((deg) => /** @type {[any, number]} */ ([rect(20, 20), deg])))))).toBeCloseTo(4 * quarter, 6)
  })

  it('past the turn where the walls would run through each other, the corners are matched as they stand', () => {
    // 180° would pinch the solid to a point, and at 150° opposite walls cross: joined as if untwisted
    // outlines had been drawn there, which is what every twist past 65° used to get.
    expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), 120])))).toBeCloseTo(turnedMm3(120), 6)
    expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), 150])))).toBeCloseTo(turnedMm3(30), 6)
    expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), 180])))).toBeCloseTo(872, 6)
    // Only that pair falls back: the one above it still turns.
    expect(volume(loft(stack([rect(20, 10)], [rect(16, 6), 180], [rect(20, 10), 260])))).toBeCloseTo(872 + turnedMm3(80), 6)
  })

  it('turning a round outline still changes nothing, and nothing pinches the walls beside it', () => {
    const round = { id: 'p', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 8 }
    for (const lower of [round, rect(20, 10)]) {
      const plain = volume(loft(stack([lower], [round])))
      for (const deg of [11.25, 90, 180]) expect(volume(loft(stack([lower], [round, deg]))), `${deg}°`).toBeCloseTo(plain, 6)
      expect(volume(loft(stack([lower], [round, 30]))) / plain).toBeGreaterThan(0.99)
    }
  })

  it('an outline drawn already turned, with no Twist, is still matched to its nearest corner', () => {
    const r = (80 * Math.PI) / 180
    const drawn = [[-8, -3], [8, -3], [8, 3], [-8, 3]].map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
    const plain = loft(stack([rect(20, 10)], [outline(drawn)]))
    expect(volume(plain)).toBeGreaterThan(940)
    // Twist is added to however it was drawn: 80° drawn and -80° typed is the straight block.
    expect(volume(loft(stack([rect(20, 10)], [outline(drawn), -80])))).not.toBeCloseTo(volume(plain), 0)
  })
})

// ---------------------------------------------------------------------------
// TODO/core-060 — hardware.bolt is the one fastener: Type, Size, Length, Fit
// ---------------------------------------------------------------------------

describe('hardware.bolt as the one fastener op (TODO/core-060)', () => {
  /** @param {any} field @returns {any[]} */
  const values = (field) => field.options.map((/** @type {any} */ option) => option.value)

  it('the Library row picks Type, then a Size whose options follow the Type', async () => {
    const { fastenerSpecs } = await import('./tables/fastener-specs.js')
    const ui = /** @type {any} */ (registry['hardware.bolt'].ui)
    expect(ui.choice.param).toBe('type')
    expect(ui.choice.label).toBe('Type')
    expect(ui.choice.options).toEqual([
      { value: 'socket', label: 'Socket cap' },
      { value: 'hex', label: 'Hex head' },
      { value: 'pan', label: 'Pan head' },
      { value: 'flat', label: 'Flat head' },
      { value: 'woodPan', label: 'Wood screw, pan head' },
      { value: 'woodFlat', label: 'Wood screw, flat head' },
    ])
    const [size] = ui.extraChoices
    expect(size.param).toBe('spec')
    expect(size.label).toBe('Size')
    // Static options are the default type's sizes, so a renderer that ignores `optionsFor`
    // still offers only real choices for the row as it opens.
    expect(values(size)).toEqual(Object.keys(fastenerSpecs.hex))
    expect(values({ options: size.optionsFor({ type: 'flat' }) })).toEqual(Object.keys(fastenerSpecs.flat))
    expect(values({ options: size.optionsFor({ type: 'woodPan' }) })).toEqual(Object.keys(fastenerSpecs.woodPan))
  })

  it('the default row really builds: hex m10, 20 mm, loose', async () => {
    const { evaluateOp } = await import('./index.js')
    expect(() => evaluateOp('hardware.bolt', registry['hardware.bolt'].ui?.defaults)).not.toThrow()
  })

  it('a new-shape record\'s schema is Type, Size, Length, Fit, with Size following Type and Fit following both', async () => {
    const { paramOptions } = await import('./registry.js')
    const { fastenerSpecs } = await import('./tables/fastener-specs.js')
    const schema = /** @type {any} */ (paramOptions('hardware.bolt', { type: 'flat', spec: 'm3', length: 10, fit: 'close' }))
    expect(Object.keys(schema)).toEqual(['type', 'spec', 'length', 'fit'])
    expect(schema.type.label).toBe('Type')
    expect(schema.spec.label).toBe('Size')
    expect(values(schema.type)).toEqual(['socket', 'hex', 'pan', 'flat', 'woodPan', 'woodFlat'])
    expect(values(schema.spec)).toEqual(Object.keys(fastenerSpecs.flat))
    expect(values(schema.fit)).toEqual(['tap', 'close', 'loose'])
    const wood = /** @type {any} */ (paramOptions('hardware.bolt', { type: 'woodFlat', spec: '#8', length: 25 }))
    expect(values(wood.fit)).toEqual(['clearance', 'hardwood', 'softwood'])
    const hex = /** @type {any} */ (paramOptions('hardware.bolt', { type: 'hex', spec: 'm10' }))
    expect(values(hex.fit)).toEqual(['tap', 'close', 'loose'])
  })

  it('a size with no fit data has no Fit field — hidden, never guessed', async () => {
    const { paramOptions } = await import('./registry.js')
    expect(Object.keys(paramOptions('hardware.bolt', { type: 'woodPan', spec: '#16', length: 30 }))).toEqual(['type', 'spec', 'length'])
  })

  it('a legacy record (no type) keeps today\'s schema, so a saved condition or binding on its spec still resolves', async () => {
    const { paramOptions } = await import('./registry.js')
    const { boltSpecs } = await import('./tables/bolt-specs.js')
    const schema = /** @type {any} */ (paramOptions('hardware.bolt', { spec: 'm10 hex', length: 20 }))
    expect(Object.keys(schema)).toEqual(['spec', 'length', 'fit'])
    expect(values(schema.spec)).toEqual(Object.keys(boltSpecs))
  })

  it('normalizedParams reads a legacy bolt in the new shape, and passes every other op through', async () => {
    const { normalizedParams } = await import('./registry.js')
    expect(normalizedParams('hardware.bolt', { spec: 'm2.5 socket', length: 8 })).toEqual({ type: 'socket', spec: 'm2.5', length: 8 })
    const nut = { spec: 'm4', fit: 'loose' }
    expect(normalizedParams('hardware.nut', nut)).toBe(nut)
  })

  it('a Type change keeps a Size the new Type offers, and falls back to its default where it does not', async () => {
    const { reconcileParamEdit } = await import('./registry.js')
    expect(reconcileParamEdit('hardware.bolt', { type: 'flat', spec: 'm3', length: 10, fit: 'loose' }, ['type'])).toEqual({
      type: 'flat', spec: 'm3', length: 10, fit: 'loose',
    })
    expect(reconcileParamEdit('hardware.bolt', { type: 'woodFlat', spec: 'm3', length: 10, fit: 'loose' }, ['type'])).toEqual({
      type: 'woodFlat', spec: '#8', length: 10, fit: 'softwood',
    })
  })

  it('a Type or Size change onto a size with no fit data drops the stale fit', async () => {
    const { reconcileParamEdit } = await import('./registry.js')
    expect(reconcileParamEdit('hardware.bolt', { type: 'woodPan', spec: '#16', length: 10, fit: 'softwood' }, ['spec'])).toEqual({
      type: 'woodPan', spec: '#16', length: 10,
    })
  })

  it('a value the edit names explicitly is never coerced — validation reports it instead', async () => {
    const { reconcileParamEdit } = await import('./registry.js')
    const params = { type: 'pan', spec: 'm10', length: 10, fit: 'loose' }
    expect(reconcileParamEdit('hardware.bolt', params, ['type', 'spec'])).toEqual(params)
  })
})

describe('group.setPartHidden — hidden by default (TODO/ui-093)', () => {
  const base = [
    { id: 'a', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 0] } },
    { id: 'b', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [30, 0, 0] } },
    { id: 'g', op: 'group.assemble', target: 'a', operands: ['b'], consumes: ['a', 'b'], params: { names: ['A', 'B'] } },
  ]

  it('hides B from names and bounds, then shows it again; the id of the body holds', () => {
    const { byId } = evaluate([
      ...base,
      { id: 'g-hide-1', op: 'group.setPartHidden', target: 'g', supersedes: 'g', params: { part: 'B', hidden: true } },
      { id: 'g-hide-2', op: 'group.setPartHidden', target: 'g-hide-1', supersedes: 'g-hide-1', params: { part: 'B', hidden: false } },
    ])
    const hidden = /** @type {any} */ (byId.get('g-hide-1'))
    expect(hidden.names).toEqual(['A'])
    const [min, max] = measurements.measureBoundingBox(combine(hidden))
    expect(max[0] - min[0]).toBeCloseTo(10, 6)
    const shown = /** @type {any} */ (byId.get('g-hide-2'))
    expect(shown.names).toEqual(['A', 'B'])
  })

  it('refuses a pieces address on its operand with the same reason group.removePart gives', () => {
    /** @param {string} op @param {Record<string, any>} params */
    const messageOf = (op, params) => {
      try {
        evaluate([...base, { id: 'x', op, target: { id: 'g', pieces: 'A' }, params }])
      } catch (error) {
        return /** @type {Error} */ (error).message
      }
      return ''
    }
    const removeMessage = messageOf('group.removePart', { part: 'B' })
    expect(removeMessage).not.toBe('')
    const hideMessage = messageOf('group.setPartHidden', { part: 'B', hidden: true })
    expect(hideMessage).toMatch(/names p/)
    expect(hideMessage).not.toMatch(/unknown op/)
  })

  it('an absent part leaves the value unchanged', () => {
    const { byId } = evaluate([
      ...base,
      { id: 'g-hide-1', op: 'group.setPartHidden', target: 'g', supersedes: 'g', params: { part: 'Gone', hidden: true } },
    ])
    expect(/** @type {any} */ (byId.get('g-hide-1')).names).toEqual(['A', 'B'])
  })
})

describe('primitive.cuboid — a corner radius along one axis (TODO/core-080)', () => {
  const { geometries } = modeling
  const AXES = /** @type {const} */ (['x', 'y', 'z'])
  /** Which world axis index each `roundAxis` runs along, and the two it rounds across. */
  const ALONG = { x: 0, y: 1, z: 2 }
  const ACROSS = { x: [1, 2], y: [2, 0], z: [0, 1] }

  /** @param {Record<string, any>} params @param {any} [policy] */
  const cube = (params, policy) => {
    const entry = getEntry('primitive.cuboid')
    return /** @type {Geom3} */ (/** @type {any} */ (entry.build)({ params, inputs: [], policy }))
  }
  /** @param {Geom3} solid */
  const polygonsOf = (solid) => geometries.geom3.toPolygons(solid).map((polygon) => polygon.vertices.map((v) => [...v]))

  it('roundRadius 0, or no key at all, is today\'s sharp cube polygon for polygon', () => {
    /** @type {[number, number, number]} */
    const size = [40, 20, 10]
    const today = polygonsOf(primitives.cuboid({ size, center: [1, 2, 3] }))
    expect(polygonsOf(cube({ size, center: [1, 2, 3] }))).toEqual(today)
    expect(polygonsOf(cube({ size, center: [1, 2, 3], roundRadius: 0 }))).toEqual(today)
    // An axis with no radius changes nothing either.
    expect(polygonsOf(cube({ size, center: [1, 2, 3], roundRadius: 0, roundAxis: 'x' }))).toEqual(today)
  })

  for (const axis of AXES) {
    it(`roundAxis '${axis}': the bounding box is exactly size, on the given centre`, () => {
      const size = [30, 20, 12]
      /** @type {[number, number, number]} */
      const center = [5, -7, 11]
      const [min, max] = boundsOf(cube({ size, center, roundRadius: 3, roundAxis: axis }))
      for (let i = 0; i < 3; i += 1) {
        expect(min[i]).toBeCloseTo(center[i] - size[i] / 2, 6)
        expect(max[i]).toBeCloseTo(center[i] + size[i] / 2, 6)
      }
    })

    it(`roundAxis '${axis}': the four edges along ${axis} are rounded, the others stay sharp`, () => {
      const size = [30, 20, 12]
      const solid = cube({ size, roundRadius: 3, roundAxis: axis })
      const vertices = geometries.geom3.toPolygons(solid).flatMap((polygon) => polygon.vertices)
      const [a, b] = ACROSS[axis]
      const along = ALONG[axis]
      const atExtreme = (/** @type {number[]} */ v, /** @type {number} */ i) => Math.abs(Math.abs(v[i]) - size[i] / 2) < 1e-6
      // No vertex sits on a corner of the cross-section: those corners are rounded off.
      expect(vertices.some((v) => atExtreme(v, a) && atExtreme(v, b))).toBe(false)
      // The edges across the axis are still sharp: an end face meets each side face.
      expect(vertices.some((v) => atExtreme(v, along) && atExtreme(v, a))).toBe(true)
      expect(vertices.some((v) => atExtreme(v, along) && atExtreme(v, b))).toBe(true)
    })

    it(`roundAxis '${axis}': volume is x·y·z − (4 − π)·r²·L, short by the chorded arcs only`, () => {
      const size = [30, 20, 12]
      const r = 3
      const segments = 32
      const L = size[ALONG[axis]]
      const volume = measurements.measureVolume(cube({ size, roundRadius: r, roundAxis: axis, segments }))
      const ideal = size[0] * size[1] * size[2] - (4 - Math.PI) * r * r * L
      // The four quarter-arcs together are one 32-gon inscribed in a radius-r circle, whose
      // area falls short of πr² by πr² − (n/2)·r²·sin(2π/n) (≈ 0.18 mm² at r 3), so the
      // solid is short by that times L and never more: the chords cut inside the true arc.
      const shortfall = (Math.PI - (segments / 2) * Math.sin((2 * Math.PI) / segments)) * r * r * L
      expect(volume).toBeLessThanOrEqual(ideal + 1e-6)
      expect(ideal - volume).toBeLessThanOrEqual(shortfall + 1e-6)
      expect(volume).toBeCloseTo(ideal - shortfall, 4)
    })

    it(`roundAxis '${axis}': the result is watertight (io-006's check)`, async () => {
      const { makeWatertight, openEdgesOf } = await import('./watertight.js')
      const solid = cube({ size: [30, 20, 12], roundRadius: 3, roundAxis: axis })
      expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    })
  }

  it('a radius of exactly half the shorter cross side is refused, not clamped', () => {
    expect(() => cube({ size: [20, 10, 30], roundRadius: 5 })).toThrow(
      /primitive\.cuboid: roundRadius must be smaller than half the shortest side \(5 mm\), got 5/
    )
    expect(() => cube({ size: [20, 10, 30], roundRadius: 4.99 })).not.toThrow()
  })

  it('only the two sides across the axis bound the radius', () => {
    // A 50 × 50 × 0.7 plate takes r 8 about Z: the 0.7 mm side runs along the rounded edges.
    expect(() => cube({ size: [50, 50, 0.7], roundRadius: 8 })).not.toThrow()
    // The same 10 mm side refuses r 5 when it is across the axis and allows it when along.
    expect(() => cube({ size: [10, 40, 40], roundRadius: 5, roundAxis: 'z' })).toThrow(/roundRadius/)
    expect(() => cube({ size: [10, 40, 40], roundRadius: 5, roundAxis: 'x' })).not.toThrow()
    expect(() => cube({ size: [10, 40, 40], roundRadius: 5, roundAxis: 'y' })).toThrow(/\(5 mm\)/)
  })

  it('a negative radius and an unknown axis are refused by name', () => {
    expect(() => cube({ size: [20, 20, 20], roundRadius: -1 })).toThrow(/primitive\.cuboid: roundRadius/)
    expect(() => cube({ size: [20, 20, 20], roundRadius: 2, roundAxis: 'w' })).toThrow(
      /primitive\.cuboid: roundAxis must be one of 'x', 'y', 'z', got "w"/
    )
  })

  it('takes a rim fillet on a face across its rounded axis, and stays watertight (io-006)', async () => {
    const { makeWatertight, openEdgesOf } = await import('./watertight.js')
    const { byId } = evaluate([
      { id: 'cube', op: 'primitive.cuboid', params: { size: [38, 25, 20], roundRadius: 2 } },
      { id: 'it', op: 'modify.filletRim', params: { radius: 1.5, orientation: 'z+' }, target: 'cube' },
    ])
    const solid = /** @type {Geom3} */ (byId.get('it'))
    const [min, max] = boundsOf(solid)
    expect(max[2] - min[2]).toBeCloseTo(20, 6)
    expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    // Material came off the top rim.
    expect(measurements.measureVolume(solid)).toBeLessThan(measurements.measureVolume(cube({ size: [38, 25, 20], roundRadius: 2 })))
  })

  it('the corner count follows the design resolution, as profile.roundedRectangle does', async () => {
    const { policyFor, segmentsFor } = await import('./tessellation.js')
    const size = [90, 90, 25]
    const r = 15
    for (const preset of ['legacy', 'draft', 'normal', 'print']) {
      const policy = policyFor(preset)
      const segments = segmentsFor(r, policy)
      expect(segments % 4, preset).toBe(0)
      expect(polygonsOf(cube({ size, roundRadius: r }, policy)), preset).toEqual(
        polygonsOf(cube({ size, roundRadius: r, segments }))
      )
    }
    // A finer resolution really is finer at r 15, so the policy is being read, not ignored.
    expect(segmentsFor(r, policyFor('print'))).toBeGreaterThan(segmentsFor(r, policyFor('draft')))
  })
})

describe('boolean.* params.keepParts — a boolean on part of a group keeps the rest (TODO/FIND-ai-041 gap 1)', () => {
  // A (x −1…1) and B (x 4…6) grouped; C (x 5…7) overlaps only B, by 1 mm in x.
  const base = [
    { id: 'a', op: 'primitive.cuboid', params: { size: [2, 2, 2] } },
    { id: 'b', op: 'primitive.cuboid', params: { size: [2, 2, 2], center: [5, 0, 0] } },
    { id: 'c', op: 'primitive.cuboid', params: { size: [2, 2, 2], center: [6, 0, 0] } },
    { id: 'g', op: 'group.assemble', target: 'a', operands: ['b'], params: { names: ['A', 'B'] } },
  ]

  /**
   * @param {Record<string, any>} cut
   * @returns {any}
   */
  function valueOf(cut) {
    return evaluate([...base, { id: 'r', op: 'boolean.subtract', ...cut }]).byId.get('r')
  }

  it('without the flag, a pieces base still folds to the flat cut it always did', () => {
    const value = valueOf({ target: { id: 'g', pieces: 'B' }, operands: ['c'] })
    expect(isGroup(value)).toBe(false)
    expect(measurements.measureVolume(value)).toBeCloseTo(4, 6)
  })

  it('with the flag, only the named part is cut and the others, names and holes stay', () => {
    const value = valueOf({ target: { id: 'g', pieces: 'B' }, operands: ['c'], params: { keepParts: true } })
    expect(isGroup(value)).toBe(true)
    expect(value.names).toEqual(['A', 'B'])
    expect(measurements.measureVolume(value.parts.A)).toBeCloseTo(8, 6)
    expect(measurements.measureVolume(value.parts.B)).toBeCloseTo(4, 6)
  })

  it('refuses the flag on a base that names no parts, a non-boolean flag, and a union naming two parts', () => {
    expect(() => valueOf({ target: 'g', operands: ['c'], params: { keepParts: true } })).toThrow(/keepParts needs a first operand that names parts/)
    expect(() => valueOf({ target: { id: 'g', pieces: 'B' }, operands: ['c'], params: { keepParts: 'yes' } })).toThrow(/keepParts must be true or false/)
    expect(() =>
      evaluate([...base, { id: 'r', op: 'boolean.union', target: { id: 'g', pieces: 'A,B' }, operands: ['c'], params: { keepParts: true } }])
    ).toThrow(/name one part/)
  })
})

describe('an explicit segments count is bounded (TODO/core-128)', () => {
  const cube = () => primitives.cuboid({ size: [20, 20, 20] })
  /** @type {[string, Record<string, any>, (() => any[])?][]} */
  const cases = [
    ['primitive.cuboid', { size: [20, 20, 20], roundRadius: 2 }],
    ['primitive.cylinder', { diameter: 10, height: 5 }],
    ['primitive.cone', { diameter: 10, height: 5 }],
    ['primitive.tube', { diameter: 10, innerDiameter: 6, height: 5 }],
    ['primitive.sphere', { diameter: 10 }],
    ['profile.roundedRectangle', { size: [20, 20], roundRadius: 2 }],
    ['profile.circle', { diameter: 10 }],
    ['modify.filletRim', { radius: 2 }, () => [cube()]],
  ]

  describe.each(cases)('%s', (op, params, inputs = () => []) => {
    const run = (/** @type {unknown} */ segments) =>
      build(op, { params: { ...params, segments }, inputs: inputs() })

    it('refuses a count that is not a whole number from 4 to 256', () => {
      // 257 goes first: were the ceiling missing, the loop would stop there, before 1e9.
      for (const bad of [257, 1e9, Number.NaN, Number.POSITIVE_INFINITY, 16.5, -8, 3, '32']) {
        expect(() => run(bad), String(bad)).toThrow(`${op}: segments must be a whole number from 4 to 256`)
      }
    })

    it('accepts 4, 256 and no count at all', () => {
      for (const good of [4, 256, undefined]) expect(() => run(good), String(good)).not.toThrow()
    })
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A functional port of `jscad-utils`' `Group` concept onto JSCAD V3.
 *
 * ## Why this file exists
 *
 * JSCAD V3 removed the `CSG`/`CAG` prototype chain entirely (`Initial design.md` §5):
 * there is no object to hang `.snap()`/`.align()` off, because `transforms.translate`
 * takes its geometry as the *last* argument and returns a new value rather than
 * mutating a `this`. `jscad-utils`' `Group` — a named dictionary of solids with
 * chainable, mutating methods — therefore has no upstream equivalent to wrap. What it
 * actually provided is generic bounding-box/axis arithmetic that does not depend on
 * JSCAD's version at all; only the calling convention did. That arithmetic is ported
 * here, verbatim in behaviour, as pure functions over plain values.
 *
 * ## jscad-object-api: health-checked, not adopted (TODO/core-001 step 1)
 *
 * `jscad-object-api@3.0.6` (`jscad-community/jscad-object-api`, last pushed
 * 2026-05-01) restores a *chained* calling style over `@jscad/modeling`. It was
 * rejected for three reasons, in order of weight:
 *
 *   1. **It solves the wrong problem.** Its surface is chained wrappers around
 *      primitives, transforms and booleans — the very calls this kernel already makes
 *      directly. It has no `Group`, no named-part dictionary, no `snap`/`align`/
 *      `combine`/`pick`, which is the entire capability that had to be rebuilt. Under
 *      the task's own "only hand-port whatever it doesn't already cover" test, it
 *      covers none of it.
 *   2. **Chaining is actively unwanted here.** `Initial design.md` §4 wants recipes
 *      that emit plain-JSON op records, and `CLAUDE.md` wants a framework-free,
 *      immutable core. Re-introducing a mutable-looking `this` chain would work
 *      against both.
 *   3. **Adoption/health signal is poor**: 1 star, 1 open issue, effectively a
 *      single-maintainer project, against a load-bearing dependency.
 *
 * The five functions below came to roughly 200 lines of arithmetic with no
 * dependencies beyond `@jscad/modeling` itself, which is a smaller liability than the
 * dependency would have been. This note is the record of that decision; a full
 * `docs/decisions/` write-up is out of scope for the spike.
 *
 * ## Conventions
 *
 * All lengths are millimetres, Z-up, per `CLAUDE.md`. Every function returns a new
 * value; nothing here mutates its arguments. `Geom3` values from `@jscad/modeling`
 * are themselves immutable, so groups share geometry rather than cloning it — the V1
 * `pick()`/`clone()` `CSG.fromPolygons(part.toPolygons())` deep copy exists only
 * because V1 geometry was mutable, and has no purpose in V3.
 *
 * @module core/kernel/group
 */

import modeling from '@jscad/modeling'

import { assertRecordColor } from './colors.js'
import { intersect, subtract } from './retessellate.js'
import { UserFacingError } from '../userError.js'

// `@jscad/modeling@2.x` is CommonJS. A bundler resolves its named exports, but raw
// Node ESM does not — and `CLAUDE.md` requires `src/core/` to be testable in plain
// Node. Destructuring the default export works under both.
const { booleans, measurements, primitives, transforms } = modeling
const { geom3 } = modeling.geometries

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Vec3Mm A millimetre vector, Z-up. */
/** @typedef {[Vec3Mm, Vec3Mm]} BoundsMm `[min, max]` corners in millimetres. */

/**
 * A named dictionary of solids, the V3 equivalent of `jscad-utils`' `Group`.
 *
 * `names` is the ordered subset of `parts` that a default `combine()` unions —
 * a part present in `parts` but absent from `names` is "hidden": still addressable
 * by name (for snapping, or for a later explicit `combine('tap')`) but not part of
 * the solid the group renders as.
 *
 * @typedef {object} Group
 * @property {string} name Label used in error messages.
 * @property {readonly string[]} names Ordered visible part names.
 * @property {Readonly<Record<string, Geom3>>} parts All parts, visible and hidden.
 * @property {readonly Geom3[]} holes Solids subtracted by `combine` unless `noholes`.
 * @property {Readonly<Record<string, PartColor>>} colors Colour per part name, for the
 *   parts that have one (TODO/core-026). An uncoloured part is simply absent. Every
 *   function here that rebuilds a group carries this map, so a moved or resized washer
 *   is still gray.
 * @property {Readonly<Record<string, PartMeta>>} [meta] What a part *is* beyond its shape
 *   (`TODO/core-075`): a split's key part, or the bought hardware a piece needs. Present only
 *   when some part has an entry, so a group built before it existed is unchanged. Derived by
 *   the op that made the part at fold time — never stored in the project file.
 * @property {true} [separateParts] The visible parts are an **assembly that never
 *   interpenetrates** (`TODO/FIND-core-088`): a gear pair's two gears, a planetary set's nine
 *   parts, printed as separate pieces. An export writes each part as its own shell instead of
 *   unioning them: the union left open edges, and fused gears that touch at zero backlash. Only a recipe sets it, through the registry entry's
 *   `separateParts` and {@link markSeparateParts}; nothing infers it from geometry. It survives
 *   what cannot make two parts overlap (a move, turn or mirror of the whole body, hiding,
 *   removing, renaming or picking parts) and every other rebuild drops it, falling back to the
 *   union, though a merge, a new part or a hole keeps the parts' clearance as `clearSets`
 *   (`TODO/FIND-core-089`). Derived at fold time like `meta`, never stored in the project file.
 * @property {readonly (readonly string[])[]} [clearSets] Sets of part names, each built clear of
 *   the others in its set (`TODO/FIND-core-089`): what a `separateParts` assembly leaves behind once
 *   it is merged with other bodies, given a new part or a hole, so an export can still write those
 *   parts as separate shells ({@link exportSolidsOf}). Two sets, or a part in none, say nothing
 *   about each other. Every set has two names or more. Present only when there is one, carried by
 *   the same rebuilds as `separateParts` (renamed and filtered with the parts), and by
 *   {@link mergeInto}, {@link add} and {@link addHole}, which turn that mark into a set. Derived at
 *   fold time, never stored in the project file. See {@link clearSetsOf}.
 */

/**
 * One part's role in a split joint (`TODO/core-075`). Plain data, so it crosses the worker
 * boundary (`transport.js`) as-is.
 *
 * - `role: 'key'` — a separate part that joins two pieces and is printed on its own: its
 *   `kind`, a `shape` id equal for keys that can share one file, a `label`, its `sizeMm`, the
 *   outward normal of the face it prints on (`bedNormal`, in the part's frame as built — a
 *   later rotation makes it stale, so `printPrep.js`'s `layFlat` checks it before trusting
 *   it), the two pieces it `joins`, and the `axis` they go together along.
 * - `role: 'piece'` — a piece that needs bought `hardware` (steel pins, filament, magnets).
 *
 * @typedef {object} PartMeta
 * @property {'key' | 'piece'} role
 * @property {string} [kind]
 * @property {string} [shape]
 * @property {string} [label]
 * @property {number} [sizeMm]
 * @property {number} [thicknessMm] A tenon's thickness across its width (`TODO/core-075` stage 3).
 * @property {Vec3Mm} [bedNormal]
 * @property {Vec3Mm} [insert] The direction a key moves to seat (`TODO/core-075`: a butterfly key
 *   is pressed in from outside, square to the surface it sits on); absent for a key that goes
 *   in along the cut axis with the pieces.
 * @property {[string, string]} [joins]
 * @property {'x' | 'y' | 'z'} [axis]
 * @property {readonly HardwareItem[]} [hardware]
 * @property {import('./recipes/joint.profiles.js').SeamInfo & { joins: [string, string], axis: 'x' | 'y' | 'z' }} [seam]
 *   On piece A of a seam-profile split (`TODO/core-075` stage 4): which profile, its sizes, and the
 *   axis B goes on along — what `assembly.txt` tells a person.
 */

/**
 * Something to buy to assemble a split (`TODO/core-075`).
 *
 * @typedef {object} HardwareItem
 * @property {'dowel' | 'magnet'} item A bought dowel, or a disc magnet (stage 3).
 * @property {'steel' | 'filament'} [stock] A dowel's.
 * @property {number} diameterMm
 * @property {number} [lengthMm] A dowel's.
 * @property {number} [thicknessMm] A magnet's.
 * @property {number} count
 * @property {string} label e.g. `steel dowel pin Ø4 × 10 mm`, `magnets 6 × 3 mm`.
 * @property {[string, string]} joins
 * @property {'x' | 'y' | 'z'} axis
 */

/**
 * `{ meta }` when the map has an entry, `{}` otherwise — so a group with no metadata keeps
 * exactly the shape it always had (`TODO/core-075`'s byte-identical fold).
 *
 * @param {Readonly<Record<string, PartMeta>> | undefined} meta
 * @returns {{ meta?: Readonly<Record<string, PartMeta>> }}
 */
function metaField(meta) {
  return meta !== undefined && Object.keys(meta).length > 0 ? { meta: Object.freeze({ ...meta }) } : {}
}

/**
 * `{ separateParts: true }` when `group` carries the mark (`TODO/FIND-core-088`), `{}` otherwise:
 * spread by the rebuilds that keep it, so an unmarked group keeps exactly the shape it had.
 *
 * @param {{ separateParts?: true }} group
 * @returns {{ separateParts?: true }}
 */
function separateField(group) {
  return group.separateParts === true ? { separateParts: true } : {}
}

/**
 * `{ clearSets }` from these sets, renamed by `rename` and filtered by `keep` (`TODO/FIND-core-089`),
 * with any set left with fewer than two names dropped; `{}` when none remain, so a group without
 * one keeps exactly the shape it had.
 *
 * @param {readonly (readonly string[])[] | undefined} sets
 * @param {(name: string) => boolean} [keep]
 * @param {(name: string) => string} [rename]
 * @returns {{ clearSets?: readonly (readonly string[])[] }}
 */
function clearSetsField(sets, keep = () => true, rename = (name) => name) {
  if (sets === undefined || sets.length === 0) return {}
  const kept = sets.map((set) => set.filter(keep).map(rename)).filter((set) => set.length >= 2)
  return kept.length > 0 ? { clearSets: Object.freeze(kept.map((set) => Object.freeze(set))) } : {}
}

/**
 * The metadata map without some part names.
 *
 * @param {Readonly<Record<string, PartMeta>> | undefined} meta
 * @param {(name: string) => boolean} keep
 * @returns {Record<string, PartMeta>}
 */
function filterMeta(meta, keep) {
  /** @type {Record<string, PartMeta>} */
  const out = {}
  for (const [name, entry] of Object.entries(meta ?? {})) if (keep(name)) out[name] = entry
  return out
}

/**
 * One part's colour: `0xRRGGBB` and an alpha in `(0, 1]`, always materialised (1 when
 * the record left it out) so a consumer never has to default it. See `./colors.js`.
 *
 * @typedef {object} PartColor
 * @property {number} color
 * @property {number} alpha
 */

/** @type {Readonly<Record<string, PartColor>>} */
const NO_COLORS = Object.freeze({})

/**
 * `[withObjectBoundIndex, moveObjectBoundIndex]` per snap orientation, ported
 * verbatim from `jscad-utils`' `util.flushSide`. `0` is a bounding box's min corner,
 * `1` its max corner, and `-1` means "use the reference solid's centroid instead".
 *
 * @type {Readonly<Record<string, readonly [number, number]>>}
 */
export const SNAP_SIDES = Object.freeze({
  'above-outside': [1, 0],
  'above-inside': [1, 1],
  'below-outside': [0, 1],
  'below-inside': [0, 0],
  'outside+': [0, 1],
  'outside-': [1, 0],
  'inside+': [1, 1],
  'inside-': [0, 0],
  'center+': [-1, 1],
  'center-': [-1, 0],
})

/** @type {Readonly<Record<string, 0 | 1 | 2>>} */
const AXIS_INDEX = Object.freeze({ x: 0, y: 1, z: 2 })

/**
 * Build a `[x, y, z]` millimetre vector by evaluating `valueFor` on the named axes
 * only, leaving the others at zero. Ported from `jscad-utils`' `util.axisApply`.
 *
 * @param {string} axes One or more of `'x'`, `'y'`, `'z'`, e.g. `'z'` or `'xy'`.
 * @param {(index: number, axis: string) => number} valueFor Called per named axis.
 * @returns {Vec3Mm}
 */
export function axisApply(axes, valueFor) {
  /** @type {Vec3Mm} */
  const result = [0, 0, 0]
  for (const axis of axes.split('')) {
    const index = AXIS_INDEX[axis]
    if (index === undefined) throw new Error(`unknown axis ${axis} in axes "${axes}"`)
    result[index] = valueFor(index, axis)
  }
  return result
}

/**
 * Bounding box of a solid or group, in millimetres.
 *
 * A hole-free group is measured **part by part, never unioned** (`TODO/core-029`). The
 * box around a union of solids is the box around their boxes, so the union — the
 * expensive half of `combine()`, and until `core-029` the largest piece of kernel work
 * the main thread did on every mutation, because every body summary, snap target and
 * marquee test called this — bought nothing here. Measured against the real union on
 * every library composite: equal to within 7e-15 mm, at ~0.01 ms instead of 1-8 ms
 * each (`measure.spec.js` holds it to 1e-9).
 *
 * The parts measured are the ones `combine()` would have unioned — the visible
 * `names`, so a hidden tap clearance never widens the box — and an empty part (no
 * polygons) is skipped, as the union would contribute nothing for it. A group carrying
 * **holes** still goes through the exact `combine()`: a subtraction can shrink the box,
 * and only doing it says by how much. Nothing in the app builds such a group today.
 *
 * @param {Geom3 | Group} value
 * @returns {BoundsMm}
 */
export function boundsOf(value) {
  if (isGroup(value) && value.holes.length === 0 && value.names.length > 0) {
    /** @type {Vec3Mm} */
    const min = [Infinity, Infinity, Infinity]
    /** @type {Vec3Mm} */
    const max = [-Infinity, -Infinity, -Infinity]
    let measured = 0
    for (const name of resolvePieces(value)) {
      const part = value.parts[name]
      if (part.polygons.length === 0) continue
      const [partMin, partMax] = measurements.measureBoundingBox(part)
      for (let axis = 0; axis < 3; axis += 1) {
        if (partMin[axis] < min[axis]) min[axis] = partMin[axis]
        if (partMax[axis] > max[axis]) max[axis] = partMax[axis]
      }
      measured += 1
    }
    // `+ 0` turns a `-0` into `0`: a part's own box can report `-0` where the union's
    // reported `0`, and a signed zero would otherwise leak into the vectors recipes and
    // drops bake into records (`library.spec.js`'s drop translate caught exactly that).
    if (measured > 0) {
      return [
        [min[0] + 0, min[1] + 0, min[2] + 0],
        [max[0] + 0, max[1] + 0, max[2] + 0],
      ]
    }
    // Every visible part is empty: fall through, so the answer is whatever an empty
    // union measures — the same as it always was.
  }
  const [min, max] = measurements.measureBoundingBox(toGeom3(value))
  return [
    [min[0], min[1], min[2]],
    [max[0], max[1], max[2]],
  ]
}

/**
 * The centre of a solid's or group's {@link boundsOf} box, in millimetres — where a body
 * "is" for the gizmo, the Inspector's Position fields, and a turn about the body's own
 * centre (`TODO/core-118`'s `pivot: 'body'`). One function, so the centre a turn is
 * committed with and the centre it is evaluated about can never be measured differently.
 *
 * @param {Geom3 | Group} value
 * @returns {Vec3Mm}
 */
export function boxCenterOf(value) {
  const [min, max] = boundsOf(value)
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
}

/**
 * Volume of a solid or group, in cubic millimetres.
 *
 * Added by `TODO/ui-027`: `modify.filletRim`/`chamferRim` deliberately leave a
 * solid's axis-aligned bounding box unchanged (`fillet.js`'s own module doc —
 * "the face keeps its position... material is removed from the rim only",
 * confirmed by `fillet.spec.js`'s own "leaves the bounding box alone" case),
 * so `boundsOf` above cannot tell a rim operation's UI spec whether anything
 * actually happened. Volume can: rim material is genuinely removed (fillet)
 * or replaced with less material (chamfer), so it strictly decreases either
 * way — the real, kernel-test-backed signal to check instead of a bounding
 * box that is invariant by design.
 *
 * @param {Geom3 | Group} value
 * @returns {number}
 */
export function volumeOf(value) {
  return measurements.measureVolume(toGeom3(value))
}

/** Degrees to radians. The single conversion point in this module. */
const DEG = Math.PI / 180

/**
 * Bounding box of a solid **in its own local, unrotated frame** (`TODO/ui-023`).
 *
 * {@link boundsOf} measures the world-axis-aligned box — the solid's shadow on
 * the main grid. For an unrotated body that *is* its real size, but the moment a
 * `transform.rotate` record is applied the two part company: a cylinder tilted
 * 30° about X fits inside a box that is bigger on two axes than the cylinder is,
 * and neither of those numbers is its diameter or its length. Dimension lines
 * exist so a user can read a part's size off the screen, so they need this
 * measurement, not that one.
 *
 * ## How the local frame is recovered
 *
 * A rotated solid's polygons carry no memory of the angle that produced them
 * (see `src/core/transform.js`), so the angle rides along on the record and
 * arrives here as `rotationDeg`. Applying its **inverse** un-turns the solid back
 * onto its own axes, and the box of *that* is the part's real size.
 *
 * The inverse has to match `src/core/kernel/registry.js`'s `transform.rotate`
 * exactly. That op calls `@jscad/modeling`'s `transforms.rotate`, which is
 * active, intrinsic Tait-Bryan in **z-y-x** order — `R = Rz(z)·Ry(y)·Rx(x)` — so
 * the inverse is `Rx(-x)·Ry(-y)·Rz(-z)`, applied in that order, which is the
 * three sequential calls below rather than one negated triple. A single
 * `rotate([-x,-y,-z])` would be `Rz(-z)·Ry(-y)·Rx(-x)`, a *different* rotation.
 *
 * ## Why the pivot matters, and why its exact choice does not
 *
 * The un-turn happens about `pivotMm`, not the world origin: rotating a body
 * sitting 300 mm out about the origin would fling it across the scene, and while
 * that would not change the *size* of the resulting box, it would put it
 * somewhere unrelated to the solid and cost precision on the way. The returned
 * box is therefore in a frame anchored at `pivotMm`, and a caller maps a local
 * point back with `pivot + R·(local − pivot)`. Because that is the exact inverse
 * of what happens here, *any* consistently-used pivot is correct — which matters,
 * because a body's world-AABB centre moves when an asymmetric solid (a cone) is
 * turned, so the pivot used here is not in general the same point the original
 * `transform.rotate` record turned about.
 *
 * ## `rotationDeg` is a faithful description of the solid (`TODO/core-004`)
 *
 * This un-turn is only ever as good as the rotation handed to it, so it is worth
 * saying what that value now guarantees. `rotationDeg` used to be a carried
 * **sum** of the deltas applied to the body while the geometry was their
 * **composition**, and rotations do not commute — so the two agreed only for a
 * history of single-axis turns and for one applied X-then-Y-then-Z. An
 * out-of-order mixed history (a Z turn, then an X turn) drifted, and the box
 * below came back larger than the part: a ⌀40 × 50 cylinder turned 45° about Y
 * and then 45° about X measured 46.82 / 51.05 / 59.42, not one of which is a
 * dimension of the cylinder.
 *
 * `src/core/transform.js` now composes rather than adds, so the carried triple is
 * the orientation the solid is genuinely in, for any history, and the inverse
 * taken here is the true inverse. Nothing in this function changed — it was
 * always the exact inverse of `R(rotationDeg)`; what changed is that
 * `rotationDeg` is now worth inverting.
 *
 * @param {Geom3 | Group} value
 * @param {readonly number[]} [rotationDeg] Absolute rotation currently applied,
 *   per axis. Zero (or absent) short-circuits to {@link boundsOf}.
 * @param {readonly number[]} [pivotMm] Point to un-turn about; defaults to the
 *   solid's own bounding-box centre.
 * @returns {BoundsMm} `[min, max]` in the local frame anchored at `pivotMm`.
 */
export function localBoundsOf(value, rotationDeg, pivotMm) {
  const x = rotationDeg?.[0] ?? 0
  const y = rotationDeg?.[1] ?? 0
  const z = rotationDeg?.[2] ?? 0
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw new Error(`localBoundsOf: rotation must be three finite degree values, got ${JSON.stringify(rotationDeg)}`)
  }
  // An unrotated body's local box *is* its world box, bit for bit — worth
  // short-circuiting both for the cost and so nothing drifts by a float epsilon
  // in the overwhelmingly common case. `boundsOf` measures a hole-free group's visible
  // parts without a union (TODO/io-024: a 29-part 3MF took 0.5 s to union on every selection).
  if (x === 0 && y === 0 && z === 0) return boundsOf(value)

  const pivot = pivotMm ?? centroidOf(value)
  /** @param {Geom3} solid @returns {BoundsMm} */
  const unturned = (solid) => {
    let turned = transforms.translate(/** @type {Vec3Mm} */ ([-pivot[0], -pivot[1], -pivot[2]]), solid)
    if (z !== 0) turned = transforms.rotate([0, 0, -z * DEG], turned)
    if (y !== 0) turned = transforms.rotate([0, -y * DEG, 0], turned)
    if (x !== 0) turned = transforms.rotate([-x * DEG, 0, 0], turned)
    return boundsOf(transforms.translate(/** @type {Vec3Mm} */ ([pivot[0], pivot[1], pivot[2]]), turned))
  }
  // A hole-free group: the box of a union is the union of its parts' boxes, so un-turn each
  // visible part on its own (TODO/io-024). A group with holes still needs the real solid.
  if (isGroup(value) && value.holes.length === 0 && value.names.length > 0) {
    const solids = resolvePieces(value)
      .map((name) => value.parts[name])
      .filter((part) => part.polygons.length > 0)
    if (solids.length > 0) {
      /** @type {Vec3Mm} */
      const min = [Infinity, Infinity, Infinity]
      /** @type {Vec3Mm} */
      const max = [-Infinity, -Infinity, -Infinity]
      for (const solid of solids) {
        const [partMin, partMax] = unturned(solid)
        for (let axis = 0; axis < 3; axis += 1) {
          if (partMin[axis] < min[axis]) min[axis] = partMin[axis]
          if (partMax[axis] > max[axis]) max[axis] = partMax[axis]
        }
      }
      return [
        [min[0] + 0, min[1] + 0, min[2] + 0],
        [max[0] + 0, max[1] + 0, max[2] + 0],
      ]
    }
  }
  return unturned(toGeom3(value))
}

/**
 * Overall size of a solid or group, in millimetres.
 *
 * @param {Geom3 | Group} value
 * @returns {Vec3Mm}
 */
export function sizeOf(value) {
  const [min, max] = boundsOf(value)
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
}

/**
 * Bounding-box centre of a solid or group, in millimetres. Named `centroidOf` to
 * match `jscad-utils`' `util.centroid`, which was likewise the box centre and not the
 * centre of mass.
 *
 * @param {Geom3 | Group} value
 * @returns {Vec3Mm}
 */
export function centroidOf(value) {
  const [min, max] = boundsOf(value)
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
}

/**
 * Millimetre translation that places `moving` against `reference` on the named axes.
 * The V3 port of `jscad-utils`' `util.calcSnap`; `snap()` below is this plus the
 * translate. Recipes call this directly to resolve a concrete vector they then bake
 * into a `transform.translate` op record (`Initial design.md` §4).
 *
 * @param {Geom3 | Group} moving Solid being moved.
 * @param {Geom3 | Group} reference Solid being moved against.
 * @param {string} axes Axes to snap on, e.g. `'z'`.
 * @param {string} orientation A key of {@link SNAP_SIDES}, e.g. `'outside-'`.
 * @param {number} [deltaMm] Extra offset applied to each snapped axis.
 * @returns {Vec3Mm}
 */
export function calcSnap(moving, reference, axes, orientation, deltaMm) {
  const side = SNAP_SIDES[orientation]
  if (!side) {
    throw new Error(
      `calcSnap: unknown orientation "${orientation}", expected one of ` +
        Object.keys(SNAP_SIDES).join('|')
    )
  }
  const movingBounds = boundsOf(moving)
  const referenceBounds = boundsOf(reference)
  const referenceCentroid = centroidOf(reference)
  const [referenceSide, movingSide] = side

  return axisApply(axes, (index) => {
    const from =
      referenceSide === -1 ? referenceCentroid[index] : referenceBounds[referenceSide][index]
    return from - movingBounds[movingSide][index] + (deltaMm ?? 0)
  })
}

/**
 * Millimetre translation that centres `moving` on `reference` along the named axes.
 * The V3 port of `jscad-utils`' `util.calcCenterWith`.
 *
 * @param {Geom3 | Group} moving
 * @param {string} axes
 * @param {Geom3 | Group} reference
 * @param {number | Vec3Mm} [delta] A scalar is added on the **named axes only** (TODO/core-117,
 *   a deliberate departure from `jscad-utils`, which added it to all three, so a one-axis
 *   align with an offset slid the body along the other two). A vector is added per axis as given.
 * @returns {Vec3Mm}
 */
export function calcCenterWith(moving, axes, reference, delta) {
  const movingCentroid = centroidOf(moving)
  const referenceCentroid = centroidOf(reference)
  const offset = axisApply(axes, (index) => referenceCentroid[index] - movingCentroid[index])
  if (delta === undefined) return offset
  if (Array.isArray(delta)) {
    return /** @type {Vec3Mm} */ (offset.map((value, index) => value + delta[index]))
  }
  const named = axes
  return /** @type {Vec3Mm} */ (
    offset.map((value, index) => (named.includes('xyz'[index]) ? value + delta : value))
  )
}

/**
 * An empty group.
 *
 * @param {string} [name] Label used in error messages.
 * @returns {Group}
 */
export function createGroup(name = '') {
  return Object.freeze({
    name,
    names: Object.freeze([]),
    parts: Object.freeze({}),
    holes: Object.freeze([]),
    colors: NO_COLORS,
  })
}

/**
 * True when `value` is a {@link Group} rather than a bare solid.
 *
 * @param {unknown} value
 * @returns {value is Group}
 */
export function isGroup(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray(/** @type {Group} */ (value).names) &&
    typeof (/** @type {Group} */ (value).parts) === 'object'
  )
}

/**
 * Part names present in the group but absent from its visible `names` — every
 * "hidden" part (a bolt's `tap`/`tap-*`, a washer's `clearance`), in the group's own
 * `parts` insertion order (`TODO/ui-047`).
 *
 * The one definition of "hidden" for a UI to read: `src/stores/document.js`'s
 * `summarizeBody` (the Objects list's `hiddenPartNames`) and `src/core/inspector.js`'s
 * `describeBody` (the Inspector's **Hidden parts** section) both call this rather than
 * each re-deriving the same `parts` name filter, so the two surfaces can never disagree
 * about which parts of a body are hidden.
 *
 * @param {Group} group
 * @returns {readonly string[]}
 */
export function hiddenNamesOf(group) {
  return Object.keys(group.parts).filter((name) => !group.names.includes(name))
}

/**
 * One part's metadata (`TODO/core-075`), or `undefined` for a solid, an unknown part or a
 * part with none. The sibling of {@link hiddenNamesOf}: the one place a UI or an export asks
 * what a part is.
 *
 * @param {unknown} value
 * @param {string} partName
 * @returns {PartMeta | undefined}
 */
export function partMetaOf(value, partName) {
  if (!isGroup(value)) return undefined
  const meta = value.meta
  return meta !== undefined && Object.hasOwn(meta, partName) ? meta[partName] : undefined
}

/**
 * The visible parts that are a split's key parts, in group order (`TODO/core-075`).
 *
 * @param {unknown} value
 * @returns {string[]}
 */
export function keyNamesOf(value) {
  if (!isGroup(value)) return []
  return value.names.filter((name) => partMetaOf(value, name)?.role === 'key')
}

/**
 * Every bought item a body's parts need, in part order (`TODO/core-075`): what the Bill of
 * Materials and Print pieces' `assembly.txt` list.
 *
 * @param {unknown} value
 * @returns {HardwareItem[]}
 */
export function hardwareOf(value) {
  if (!isGroup(value) || value.meta === undefined) return []
  return Object.keys(value.parts).flatMap((name) => [...(partMetaOf(value, name)?.hardware ?? [])])
}

/**
 * Whether a body's geometry can be addressed part-by-part: a {@link Group} with at least
 * one **named** (visible) part and no holes.
 *
 * This is the one place that condition lives. The renderer draws such a body as one mesh
 * per part (`createBodyObject`), which is what makes a viewport second click able to drill
 * to a part; the document summary lists such a body's parts for the Objects list
 * (`TODO/ui-042`). A group with holes is drawn as one combined mesh — a per-part mesh would
 * render straight through them — and a group with only hidden parts cannot be drawn
 * part-by-part at all, so neither offers a part to point at.
 *
 * @param {unknown} value
 * @returns {value is Group}
 */
export function hasNamedParts(value) {
  return isGroup(value) && value.names.length > 0 && value.holes.length === 0
}

/**
 * The same group marked as an assembly whose parts never interpenetrate (`TODO/FIND-core-088`,
 * {@link Group}'s `separateParts`). The fold calls this on a composite whose registry entry
 * declares it; a recipe's author is the one who knows its parts are built clear of each other
 * (the gear recipes prove it with an interference sweep). The parts object is shared, so a
 * lazily combined part stays lazy.
 *
 * @param {Group} group
 * @returns {Group}
 */
export function markSeparateParts(group) {
  return Object.freeze({
    name: group.name,
    names: group.names,
    parts: group.parts,
    holes: group.holes,
    colors: group.colors ?? NO_COLORS,
    ...metaField(group.meta),
    separateParts: true,
  })
}

/**
 * Whether an export may write a body's visible parts as separate shells rather than their union
 * (`TODO/FIND-core-088`): a group marked {@link markSeparateParts}, with at least one visible part
 * and no holes. Holes are subtracted from the union, so a group with any goes the union's way.
 *
 * @param {unknown} value
 * @returns {value is Group}
 */
export function hasSeparateParts(value) {
  return isGroup(value) && value.separateParts === true && value.names.length > 0 && value.holes.length === 0
}

/**
 * Every set of parts a value says are built clear of each other (`TODO/FIND-core-089`,
 * {@link Group}'s `clearSets`): its own sets and, for a group marked {@link markSeparateParts},
 * one holding all its parts. Empty for a solid, and for a group with neither.
 *
 * @param {unknown} value
 * @returns {readonly (readonly string[])[]}
 */
export function clearSetsOf(value) {
  if (!isGroup(value)) return []
  const own = value.clearSets ?? []
  if (value.separateParts !== true) return own
  const all = Object.keys(value.parts)
  return all.length >= 2 ? [...own, all] : own
}

/**
 * How far two boxes may overlap and still count as only touching, in mm (`TODO/FIND-core-089`):
 * a face flush on a face, computed two ways, differs by float noise, far below this. Two solids
 * whose boxes overlap by no more than this interpenetrate by no more, a few hundred times less
 * than the export's own weld, so writing them as separate shells changes nothing a reader can see.
 */
const CONTACT_MM = 1e-6

/**
 * @param {Geom3} solid
 * @returns {[Vec3Mm, Vec3Mm] | null} Its box, or `null` when it has no polygons.
 */
function boxOrNull(solid) {
  if (geom3.toPolygons(solid).length === 0) return null
  const [min, max] = measurements.measureBoundingBox(solid)
  return [
    [min[0], min[1], min[2]],
    [max[0], max[1], max[2]],
  ]
}

/**
 * How close the ends of two parts' sides may come before the side counts as shared, in mm
 * (`TODO/FIND-core-089`).
 * Two shells that share a side write it twice, so a reader finds it walked by four triangles: two
 * cubes flush face to face read 5 such sides, two gear pairs stacked flush 3,069. The coarsest
 * weld the export is judged at is 10 µm, whose cells hold points up to 17 µm apart, so anything
 * nearer than this is joined rather than risked.
 */
const CORNER_MM = 0.02

/**
 * Whether two boxes overlap by more than {@link CONTACT_MM} on every axis, so the solids in them
 * may interpenetrate. Boxes that only meet (a face, an edge, a corner) do not.
 *
 * @param {[Vec3Mm, Vec3Mm] | null} a
 * @param {[Vec3Mm, Vec3Mm] | null} b
 * @returns {boolean}
 */
function boxesOverlap(a, b) {
  return boxesWithin(a, b, -CONTACT_MM)
}

/**
 * Whether two boxes come within `gapMm` of each other on every axis (a negative gap asks for that
 * much overlap, strictly).
 *
 * @param {[Vec3Mm, Vec3Mm] | null} a
 * @param {[Vec3Mm, Vec3Mm] | null} b
 * @param {number} gapMm
 * @returns {boolean}
 */
function boxesWithin(a, b, gapMm) {
  if (a === null || b === null) return false
  for (let axis = 0; axis < 3; axis += 1) {
    const overlap = Math.min(a[1][axis], b[1][axis]) - Math.max(a[0][axis], b[0][axis])
    if (gapMm < 0 ? overlap <= -gapMm : overlap < -gapMm) return false
  }
  return true
}

/**
 * Whether a side of `a` and a side of `b` have both ends within {@link CORNER_MM} of each other:
 * the two shells would write that side twice. A corner alone is not enough. Two gears meshed at
 * zero backlash bring one flank corner that close, and their separate shells read closed at a
 * 10 µm weld (`TODO/FIND-core-088`). Only sides with both ends where the two boxes meet are looked
 * at, so two gears touching along one face cost a pass over their vertices, and nothing more.
 *
 * @param {Geom3} a
 * @param {Geom3} b
 * @param {[Vec3Mm, Vec3Mm]} boxA
 * @param {[Vec3Mm, Vec3Mm]} boxB
 * @returns {boolean}
 */
function sharesSide(a, b, boxA, boxB) {
  /** @type {Vec3Mm} */
  const low = [0, 0, 0]
  /** @type {Vec3Mm} */
  const high = [0, 0, 0]
  for (let axis = 0; axis < 3; axis += 1) {
    low[axis] = Math.max(boxA[0][axis], boxB[0][axis]) - CORNER_MM
    high[axis] = Math.min(boxA[1][axis], boxB[1][axis]) + CORNER_MM
  }
  /** @param {Vec3Mm} vertex */
  const inRegion = (vertex) => vertex.every((value, axis) => value >= low[axis] && value <= high[axis])
  /** @param {number} value */
  const cell = (value) => Math.floor(value / CORNER_MM)

  // `a`'s corners in the region, by cell, each with an index; and its sides there, by index pair.
  /** @type {Map<string, number>} exact coordinate → index */
  const indexOf = new Map()
  /** @type {Vec3Mm[]} */
  const corners = []
  /** @type {Map<string, number[]>} cell → corner indices */
  const cells = new Map()
  /** @param {Vec3Mm} vertex @returns {number} */
  const cornerIndex = (vertex) => {
    const key = `${vertex[0]},${vertex[1]},${vertex[2]}`
    let index = indexOf.get(key)
    if (index === undefined) {
      index = corners.length
      corners.push(vertex)
      indexOf.set(key, index)
      const at = `${cell(vertex[0])},${cell(vertex[1])},${cell(vertex[2])}`
      const bucket = cells.get(at)
      if (bucket === undefined) cells.set(at, [index])
      else bucket.push(index)
    }
    return index
  }
  /** @type {Set<string>} */
  const sides = new Set()
  for (const polygon of geom3.toPolygons(a)) {
    const { vertices } = polygon
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const from = vertices[corner]
      const to = vertices[(corner + 1) % vertices.length]
      if (!inRegion(from) || !inRegion(to)) continue
      const i = cornerIndex(from)
      const j = cornerIndex(to)
      if (i !== j) sides.add(i < j ? `${i}|${j}` : `${j}|${i}`)
    }
  }
  if (sides.size === 0) return false

  /** @param {Vec3Mm} vertex @returns {number[]} `a`'s corners within reach of it */
  const near = (vertex) => {
    /** @type {number[]} */
    const found = []
    const [cx, cy, cz] = [cell(vertex[0]), cell(vertex[1]), cell(vertex[2])]
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      for (let y = cy - 1; y <= cy + 1; y += 1) {
        for (let z = cz - 1; z <= cz + 1; z += 1) {
          for (const index of cells.get(`${x},${y},${z}`) ?? []) {
            const other = corners[index]
            if (Math.hypot(other[0] - vertex[0], other[1] - vertex[1], other[2] - vertex[2]) <= CORNER_MM) found.push(index)
          }
        }
      }
    }
    return found
  }
  for (const polygon of geom3.toPolygons(b)) {
    const { vertices } = polygon
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const from = vertices[corner]
      const to = vertices[(corner + 1) % vertices.length]
      if (!inRegion(from) || !inRegion(to)) continue
      const starts = near(from)
      if (starts.length === 0) continue
      const ends = near(to)
      for (const i of starts) for (const j of ends) if (i !== j && sides.has(i < j ? `${i}|${j}` : `${j}|${i}`)) return true
    }
  }
  return false
}

/**
 * The shells an export writes for a group that carries clear sets (`TODO/FIND-core-089`), or
 * `null` when every visible part ends up in one union, which is then exactly {@link combine}.
 *
 * Two visible parts of one clear set are never joined. Any other two go into one union when their
 * boxes overlap ({@link boxesOverlap}); when both are in no set and their boxes touch, as the
 * union always joined them; and when they share a side ({@link sharesSide}), because two shells
 * that share a side write it twice. So a gear flush on a larger face stays a shell of its own,
 * while a gear stacked on its twin, or two cubes face to face, is one union. The grouping is
 * transitive. Each union, or lone part, then loses the
 * holes whose boxes overlap one of its parts. That is the same solid {@link combine} builds, cut
 * into pieces that do not interpenetrate: `(A ∪ B) − H` is `(A − H) ∪ (B − H)`, and a hole that
 * reaches nothing removes nothing.
 *
 * @param {Group} group
 * @param {readonly (readonly string[])[]} sets
 * @returns {{ part: string, solid: Geom3 }[] | null}
 */
function clearShellsOf(group, sets) {
  const names = group.names
  const boxes = names.map((name) => boxOrNull(group.parts[name]))
  /** @param {string} a @param {string} b */
  const shareSet = (a, b) => sets.some((set) => set.includes(a) && set.includes(b))
  const inSet = names.map((name) => sets.some((set) => set.includes(name)))
  /** @param {number} a @param {number} b @returns {boolean} */
  const joined = (a, b) => {
    const boxA = boxes[a]
    const boxB = boxes[b]
    if (boxA === null || boxB === null) return false
    if (boxesOverlap(boxA, boxB)) return true
    if (!inSet[a] && !inSet[b] && boxesWithin(boxA, boxB, CONTACT_MM)) return true
    return boxesWithin(boxA, boxB, CORNER_MM) && sharesSide(group.parts[names[a]], group.parts[names[b]], boxA, boxB)
  }
  const root = names.map((_, index) => index)
  /** @param {number} index @returns {number} */
  const find = (index) => {
    while (root[index] !== index) index = root[index] = root[root[index]]
    return index
  }
  for (let a = 0; a < names.length; a += 1) {
    for (let b = a + 1; b < names.length; b += 1) {
      if (find(a) === find(b) || shareSet(names[a], names[b]) || !joined(a, b)) continue
      root[find(b)] = find(a)
    }
  }
  /** @type {Map<number, number[]>} root → member indices, in part order */
  const clusters = new Map()
  names.forEach((_, index) => {
    const at = find(index)
    clusters.set(at, [...(clusters.get(at) ?? []), index])
  })
  if (clusters.size === 1) return null
  const holeBoxes = group.holes.map(boxOrNull)
  return [...clusters.values()].map((members) => {
    const solids = members.map((index) => group.parts[names[index]])
    const united = solids.length === 1 ? solids[0] : booleans.union(solids)
    const cutting = group.holes.filter((_, hole) => members.some((index) => boxesOverlap(boxes[index], holeBoxes[hole])))
    return {
      part: members.map((index) => names[index]).join(' + '),
      solid: cutting.length === 0 ? united : booleans.subtract(united, ...cutting),
    }
  })
}

/**
 * Reduce a solid *or* a group to a single solid. A group collapses via
 * {@link combine}, matching `jscad-utils`, where handing a `Group` to something that
 * wanted geometry implicitly combined it.
 *
 * @param {Geom3 | Group} value
 * @returns {Geom3}
 */
export function toGeom3(value) {
  return isGroup(value) ? combine(value) : value
}

/**
 * The solids an export writes for one body's geometry, before repair (`TODO/FIND-core-088`): each
 * visible part of an assembly whose parts never interpenetrate ({@link hasSeparateParts}), named,
 * in part order. A group that still carries a clear set (`TODO/FIND-core-089`: a gear set merged
 * with other bodies, or given a hole) is written as the fewest unions that keep every part that may
 * overlap another together ({@link clearShellsOf}), each named by its parts joined with ` + `.
 * Otherwise, or when that is one union of everything, the one combined solid ({@link toGeom3}),
 * unnamed. The one definition
 * `src/core/export.js` writes from and `check_printability` judges, so the check sees the shells
 * the file will hold. It lives here rather than in `export.js` so a reader of it does not import
 * the serializers.
 *
 * @param {Geom3 | Group} value
 * @returns {{ part?: string, solid: Geom3 }[]}
 * @throws {Error} When the value cannot be reduced to a solid (`combine` on a group with no
 *   visible part, say).
 */
export function exportSolidsOf(value) {
  if (hasSeparateParts(value)) return value.names.map((part) => ({ part, solid: value.parts[part] }))
  if (isGroup(value) && value.names.length > 0) {
    const sets = clearSetsOf(value)
    const shells = sets.length > 0 ? clearShellsOf(value, sets) : null
    if (shells !== null) return shells
  }
  return [{ solid: toGeom3(value) }]
}

/**
 * {@link exportSolidsOf} for a format that keeps colours (`TODO/io-066`): the same shells, but parts
 * of different colours never share one. Within a colour the parts are written exactly as
 * `exportSolidsOf` writes a group of them, holes cut; a body of one colour is `exportSolidsOf`'s own
 * answer.
 *
 * Where parts of different colours overlap, the **later** part in part order keeps the volume, so
 * lettering added to a base cuts its own seat. Each part therefore first loses every later part of
 * another colour whose box overlaps its own; a part with nothing left is dropped. Parts of one
 * clear set, or of an assembly marked {@link markSeparateParts}, never interpenetrate, so nothing
 * is cut between them although their boxes overlap.
 *
 * The caller decides what a part's colour is: this module knows only that two are the same.
 *
 * @param {Geom3 | Group} value
 * @param {(part: string | undefined) => number} colorOf A visible part's colour, or with
 *   `undefined` a bare solid's.
 * @returns {{ part?: string, color: number, solid: Geom3 }[]} In order of each colour's first part.
 * @throws {Error} What {@link exportSolidsOf} throws.
 */
export function colorShellsOf(value, colorOf) {
  if (!isGroup(value) || value.names.length === 0) {
    return exportSolidsOf(value).map((shell) => ({ ...shell, color: colorOf(undefined) }))
  }
  const colors = value.names.map((name) => colorOf(name))
  if (colors.every((color) => color === colors[0])) {
    return exportSolidsOf(value).map((shell) => ({ ...shell, color: colors[0] }))
  }
  const sets = clearSetsOf(value)
  const boxes = value.names.map((name) => boxOrNull(value.parts[name]))
  /** @type {Map<number, Record<string, Geom3>>} colour → its parts, trimmed, in part order */
  const byColor = new Map()
  value.names.forEach((name, index) => {
    const winners = value.names.filter(
      (other, at) =>
        at > index &&
        colors[at] !== colors[index] &&
        boxesOverlap(boxes[index], boxes[at]) &&
        !sets.some((set) => set.includes(name) && set.includes(other))
    )
    const whole = value.parts[name]
    const left = winners.length === 0 ? whole : booleans.subtract(whole, ...winners.map((other) => value.parts[other]))
    if (!byColor.has(colors[index])) byColor.set(colors[index], {})
    if (geom3.toPolygons(left).length > 0) /** @type {Record<string, Geom3>} */ (byColor.get(colors[index]))[name] = left
  })
  return [...byColor].flatMap(([color, parts]) => {
    const names = Object.keys(parts)
    if (names.length === 0) return []
    const shells = exportSolidsOf({ name: value.name, names, parts, holes: value.holes, colors: NO_COLORS, ...clearSetsField(sets, (name) => names.includes(name)) })
    return shells.map(({ part, solid }) => ({ part: part ?? names.join(' + '), color, solid }))
  })
}

/**
 * A solid to **draw**, never to measure or cut with: a hole-free group's visible parts side by
 * side in one solid, with no union, else {@link toGeom3}. The drag ghost uses it (`TODO/io-024`):
 * a 29-part imported model took half a second to union in the pointer path, and a see-through
 * preview looks the same either way. A group with holes is combined, so the holes show.
 *
 * @param {Geom3 | Group} value
 * @returns {Geom3}
 */
export function drawnSolidOf(value) {
  if (!isGroup(value)) return value
  if (value.holes.length > 0 || value.names.length === 0) return toGeom3(value)
  const names = resolvePieces(value)
  if (names.length === 1) return value.parts[names[0]]
  return geom3.create(names.flatMap((name) => geom3.toPolygons(value.parts[name])))
}

/**
 * Resolve a comma-separated piece list against a group, defaulting to its visible
 * `names`.
 *
 * @param {Group} group
 * @param {string} [pieces]
 * @returns {readonly string[]}
 */
function resolvePieces(group, pieces) {
  const requested = pieces ? pieces.split(',').map((piece) => piece.trim()) : group.names
  if (requested.length === 0) {
    throw new Error(
      `combine: no pieces to combine in group "${group.name || '(unnamed)'}" ` +
        `(parts: ${Object.keys(group.parts).join(',') || 'none'})`
    )
  }
  for (const piece of requested) {
    // `Object.hasOwn`, not a truthiness read: a part called `constructor` would otherwise be
    // found on the prototype and handed to the union as if it were a solid (TODO/core-076).
    if (!Object.hasOwn(group.parts, piece)) {
      throw new Error(
        `combine: no part named "${piece}" in group "${group.name || '(unnamed)'}" ` +
          `(parts: ${Object.keys(group.parts).join(',') || 'none'})`
      )
    }
  }
  return requested
}

/**
 * Union the named parts (default: the group's visible `names`) into one solid, then
 * subtract the group's holes unless `noholes` is set. The V3 port of
 * `jscad-utils`' `Group.combine`.
 *
 * @param {Group} group
 * @param {string} [pieces] Comma-separated part names.
 * @param {{ noholes?: boolean }} [options]
 * @returns {Geom3}
 */
export function combine(group, pieces, options = {}) {
  const whole = pieces === undefined && !options.noholes
  if (whole) {
    const known = combinedSolids.get(group)
    if (known !== undefined) return known
  }
  const names = resolvePieces(group, pieces)
  const solids = names.map((name) => group.parts[name])
  const united = solids.length === 1 ? solids[0] : booleans.union(solids)
  const result = options.noholes || group.holes.length === 0 ? united : booleans.subtract(united, ...group.holes)
  if (whole) combinedSolids.set(group, result)
  return result
}

/**
 * Each group's default {@link combine} — every visible part, holes subtracted — by group object
 * (`TODO/core-079`). A group is immutable and `combine` is a pure function of it, so the union is
 * built at most once per group: a whole 29-part model cut from two plates, or cut after the
 * evaluation worker already unioned it to measure its volume, is not unioned again on the main
 * thread. A `WeakMap`, so a group nothing holds any more takes its union with it.
 *
 * @type {WeakMap<Group, Geom3>}
 */
const combinedSolids = new WeakMap()

/**
 * Record a group's default {@link combine} built somewhere else — the evaluation worker, which
 * unions a composite to measure its volume and hands the union back (`TODO/core-079`). The
 * solid must be exactly what `combine(group)` would build; `transport.js` carries the polygon
 * planes so that it is, to the bit.
 *
 * @param {Group} group
 * @param {Geom3} solid
 * @returns {void}
 */
export function rememberCombined(group, solid) {
  if (!combinedSolids.has(group)) combinedSolids.set(group, solid)
}

/**
 * @param {Group} group
 * @returns {Geom3 | undefined} The group's default {@link combine}, if it has been built.
 */
export function cachedCombinedOf(group) {
  return combinedSolids.get(group)
}

/**
 * Add a solid — or flatten another group — under `partName`, returning a new group.
 * The V3 port of `jscad-utils`' `Group.add(object, name, hidden, subparts, parts)`.
 *
 * @param {Group} group
 * @param {Geom3 | Group} object Solid, or a group to flatten.
 * @param {string} partName
 * @param {object} [options]
 * @param {boolean} [options.hidden] Keep the part addressable but out of `names`.
 * @param {string} [options.subpartPrefix] When `object` is a group, also copy each of
 *   its parts in under this prefix (V1's `subparts` argument).
 * @param {string} [options.pieces] When `object` is a group, which of its pieces the
 *   combined part is built from (V1's `parts` argument).
 * @param {number} [options.color] The part's `0xRRGGBB` colour (TODO/core-026) — V1's
 *   `.color(...)` on the object being added, carried the same way `hidden` is.
 * @param {number} [options.colorAlpha] Its alpha in `(0, 1]`; defaults to 1.
 * @param {PartMeta} [options.meta] The part's role (`TODO/core-075`); re-adding a name
 *   without one clears it, as it does a colour.
 * @param {() => Geom3} [options.lazy] When `object` is a group: where its combined solid comes
 *   from, read the first time the part is (`TODO/io-024`). The fold's scene group uses this, so
 *   a placed 29-part model is not unioned on the main thread at every drop and load; nothing in
 *   the app reads that solid, and when something does, it is the same value `combine` gives.
 * @returns {Group}
 */
export function add(group, object, partName, options = {}) {
  if (!partName) throw new Error('add: a part name is required')
  // `parts` is a plain object: `parts['__proto__'] = solid` sets its prototype and the part is
  // gone while `names` still lists it. Refused by name, never lost (TODO/io-024; a 3MF's object
  // names arrive from the file).
  if (REFUSED_PART_NAMES.has(partName)) throw new UserFacingError('group/add-cannot-be-a-part-name', `add: "${partName}" cannot be a part name`)
  assertRecordColor(options.color, options.colorAlpha, `add: part "${partName}"`)
  const parts = copyParts(group.parts)
  const colors = { ...group.colors }
  // Re-adding a name replaces the part, so it replaces (or clears) its colour too.
  delete colors[partName]

  if (isGroup(object)) {
    if (options.lazy !== undefined && !options.subpartPrefix) {
      setLazyPart(parts, partName, options.lazy)
    } else {
      setPart(parts, partName, combine(object, options.pieces))
    }
    if (options.subpartPrefix) {
      for (const key of Object.keys(object.parts)) {
        setPart(parts, options.subpartPrefix + key, object.parts[key])
        const subColor = object.colors?.[key]
        if (subColor) colors[options.subpartPrefix + key] = subColor
        else delete colors[options.subpartPrefix + key]
      }
    }
  } else {
    setPart(parts, partName, object)
  }
  if (options.color !== undefined) {
    colors[partName] = Object.freeze({ color: options.color, alpha: options.colorAlpha ?? 1 })
  }

  const meta = filterMeta(group.meta, (name) => name !== partName)
  if (options.meta !== undefined) meta[partName] = Object.freeze({ ...options.meta })

  const names = options.hidden ? group.names : [...group.names, partName]
  return Object.freeze({
    name: group.name,
    names: Object.freeze(names),
    parts: Object.freeze(parts),
    holes: group.holes,
    colors: Object.freeze(colors),
    ...metaField(meta),
    // TODO/FIND-core-089: a new part joins no clear set, and the one it replaces leaves its set.
    ...clearSetsField(clearSetsOf(group), (name) => name !== partName),
  })
}

/**
 * A copy of a group's `parts` that keeps a lazily combined part lazy (`add`'s `lazy` option): a
 * spread would read — and so union — every one of them. `rename` gives a part a new key in the
 * same position (`TODO/ui-094`'s `renamePart`).
 *
 * @param {Readonly<Record<string, Geom3>>} source
 * @param {(name: string) => string} [rename]
 * @returns {Record<string, Geom3>}
 */
function copyParts(source, rename = (name) => name) {
  /** @type {Record<string, Geom3>} */
  const out = {}
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(source))) {
    Object.defineProperty(
      out,
      rename(name),
      descriptor.get !== undefined
        ? { get: descriptor.get, enumerable: true, configurable: true }
        : { value: descriptor.value, writable: true, enumerable: true, configurable: true }
    )
  }
  return out
}

/**
 * Set one part, replacing whatever was there — a value or a lazy part alike.
 *
 * @param {Record<string, Geom3>} parts
 * @param {string} name
 * @param {Geom3} value
 */
function setPart(parts, name, value) {
  Object.defineProperty(parts, name, { value, writable: true, enumerable: true, configurable: true })
}

/**
 * Set one part to be computed the first time it is read, and kept.
 *
 * @param {Record<string, Geom3>} parts
 * @param {string} name
 * @param {() => Geom3} compute
 */
function setLazyPart(parts, name, compute) {
  /** @type {Geom3 | undefined} */
  let memo
  Object.defineProperty(parts, name, {
    get: () => (memo ??= compute()),
    enumerable: true,
    configurable: true,
  })
}

/** The longest part name, `operate`'s existing limit. */
export const MAX_PART_NAME_LENGTH = 80

/**
 * Names `parts` (a plain object) cannot safely hold. `parts['__proto__'] = solid` really does make
 * the part vanish, while `names` goes on listing it (measured 2026-11-02, TODO/core-076).
 */
const REFUSED_PART_NAMES = Object.freeze(new Set(['__proto__', 'constructor', 'prototype']))

/** Any C0 or C1 control character, or DEL. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f]/

/**
 * What is wrong with a merged part's name, in words a person can act on, or `null`. The one
 * definition the kernel's refusal and the Group popover's error both read (TODO/core-076).
 *
 * @param {string} name
 * @returns {string | null}
 */
export function partNameProblem(name) {
  if (name.length === 0) return 'A part name cannot be empty.'
  if (REFUSED_PART_NAMES.has(name)) return `"${name}" cannot be a part name.`
  if (name.length > MAX_PART_NAME_LENGTH) return `"${name}" is longer than ${MAX_PART_NAME_LENGTH} characters.`
  return null
}

/**
 * What is wrong with a name prefix, or `null`. A comma would make the part impossible to address
 * (`resolvePieces` splits on commas). A trailing space is fine: the prefix is used exactly as typed.
 *
 * @param {unknown} prefix
 * @returns {string | null}
 */
export function prefixProblem(prefix) {
  if (typeof prefix !== 'string') return 'A prefix must be text.'
  if (prefix.includes(',')) return 'A prefix cannot contain a comma.'
  if (CONTROL_CHARACTER.test(prefix)) return 'A prefix cannot contain control characters.'
  if (/^\s/.test(prefix)) return 'A prefix cannot start with a space.'
  return null
}

/**
 * One part's metadata with the part names inside it renamed — so a prefixed split's seam still
 * names the parts it joins.
 *
 * @param {PartMeta} entry
 * @param {(name: string) => string} rename
 * @returns {PartMeta}
 */
function renameMetaParts(entry, rename) {
  /** @param {[string, string]} joins @returns {[string, string]} */
  const renamed = (joins) => [rename(joins[0]), rename(joins[1])]
  return Object.freeze({
    ...entry,
    ...(entry.joins ? { joins: renamed(entry.joins) } : {}),
    ...(entry.seam ? { seam: { ...entry.seam, joins: renamed(entry.seam.joins) } } : {}),
    ...(entry.hardware ? { hardware: entry.hardware.map((item) => ({ ...item, joins: renamed(item.joins) })) } : {}),
  })
}

/**
 * Merge every part of `object` into `group`, flat (`TODO/core-076`). One pass over the source's
 * parts and no CSG, so the cost grows only with the part count, and every part stays where it is.
 *
 * Why not {@link add} with `subpartPrefix`: that adds a combined part as well (the "single object"
 * this exists to avoid), overwrites a colliding name silently, and carries neither `meta` nor the
 * hidden state.
 *
 * - **Names** are `prefix + name`, literally, as in JSCAD. A name already present, hidden or not,
 *   throws: nothing is ever overwritten.
 * - **Visibility**: a part is in `names` only if it was visible in the source and `hidden` is not
 *   set. So `hidden` can hide, and never reveals: leaving it off does not expose a bolt's `tap`.
 * - **Colours** carry over under the new name, then the member's `colors` (keyed by the source's
 *   part name, in a record's `{ color, colorAlpha }` shape) replace them. A colour for a part the
 *   source no longer has is ignored: an upstream edit that removes a part must not break the merge.
 * - **Holes** are concatenated.
 *
 * @param {Group} group
 * @param {Group} object
 * @param {object} [options]
 * @param {string} [options.prefix]
 * @param {boolean} [options.hidden] Hide everything this adds.
 * @param {Readonly<Record<string, { color?: unknown, colorAlpha?: unknown }>>} [options.colors]
 * @returns {Group}
 */
export function mergeInto(group, object, options = {}) {
  if (!isGroup(object)) throw new Error('mergeInto: this is not a group, so it has no parts to merge — give it a part name instead')
  const prefix = options.prefix ?? ''
  const prefixRefusal = prefixProblem(prefix)
  if (prefixRefusal !== null) throw new Error(`mergeInto: ${prefixRefusal}`)
  /** @param {string} name */
  const rename = (name) => prefix + name

  const parts = { ...group.parts }
  const colors = { ...group.colors }
  const meta = { ...group.meta }
  /** @type {string[]} */
  const added = []
  for (const name of Object.keys(object.parts)) {
    const merged = rename(name)
    const refusal = partNameProblem(merged)
    if (refusal !== null) throw new Error(`mergeInto: ${refusal}`)
    if (Object.hasOwn(parts, merged)) {
      throw new Error(
        `mergeInto: "${merged}" from group "${object.name || '(unnamed)'}" is already a part of group "${group.name || '(unnamed)'}"`
      )
    }
    parts[merged] = object.parts[name]
    added.push(name)
    const own = Object.hasOwn(options.colors ?? {}, name) ? options.colors?.[name] : undefined
    if (own !== undefined) {
      if (own?.color === undefined) throw new UserFacingError('group/mergeinto-part-has-a-colour-entry-with-no-colour', `mergeInto: part "${name}" has a colour entry with no colour`)
      assertRecordColor(own.color, own.colorAlpha, `mergeInto: part "${name}"`)
      colors[merged] = Object.freeze({
        color: /** @type {number} */ (own.color),
        alpha: /** @type {number | undefined} */ (own.colorAlpha) ?? 1,
      })
    } else if (Object.hasOwn(object.colors ?? {}, name)) {
      colors[merged] = object.colors[name]
    }
    const partMeta = partMetaOf(object, name)
    if (partMeta) meta[merged] = prefix === '' ? partMeta : renameMetaParts(partMeta, rename)
  }

  const visible = options.hidden ? [] : object.names.filter((name) => added.includes(name)).map(rename)
  return Object.freeze({
    name: group.name,
    names: Object.freeze([...group.names, ...visible]),
    parts: Object.freeze(parts),
    holes: Object.freeze([...group.holes, ...object.holes]),
    colors: Object.freeze(colors),
    ...metaField(meta),
    // TODO/FIND-core-089: both sides' clear sets, the merged ones under their new names, so an
    // assembly merged with other bodies can still export as separate shells.
    ...clearSetsField([...clearSetsOf(group), ...clearSetsOf(object).map((set) => set.map(rename))]),
  })
}

/**
 * Add a solid to the group's hole set — geometry `combine` subtracts from the union
 * unless asked not to. Immutable equivalent of assigning `group.holes` in V1.
 *
 * @param {Group} group
 * @param {Geom3} geometry
 * @returns {Group}
 */
export function addHole(group, geometry) {
  return Object.freeze({
    name: group.name,
    names: group.names,
    parts: group.parts,
    holes: Object.freeze([...group.holes, geometry]),
    colors: group.colors,
    ...metaField(group.meta),
    // TODO/FIND-core-089: a hole cuts parts; it cannot make two of them overlap.
    ...clearSetsField(clearSetsOf(group)),
  })
}

/**
 * A new group holding only the named parts (default: the visible ones), all visible.
 * The V3 port of `jscad-utils`' `Group.pick`.
 *
 * @param {Group} group
 * @param {string} [pieces] Comma-separated part names.
 * @returns {Group}
 */
export function pick(group, pieces) {
  const names = resolvePieces(group, pieces)
  /** @type {Record<string, Geom3>} */
  const parts = {}
  /** @type {Record<string, PartColor>} */
  const colors = {}
  for (const name of names) {
    parts[name] = group.parts[name]
    const color = group.colors?.[name]
    if (color) colors[name] = color
  }
  return Object.freeze({
    name: group.name,
    names: Object.freeze([...names]),
    parts: Object.freeze(parts),
    holes: group.holes,
    colors: Object.freeze(colors),
    ...metaField(filterMeta(group.meta, (name) => names.includes(name))),
    ...separateField(group),
    ...clearSetsField(group.clearSets, (name) => names.includes(name)),
  })
}

/**
 * A new group without one named part — visible or hidden — and without its colour
 * (`TODO/ui-051`'s **Remove part**). The kernel half of `group.removePart`: the fold's
 * output really lacks the part, so bounds, export, booleans and the parts list all agree
 * without each of them learning to skip it (the "every consumer must remember" trap a
 * render-only filter like `hidden` would have set).
 *
 * Refuses, by name: a bare solid (it has no parts), an unknown part, and removing the
 * **last visible** part — a group with nothing visible cannot be drawn or combined, and
 * what the user wants then is to delete the whole body.
 *
 * @param {Geom3 | Group} value
 * @param {unknown} partName
 * @returns {Group}
 */
export function removePart(value, partName) {
  const op = 'group.removePart'
  if (!isGroup(value)) {
    throw new Error(`${op}: this body is a single solid and has no parts to remove — delete it instead`)
  }
  if (typeof partName !== 'string' || partName.length === 0) {
    throw new UserFacingError('group/a-part-name-is-required-got', `${op}: a part name is required, got ${JSON.stringify(partName)}`)
  }
  if (!Object.hasOwn(value.parts, partName)) {
    throw new Error(
      `${op}: no part named "${partName}" in group "${value.name || '(unnamed)'}" ` +
        `(parts: ${Object.keys(value.parts).join(',') || 'none'})`
    )
  }
  const names = value.names.filter((name) => name !== partName)
  if (value.names.includes(partName) && names.length === 0) {
    throw new UserFacingError('group/is-the-last-visible-part-delete-the-whole-body-i', `${op}: "${partName}" is the last visible part — delete the whole body instead`)
  }
  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const [name, part] of Object.entries(value.parts)) if (name !== partName) parts[name] = part
  /** @type {Record<string, PartColor>} */
  const colors = {}
  for (const [name, color] of Object.entries(value.colors ?? {})) if (name !== partName) colors[name] = color
  return Object.freeze({
    name: value.name,
    names: Object.freeze(names),
    parts: Object.freeze(parts),
    holes: value.holes,
    colors: Object.freeze(colors),
    ...metaField(filterMeta(value.meta, (name) => name !== partName)),
    ...separateField(value),
    ...clearSetsField(value.clearSets, (name) => name !== partName),
  })
}

/**
 * A new group with one named part marked hidden by default, or shown (`TODO/ui-093`). The
 * kernel half of `group.setPartHidden`. Only `names` changes: the part stays in `parts`
 * (still addressable by `pieces`, still counted by `hardwareOf`), so a hidden part drives a
 * boolean but is left out of the size, the export and whole-body cuts. `names` is rebuilt as
 * `Object.keys(parts)` filtered to the visible set, so hide-then-show restores the original
 * list exactly.
 *
 * An **absent** part, and a part already in the requested state, return `value` unchanged: a
 * later parameter change that removes a part must not break a row over a display choice.
 * Refuses, by name: a bare solid, a non-boolean `hidden`, a part name that is not a
 * non-empty string, and hiding the last visible part.
 *
 * @template {Geom3 | Group} T
 * @param {T} value
 * @param {unknown} partName
 * @param {unknown} hidden
 * @returns {T}
 */
export function setPartHidden(value, partName, hidden) {
  const op = 'group.setPartHidden'
  if (!isGroup(value)) {
    throw new Error(`${op}: this body is a single solid and has no parts to hide`)
  }
  if (typeof hidden !== 'boolean') {
    throw new Error(`${op}: hidden must be a boolean, got ${JSON.stringify(hidden)}`)
  }
  if (typeof partName !== 'string' || partName.length === 0) {
    throw new UserFacingError('group/a-part-name-is-required-got', `${op}: a part name is required, got ${JSON.stringify(partName)}`)
  }
  if (!Object.hasOwn(value.parts, partName)) return value
  if (value.names.includes(partName) === !hidden) return value
  const visible = hidden
    ? Object.keys(value.parts).filter((name) => name !== partName && value.names.includes(name))
    : Object.keys(value.parts).filter((name) => name === partName || value.names.includes(name))
  if (visible.length === 0) {
    throw new UserFacingError('group/is-the-last-visible-part-a-group-needs-one-shown', `${op}: "${partName}" is the last visible part — a group needs one shown part`)
  }
  return /** @type {T} */ (
    /** @type {unknown} */ (
      Object.freeze({
        name: value.name,
        names: Object.freeze(visible),
        parts: value.parts,
        holes: value.holes,
        colors: value.colors,
        ...metaField(value.meta),
        ...separateField(value),
        ...clearSetsField(value.clearSets),
      })
    )
  )
}

/**
 * What is wrong with a name a person types for a part (`TODO/ui-094`), in words they can act on,
 * or `null`. Stricter than {@link partNameProblem} (what a merge's prefix may produce) because a
 * typed name is reported, never silently fixed the way `cleanPartName` fixes a file's: no comma
 * (`resolvePieces` splits on commas, so the part could not be addressed), no control characters,
 * no space at either end, and not **only digits** — JavaScript moves an integer-like key to the
 * front of an object, so a part named `10` would jump to the top of every list read from
 * `Object.keys(parts)`, `setPartHidden`'s rebuild included.
 *
 * @param {unknown} name
 * @returns {string | null}
 */
export function renamedPartProblem(name) {
  if (typeof name !== 'string' || name.trim().length === 0) return 'A part needs a name.'
  if (name.trim() !== name) return 'A part name cannot start or end with a space.'
  const general = partNameProblem(name)
  if (general !== null) return general
  if (name.includes(',')) return 'A part name cannot contain a comma.'
  if (CONTROL_CHARACTER.test(name)) return 'A part name cannot contain control characters.'
  if (/^\d+$/.test(name)) return 'A part name cannot be only digits — add a letter, e.g. "Part 10".'
  return null
}

/**
 * The first `wanted 1`, `wanted 2`, … not in `taken` — the suggestion a refused duplicate makes,
 * in `assemblyPartNames`' numbering, bounded to {@link MAX_PART_NAME_LENGTH}.
 *
 * @param {Iterable<string>} taken
 * @param {string} wanted
 * @returns {string}
 */
export function freePartName(taken, wanted) {
  const used = new Set(taken)
  for (let number = 1; ; number += 1) {
    const suffix = ` ${number}`
    const candidate = `${wanted.slice(0, MAX_PART_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`
    if (!used.has(candidate)) return candidate
  }
}

/**
 * A new group with one part renamed (`TODO/ui-094`), the kernel half of `group.renamePart`.
 *
 * Everything keyed by the part's name follows it, and nothing else changes:
 *
 * - **Order**: `parts` is rebuilt key by key with the new name in the old one's place, and
 *   `names` is mapped in place, so the row does not move to the bottom of any list.
 * - **No CSG**: the solids are shared, and a lazily combined part (`add`'s `lazy`) is carried as
 *   its getter rather than read — a spread would union a 29-part model's every member.
 * - **Data**: its colour and meta move to the new key, and every other part's `joins`
 *   (a key's, a seam's, a hardware item's) are renamed through `renameMetaParts`.
 *
 * An **absent** part, a **taken** new name and an unchanged name return `value` unchanged, as
 * `setPartHidden` does: a later change that removes the part, or brings in a part with the new
 * name, must not break a row over a name. The document refuses those at write time instead.
 * Refuses, by name: a bare solid, a part name that is not a non-empty string, and a new name
 * {@link renamedPartProblem} refuses.
 *
 * @template {Geom3 | Group} T
 * @param {T} value
 * @param {unknown} partName
 * @param {unknown} to
 * @returns {T}
 */
export function renamePart(value, partName, to) {
  const op = 'group.renamePart'
  if (!isGroup(value)) {
    throw new Error(`${op}: this body is a single solid and has no parts to rename`)
  }
  if (typeof partName !== 'string' || partName.length === 0) {
    throw new UserFacingError('group/a-part-name-is-required-got', `${op}: a part name is required, got ${JSON.stringify(partName)}`)
  }
  const problem = renamedPartProblem(to)
  if (problem !== null) throw new Error(`${op}: ${problem}`)
  const next = /** @type {string} */ (to)
  if (!Object.hasOwn(value.parts, partName) || Object.hasOwn(value.parts, next) || partName === next) return value
  /** @param {string} name */
  const rename = (name) => (name === partName ? next : name)

  /** @type {Record<string, PartColor>} */
  const colors = {}
  for (const [name, color] of Object.entries(value.colors ?? {})) colors[rename(name)] = color
  /** @type {Record<string, PartMeta>} */
  const meta = {}
  for (const [name, entry] of Object.entries(value.meta ?? {})) meta[rename(name)] = renameMetaParts(entry, rename)
  return /** @type {T} */ (
    /** @type {unknown} */ (
      Object.freeze({
        name: value.name,
        names: Object.freeze(value.names.map(rename)),
        parts: Object.freeze(copyParts(value.parts, rename)),
        holes: value.holes,
        colors: Object.freeze(colors),
        ...metaField(meta),
        ...separateField(value),
        ...clearSetsField(value.clearSets, undefined, rename),
      })
    )
  )
}

/**
 * Apply one geometry function to a solid, or to **every part and hole** of a group,
 * returning the same kind of value it was given.
 *
 * This is what "a transform preserves what it is handed" means in one place
 * (TODO/core-024). A composite that has been moved or turned is still a composite:
 * its head is still addressable as `head`, exactly as V1's `Group.map`/`Group.
 * translate` kept a positioned bolt's parts addressable — which is the whole reason
 * `bolt.combine('tap')` works in the real `.jscad` corpus *after* the bolt has been
 * snapped into place, not only before.
 *
 * The same function is applied to every part rather than each part recomputing one
 * of its own. That is load-bearing for anything measured from the group as a whole
 * — a rotation about the *group's* centre is not a rotation about each part's
 * centre — and it is the same discipline {@link enlarge}'s `scaleAboutCentroid`
 * already follows for the same reason.
 *
 * @template {Geom3 | Group} T
 * @param {T} value
 * @param {(geometry: Geom3) => Geom3} fn Applied to a solid, or per part and hole.
 * @returns {T} A group in, a group out; a solid in, a solid out.
 */
export function mapGeometry(value, fn) {
  if (!isGroup(value)) return /** @type {T} */ (fn(/** @type {Geom3} */ (value)))
  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const [name, geometry] of Object.entries(value.parts)) parts[name] = fn(geometry)
  return /** @type {T} */ (
    Object.freeze({
      name: value.name,
      names: value.names,
      parts: Object.freeze(parts),
      holes: Object.freeze(value.holes.map(fn)),
      colors: value.colors ?? NO_COLORS,
      ...metaField(value.meta),
      // Kept (`TODO/FIND-core-088`): every caller maps one rigid motion or reflection over the
      // whole body, which cannot make two parts overlap. A caller that could must not use this.
      ...separateField(value),
      ...clearSetsField(value.clearSets),
    })
  )
}

/**
 * A new group with each **named** part replaced by `fn` of itself, every other part, the
 * holes, the names, colours and meta kept as they were (`TODO/FIND-ai-041` gap 1). What a
 * part-keeping boolean (`params.keepParts`) does to its base: cut the Base, keep the Pin.
 *
 * `options.clearance: 'keep'` is for a change that can only **shrink** a part (a subtract or an
 * intersect), and keeps `separateParts` and `clearSets` (`TODO/FIND-core-089`). Without it (a
 * union, a snap, an align) both go, because a grown or moved part may overlap anything. Taking
 * only the grown part out of its set was measured and changed nothing: a sun's box overlaps every
 * other part of its set, so the export joined them all anyway.
 *
 * @param {Group} group
 * @param {string} pieces Comma-separated part names; validated as {@link combine} does.
 * @param {(geometry: Geom3) => Geom3} fn
 * @param {{ clearance?: 'keep' }} [options]
 * @returns {Group}
 */
export function mapParts(group, pieces, fn, options = {}) {
  const named = new Set(resolvePieces(group, pieces))
  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const [name, geometry] of Object.entries(group.parts)) parts[name] = named.has(name) ? fn(geometry) : geometry
  const clearance = options.clearance === 'keep' ? { ...separateField(group), ...clearSetsField(group.clearSets) } : {}
  return Object.freeze({
    name: group.name,
    names: group.names,
    parts: Object.freeze(parts),
    holes: group.holes,
    colors: group.colors ?? NO_COLORS,
    ...metaField(group.meta),
    ...clearance,
  })
}

/**
 * Translate every part and hole of a group, returning a new group.
 *
 * @param {Group} group
 * @param {Vec3Mm} vectorMm
 * @returns {Group}
 */
export function translate(group, vectorMm) {
  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const [name, geometry] of Object.entries(group.parts)) {
    parts[name] = transforms.translate(vectorMm, geometry)
  }
  return Object.freeze({
    name: group.name,
    names: group.names,
    parts: Object.freeze(parts),
    holes: Object.freeze(group.holes.map((hole) => transforms.translate(vectorMm, hole))),
    colors: group.colors ?? NO_COLORS,
    ...metaField(group.meta),
    ...separateField(group),
    ...clearSetsField(group.clearSets),
  })
}

/**
 * Move the whole group so that its `movingPieces` sit against `reference` on the
 * named axes. Every other part travels with them, which is the point of the group —
 * a bolt's head follows its thread. The V3 port of `jscad-utils`' `Group.snap`.
 *
 * @param {Group} group
 * @param {string} movingPieces Comma-separated part names driving the move.
 * @param {Geom3 | Group} reference
 * @param {string} axes
 * @param {string} orientation A key of {@link SNAP_SIDES}.
 * @param {number} [deltaMm]
 * @returns {Group}
 */
export function snap(group, movingPieces, reference, axes, orientation, deltaMm) {
  const offset = calcSnap(
    combine(group, movingPieces),
    toGeom3(reference),
    axes,
    orientation,
    deltaMm
  )
  return translate(group, offset)
}

/**
 * Move the whole group so that its `movingPieces` are centred on `reference` along
 * the named axes. The V3 port of `jscad-utils`' `Group.align`, including its
 * `{noholes: true}` on the moving pieces.
 *
 * @param {Group} group
 * @param {string} movingPieces Comma-separated part names driving the move.
 * @param {Geom3 | Group} reference
 * @param {string} axes
 * @param {number | Vec3Mm} [delta]
 * @returns {Group}
 */
export function align(group, movingPieces, reference, axes, delta) {
  const offset = calcCenterWith(
    combine(group, movingPieces, { noholes: true }),
    axes,
    toGeom3(reference),
    delta
  )
  return translate(group, offset)
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Resizing and cutting (TODO/core-019)
 *
 * Three more `jscad-utils` ports, and unlike `snap`/`align` above these are real
 * translations rather than wiring: nothing in this module covered them before.
 * `enlarge` and `fit` are the same arithmetic V1 used, expressed over
 * `@jscad/modeling`'s argument order; `bisect` is a deliberate *technique*
 * substitution, explained on the function itself.
 *
 * Each is checked against measured V1 output rather than against a reading of V1's
 * source — `scripts/generate-v1-modify-fixture.cjs` runs the real `jscad-utils@3.2.0`
 * under Node and `group.spec.js` diffs against what it recorded, the same discipline
 * `core-010`/`core-011` used for `hardware.nut`/`hardware.washer`. That was not
 * ceremony: two of V1's conventions here are invisible in its source (which half of a
 * bisect is `positive`, and what a negative offset measures from), and the first one
 * reads backwards from the source alone.
 * ──────────────────────────────────────────────────────────────────────────── */

/** Axis letters in index order, for error messages that name the offending axis. */
const AXIS_NAMES = Object.freeze(['x', 'y', 'z'])

/**
 * Validate a per-axis millimetre triple.
 *
 * @param {unknown} value
 * @param {string} label Function name, so the throw says which call was wrong.
 * @returns {Vec3Mm}
 */
function requireVec3Mm(value, label) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((n) => Number.isFinite(n))) {
    throw new Error(
      `${label}: expected three finite millimetre values [x, y, z], got ${JSON.stringify(value)}`
    )
  }
  return /** @type {Vec3Mm} */ ([value[0], value[1], value[2]])
}

/**
 * Scale a solid or group about its own bounding-box centre, so it changes size
 * without moving.
 *
 * This is exactly V1's arithmetic, not merely an equivalent of it. V1 scaled about
 * the world origin and then translated by `−(centroid(scaled) − centroid(original))`;
 * because a bounding-box centre scales linearly, that composes to `f·(p − c) + c` —
 * a scale about `c`. The same two steps are kept here rather than the more obvious
 * translate-scale-translate sandwich, so the float path matches V1's to the digit.
 *
 * A group keeps its named parts, scaled by the *group's* factor rather than each
 * part recomputing one from its own bounds — the same reason `translate` above maps
 * over parts, and the reason `group.snap` hands back a group at all: a bolt that has
 * been resized should still have an addressable head.
 *
 * @param {Geom3 | Group} value
 * @param {Vec3Mm} factors Per-axis scale factors; every one must be positive.
 * @returns {Geom3 | Group} A group in, a group out.
 */
function scaleAboutCentroid(value, factors) {
  const centre = centroidOf(value)
  /** @type {Vec3Mm} */
  const offset = [
    centre[0] - factors[0] * centre[0],
    centre[1] - factors[1] * centre[1],
    centre[2] - factors[2] * centre[2],
  ]
  /** @param {Geom3} geometry */
  const apply = (geometry) => transforms.translate(offset, transforms.scale(factors, geometry))

  if (!isGroup(value)) return apply(value)

  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const [name, geometry] of Object.entries(value.parts)) parts[name] = apply(geometry)
  return Object.freeze({
    name: value.name,
    names: value.names,
    parts: Object.freeze(parts),
    holes: Object.freeze(value.holes.map(apply)),
    colors: value.colors ?? NO_COLORS,
    // No `meta` (TODO/core-075): a resized key no longer fits the socket its label names.
  })
}

/**
 * Grow (or shrink) a solid by an **absolute millimetre amount per axis**, keeping its
 * centroid where it is. The V3 port of `jscad-utils`' `util.enlarge`.
 *
 * `enlarge(box, [1, 1, 1])` makes every dimension 1 mm larger — not 1% larger, and not
 * 1 mm larger *on each side*. A zero delta leaves that axis alone, matching V1's own
 * `util.scale(size, 0) === 1` short-circuit (which is also why a zero delta is legal on
 * a zero-thickness axis, where no scale factor exists).
 *
 * ## Two divergences from V1, both deliberate
 *
 * 1. **The delta is one `[x, y, z]` vector, not three optional arguments.** V1 accepted
 *    either, and the two published versions disagree about what the spread form does
 *    when an argument is omitted: `jscad-utils@3.2.0`'s shipped bundle reads
 *    `[x, y, z]` literally, so `enlarge(o, 3)` produces `NaN` geometry, while its
 *    current source defaults `y` and `z` to `x`. Taking a vector makes the question
 *    disappear rather than picking a side, and matches how every op record in this
 *    project passes params anyway.
 * 2. **A delta that would collapse or invert an axis throws, naming the axis.** V1
 *    silently produced a mirrored solid: a −12 mm delta on a 10 mm axis gave a 2 mm
 *    wide *inside-out* body, measured and recorded in the fixture. `@jscad/modeling`
 *    would refuse it anyway — `transforms.scale` throws "factors must be positive" —
 *    so the choice here is not whether to fail, but whether the failure says which
 *    axis and why. See `CLAUDE.md` on covering degenerate cases loudly.
 *
 * @param {Geom3 | Group} value
 * @param {Vec3Mm} deltaMm Per-axis absolute growth in millimetres; negative shrinks.
 * @returns {Geom3 | Group} A group in, a group out, parts intact.
 */
export function enlarge(value, deltaMm) {
  const delta = requireVec3Mm(deltaMm, 'enlarge')
  const size = sizeOf(value)
  const factors = /** @type {Vec3Mm} */ (
    AXIS_NAMES.map((axis, index) => {
      if (delta[index] === 0) return 1
      const current = size[index]
      const target = current + delta[index]
      if (!(current > 0)) {
        throw new Error(
          `enlarge: ${axis} is ${current} mm thick, so a ${delta[index]} mm delta has no ` +
            `scale factor — translate or rebuild the solid instead`
        )
      }
      if (!(target > 0)) {
        throw new Error(
          `enlarge: ${axis} delta ${delta[index]} mm would ` +
            `${target === 0 ? 'collapse' : 'invert'} a ${current} mm axis (new size ` +
            `${target} mm). V1 silently mirrored the solid here; this port refuses`
        )
      }
      return target / current
    })
  )
  return scaleAboutCentroid(value, factors)
}

/**
 * Scale a solid so each axis reaches an **absolute target size**, keeping its centroid
 * where it is. The V3 port of `jscad-utils`' `util.fit`, V1's usual way of sizing a
 * text label to the space it has to sit in.
 *
 * Where {@link enlarge} takes a delta, this takes the finished size: `fit(o, [5, 5, 5])`
 * makes the solid 5 mm on every axis whatever it was before.
 *
 * ## V1 behaviours reproduced exactly, because real call sites rely on them
 *
 * - **A target of `0` means "leave this axis alone"**, V1's own documented sentinel
 *   (`if (a[i] === 0) return 1` in its source). It is not "scale this axis to nothing".
 * - **`keepAspectRatio` applies the single smallest ratio to all three axes**, so the
 *   solid keeps its proportions and lands *inside* the target box rather than filling
 *   it. Note the quirk this inherits: a zero axis contributes a ratio of `1` to that
 *   minimum, so `fit(o, [15, 0, 60], true)` scales by `1` — nothing moves, and the 15
 *   and 60 go unmet. Surprising, measured, and preserved (fixture case
 *   "a zero axis's sentinel 1 can win the keep_aspect_ratio min").
 *
 * Unlike {@link enlarge}, no guard here diverges from V1 on the ordinary path; a
 * *negative* target is rejected, since V1 would mirror the solid and no call site in
 * the surveyed corpus passes one.
 *
 * @param {Geom3 | Group} value
 * @param {Vec3Mm} sizeMm Per-axis target size in millimetres; `0` means don't scale.
 * @param {boolean} [keepAspectRatio] Scale all axes by the smallest ratio instead.
 * @returns {Geom3 | Group} A group in, a group out, parts intact.
 */
export function fit(value, sizeMm, keepAspectRatio = false) {
  const target = requireVec3Mm(sizeMm, 'fit')
  const size = sizeOf(value)
  const ratios = AXIS_NAMES.map((axis, index) => {
    // V1's `fitRatio`: a zero target contributes 1, and that 1 is still a candidate
    // for the minimum below. See the doc comment's note on the quirk that creates.
    if (target[index] === 0) return 1
    if (target[index] < 0) {
      throw new Error(`fit: ${axis} target ${target[index]} mm is negative; sizes are unsigned`)
    }
    if (!(size[index] > 0)) {
      throw new Error(
        `fit: ${axis} is ${size[index]} mm thick and cannot be scaled to ${target[index]} mm`
      )
    }
    return target[index] / size[index]
  })
  const uniform = Math.min(...ratios)
  const factors = /** @type {Vec3Mm} */ (
    ratios.map((ratio, index) => {
      if (target[index] === 0) return 1
      return keepAspectRatio ? uniform : ratio
    })
  )
  return scaleAboutCentroid(value, factors)
}

/**
 * How far past the solid's own bounds the half-space box below extends, as a multiple
 * of the solid's largest dimension. Ten is arbitrary but not magic: it only has to be
 * comfortably more than one so the box cannot end inside the solid and leave a stray
 * face, while staying small enough that the boolean works at the solid's own scale
 * rather than against a number large enough to cost precision.
 */
const HALF_SPACE_REACH_FACTOR = 10

/**
 * Floor for the reach above, in millimetres, so a degenerate input — an empty solid,
 * or a sliver with near-zero extent on every axis — still produces a box with real
 * volume instead of a zero-sized cuboid `@jscad/modeling` would reject.
 */
const HALF_SPACE_MIN_REACH_MM = 1

/**
 * Resolve an offset along one axis into an absolute millimetre position, using V1's
 * `util.getDelta` convention. Shared by `bisect`'s `offsetMm` and its `rotateOffsetMm`
 * for the same reason V1 shares one `getDelta` for both: they are the same three-way
 * argument, and having two copies is how the two drift apart.
 *
 * Three distinct behaviours off one argument, all measured rather than read:
 * **omitted** (`undefined`/`null`) is the axis's centre; a **negative** value — and
 * `-0` counts, V1's `util.isNegative` tests `1/n` — measures back from the maximum
 * face; anything else, `0` included, measures forward from the minimum face.
 *
 * @param {BoundsMm[0]} min Minimum corner of the solid being measured.
 * @param {BoundsMm[1]} max Maximum corner.
 * @param {Vec3Mm} size Overall size, i.e. `max - min`.
 * @param {number} axisIndex `0`, `1` or `2`.
 * @param {number | null} [offsetMm]
 * @param {string} [label] Prefixes the throw, so it says which argument was wrong.
 * @returns {number} An absolute position in millimetres along that axis.
 */
function resolveAxisPositionMm(min, max, size, axisIndex, offsetMm, label = 'bisect: offset') {
  if (offsetMm === undefined || offsetMm === null) return min[axisIndex] + size[axisIndex] / 2
  if (!Number.isFinite(offsetMm)) {
    throw new Error(`${label} must be a finite millimetre value, got ${offsetMm}`)
  }
  // V1's `util.getDelta`: a negative offset (its `isNegative` counts `-0`) is measured
  // back from the maximum face instead of forward from the minimum.
  if (offsetMm < 0 || Object.is(offsetMm, -0)) return max[axisIndex] + offsetMm
  return min[axisIndex] + offsetMm
}

/**
 * Cut a solid with the plane `axis = cutMm`, returning both halves named for the side
 * of the axis each sits on. Purely geometric: it takes no view on which half V1 calls
 * `negative`, because that answer is axis-dependent (see {@link bisect}).
 *
 * The technique is the half-space box described on {@link bisect}. `cutMm` is an
 * absolute position, deliberately not an offset — the angled path resolves the cut
 * position against the *original* solid and then cuts a *rotated* one, so offset
 * resolution and the cut itself cannot share a frame.
 *
 * @param {Geom3} geometry
 * @param {number} axisIndex `0`, `1` or `2`.
 * @param {number} cutMm Absolute cut position along that axis.
 * @returns {{ lower: Geom3, upper: Geom3 }} `lower` is the minimum-side piece.
 */
function cutHalfSpaces(geometry, axisIndex, cutMm) {
  const [min, max] = boundsOf(geometry)
  const size = sizeOf(geometry)
  const reach = Math.max(HALF_SPACE_REACH_FACTOR * Math.max(...size), HALF_SPACE_MIN_REACH_MM)
  /** @type {Vec3Mm} */
  const halfSpaceSize = [0, 0, 0]
  /** @type {Vec3Mm} */
  const halfSpaceCentre = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    if (i === axisIndex) {
      // Near face exactly on the cut plane, far face well past the solid.
      halfSpaceSize[i] = reach
      halfSpaceCentre[i] = cutMm + reach / 2
    } else {
      // Overhang the solid on both sides, so the box never clips it sideways.
      halfSpaceSize[i] = size[i] + 2 * reach
      halfSpaceCentre[i] = (min[i] + max[i]) / 2
    }
  }
  const halfSpace = primitives.cuboid({ size: halfSpaceSize, center: halfSpaceCentre })
  return {
    // Not `booleans`: its merge can spoil the cut face and leave the piece open (`TODO/core-177`).
    lower: subtract(geometry, halfSpace),
    upper: intersect(geometry, halfSpace),
  }
}

/**
 * Which world axis the cut plane tilts about when `rotateAxis` is omitted, per cut
 * axis. V1's own table, verbatim.
 *
 * Exported (not just module-local) so `TODO/ui-036`'s Rotate-axis dropdown can
 * default itself to the same table this module already enforces at commit time,
 * rather than hand-duplicating the three-entry map in `OperationsToolbar.vue` and
 * risking the two silently drifting apart — `Viewport.vue` already imports a
 * constant (`boundsOf`) straight from this module for the same reason.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const DEFAULT_ROTATE_AXIS = Object.freeze({ x: 'y', y: 'x', z: 'x' })

/**
 * Cut one solid in two along a plane perpendicular to `axis` — optionally *tilted*
 * away from perpendicular — returning a group of the two halves. The V3 port of
 * `jscad-utils`' `util.bisect(object, axis, offset, angle, rotateaxis, rotateoffset)`.
 *
 * ## The tilted form (TODO/core-021)
 *
 * `core-019` ported the straight cut and deferred the angle. It is here now, and it
 * turned out not to need the rotated ortho-normal cut-plane basis that deferral
 * assumed: tilting is a *coordinate transform* around the straight cut, not a new
 * boolean technique. For any isometry `T`, `cut(S, P) = T(cut(T⁻¹S, T⁻¹P))`; take `T`
 * to be V1's own `rotate(rotationCenter, rotationAxis, angle)` and `T⁻¹P` is exactly
 * the untilted plane the straight path already cuts against. So the angled path turns
 * the solid by `−angleDeg`, runs the identical half-space-box cut, and turns both
 * halves back — no new geometry, and the straight path stays the thing being tested.
 *
 * Three axes are in play and each has its own default, which is where the real cost of
 * this form is:
 *
 * - **`axis`** is the cut plane's normal, as in the straight form.
 * - **`rotateAxis`** is the world axis the plane physically tilts about. Omitted, it
 *   comes from V1's table: `x→y`, `y→x`, `z→x`. It may not equal `axis` — V1's own
 *   sorted-pair lookup would silently return `undefined` for that (`"xx"` is not a key
 *   of `{xy:'z', yz:'x', xz:'y'}`) and carry on with a `NaN` rotation centre; this port
 *   throws, naming both axes.
 * - **The third axis** — neither of the above — is where `rotateOffsetMm` positions the
 *   tilt hinge, under the *same* three-way sign convention `offsetMm` uses (see
 *   {@link resolveAxisPositionMm}). Omitted therefore means that axis's **centre**, not
 *   zero, which is a real distinction for any solid not centred on the origin.
 *
 * The rotation centre's component on the tilt axis is the solid's own centroid there,
 * matching V1. That component is mathematically inert — expanding `R(v−c)+c` for `c`
 * sliding along the rotation axis shows the along-axis part of `c` cancels — but
 * *some* number is needed, and V1's is as good as any.
 *
 * **An omitted, `null` or zero `angleDeg` short-circuits to the straight path with no
 * rotation calls at all**, rather than rotating by zero degrees and back. That is a
 * behavioural default (V1's own `angle = angle || 0`), not just a numeric one: the
 * round trip would otherwise push float noise into every ordinary straight cut, and
 * `group.spec.js` asserts exact equality here rather than closeness precisely so a
 * "rotate by 0" implementation cannot pass.
 *
 * **Precision**: the two extra rotations cost the same class of rounding
 * {@link localBoundsOf} already discloses for this codebase's other
 * rotate-then-restore paths, and `core-021` expected to have to loosen the angled
 * specs' tolerance because of it. Measured, it did not: the worst bounds residual
 * against V1 across the whole fixture is **4.5e-10 mm**, at the fixture's own 9-decimal
 * rounding floor, so the angled cases compare at the same 6 places the straight ones
 * do. Bit-exactness still is not *promised* for a tilted cut — it is a rotate-and-back
 * round trip and nothing guarantees it lands on the same float — but the straight cut
 * genuinely keeps it, which is what the short-circuit above is for.
 *
 * ## Which half is which, and where the offset measures from
 *
 * Both conventions come from running V1, not from reading it (see this section's
 * header comment, and `__fixtures__/modify.v1-reference.json`):
 *
 * - **`negative` is the half on the axis's minimum side; `positive` is the maximum
 *   side — on every axis, with no exception.** V1 itself diverges on `y` (its cut-plane
 *   basis is left-handed there, making V1's own `negative` the maximum-side half on
 *   that one axis alone — see `TODO/done/core-021-*.md`); this port deliberately does
 *   not reproduce that quirk (`TODO/done/core-022-*.md`, decided by the user
 *   2026-09-17), on the grounds that a human driving the app has no reason to expect
 *   one axis to behave differently from the other two. Measured: a 10 mm cube cut on
 *   `z` at offset 2 puts the **2 mm** piece in `negative` and the **8 mm** piece in
 *   `positive`; the same holds on `y`.
 * - **A positive offset measures from the minimum face; a negative one from the
 *   maximum face**, so `offset: 2` and `offset: -2` on that cube are mirror images.
 *   An **omitted** offset cuts at the centre — but `0` does not: it cuts at the minimum
 *   face, leaving `negative` empty. V1 distinguishes the two (`util.isEmpty` accepts
 *   only `undefined`/`null`) and so does this.
 * - **`-0` is a real, distinct V1 idiom** meaning "the maximum face", used by real call
 *   sites (`.bisect('y', -0, ...)`), and it is honoured here. Note that it cannot
 *   survive a document round-trip: `JSON.stringify(-0)` is `"0"`, which means the
 *   opposite face. An op record that wants the maximum face should pass the solid's own
 *   size as a negative offset rather than relying on `-0`.
 *
 * ## Technique: a half-space box, not a cut plane
 *
 * V1 cut against an infinite plane (`CSG.OrthoNormalBasis` + `cutByPlane`).
 * `@jscad/modeling` has no infinite-plane primitive and no `cutByPlane`, so the
 * standard boolean-kernel equivalent is used instead: build one axis-aligned box that
 * covers the whole `+axis` half-space over this solid's extent, with its near face
 * exactly on the cut plane. Intersecting with it yields `positive`; subtracting it
 * yields `negative`. The two halves together reproduce the original's volume, which
 * `group.spec.js` asserts directly rather than assuming.
 *
 * @param {Geom3 | Group} value Solid to cut. A group is combined first — the result's
 *   parts are the two halves, so a group's own part names cannot survive.
 * @param {string} axis `'x'`, `'y'` or `'z'`: the cut plane's normal.
 * @param {number | null} [offsetMm] Where to cut along that axis. Omitted cuts at the
 *   centre.
 * @param {number | null} [angleDeg] Degrees to tilt the cut plane. Omitted, `null` or
 *   zero leaves it perpendicular to `axis` and takes the straight path exactly.
 * @param {string | null} [rotateAxis] World axis the plane tilts about; defaults per
 *   {@link DEFAULT_ROTATE_AXIS}. Must differ from `axis`.
 * @param {number | null} [rotateOffsetMm] Where the tilt hinge sits along the third
 *   axis. Omitted means that axis's **centre**, not zero.
 * @returns {Group} A two-part group, `negative` then `positive` — V1's names and V1's
 *   order.
 */
export function bisect(value, axis, offsetMm, angleDeg, rotateAxis, rotateOffsetMm) {
  const index = AXIS_INDEX[axis]
  if (index === undefined) {
    throw new Error(`bisect: unknown axis ${JSON.stringify(axis)}, expected 'x', 'y' or 'z'`)
  }
  const geometry = toGeom3(value)
  const [min, max] = boundsOf(geometry)
  const size = sizeOf(geometry)
  const cutMm = resolveAxisPositionMm(min, max, size, index, offsetMm)

  /**
   * Name the two halves: `negative` is always the minimum-side half, `positive` the
   * maximum-side half, on every axis (`TODO/done/core-022-*.md`).
   *
   * @param {{ lower: Geom3, upper: Geom3 }} halves
   */
  const asGroup = ({ lower, upper }) =>
    add(add(createGroup('bisect'), lower, 'negative'), upper, 'positive')

  if (angleDeg !== undefined && angleDeg !== null && !Number.isFinite(angleDeg)) {
    throw new Error(`bisect: angle must be a finite degree value, got ${angleDeg}`)
  }
  // V1's own `angle = angle || 0`: a falsy angle means "no tilt", and taking the
  // straight path outright is what keeps an ordinary cut bit-identical rather than
  // rounded through a zero-degree round trip.
  if (!angleDeg) return asGroup(cutHalfSpaces(geometry, index, cutMm))

  const tiltAxis = rotateAxis ?? DEFAULT_ROTATE_AXIS[axis]
  const tiltIndex = AXIS_INDEX[tiltAxis]
  if (tiltIndex === undefined) {
    throw new Error(
      `bisect: unknown rotateAxis ${JSON.stringify(tiltAxis)}, expected 'x', 'y' or 'z'`
    )
  }
  if (tiltIndex === index) {
    throw new Error(
      `bisect: rotateAxis "${tiltAxis}" is also the cut axis "${axis}" — a plane cannot ` +
        `tilt about its own normal. Pick one of the other two axes`
    )
  }
  // The remaining axis, neither cut nor tilt. Indices are 0,1,2 and sum to 3.
  const hingeIndex = 3 - index - tiltIndex
  const hingeMm = resolveAxisPositionMm(
    min,
    max,
    size,
    hingeIndex,
    rotateOffsetMm,
    'bisect: rotateOffset'
  )

  /** @type {Vec3Mm} */
  const centre = [0, 0, 0]
  centre[index] = cutMm
  centre[hingeIndex] = hingeMm
  // Inert — see the doc comment — but V1 fills it with the centroid, so this does too.
  centre[tiltIndex] = (min[tiltIndex] + max[tiltIndex]) / 2

  /**
   * Turn a solid about `centre` along the tilt axis. The same translate-rotate-translate
   * sandwich `localBoundsOf` above uses for a pivot-anchored rotation.
   *
   * @param {Geom3} solid
   * @param {number} radians
   * @returns {Geom3}
   */
  const turn = (solid, radians) => {
    /** @type {Vec3Mm} */
    const rotation = [0, 0, 0]
    rotation[tiltIndex] = radians
    return transforms.translate(
      centre,
      transforms.rotate(
        rotation,
        transforms.translate(/** @type {Vec3Mm} */ ([-centre[0], -centre[1], -centre[2]]), solid)
      )
    )
  }

  // `cut(S, T·P) = T(cut(T⁻¹S, P))`: turn the solid the other way, cut against the
  // plane the straight path already knows how to cut, turn both halves back.
  const radians = angleDeg * DEG
  const { lower, upper } = cutHalfSpaces(turn(geometry, -radians), index, cutMm)
  return asGroup({ lower: turn(lower, radians), upper: turn(upper, radians) })
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Mirroring (TODO/core-028)
 *
 * The geometry is the easy half: `@jscad/modeling`'s `transforms.mirror` takes a
 * plane as `{ origin, normal }` and reflects about it, and `geom3.toPolygons` flips
 * the polygon winding whenever the accumulated matrix is a mirroring one, so the
 * result is a real, outward-facing solid rather than an inside-out one. The generic
 * form is used rather than `mirrorX`/`mirrorY`/`mirrorZ` because those three are
 * hardwired to a plane through the **world origin** — exactly V1's `CSG.mirroredY()`
 * (`@jscad/csg`'s `mutators.js`), confirmed by reading both sources — and this
 * function reflects about a caller-chosen point.
 *
 * The hard half is not here at all: a mirror **makes a second body** rather than
 * editing the first. That is a document-layer claim, and `registry.js`'s
 * `transform.mirror` entry says how it is kept. This module's share of it is only
 * that `mirror` is pure — the value handed in comes back untouched.
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * Validate a mirror axis letter.
 *
 * @param {unknown} axis
 * @param {string} label Function name, for the error.
 * @returns {0 | 1 | 2}
 */
function requireMirrorAxis(axis, label) {
  const index = typeof axis === 'string' && Object.hasOwn(AXIS_INDEX, axis) ? AXIS_INDEX[axis] : undefined
  if (index === undefined) {
    throw new Error(
      `${label}: axis must be one of "x", "y", "z" (the normal of the mirror plane), got ${JSON.stringify(axis)}`
    )
  }
  return index
}

/**
 * Reflect a solid or group across the axis-aligned plane through `pointMm` whose
 * normal is `axis` — `mirror(o, 'x')` flips left for right about the body's own
 * centre. The V3 counterpart of V1's `mirroredX/Y/Z`, generalised to any point:
 * `mirror(o, 'y', [0, 0, 0])` *is* V1's `o.mirroredY()`, vertex for vertex.
 *
 * - **Pure.** A new value comes back; the one passed in is not changed. A mirror
 *   adds a body alongside the original (`TODO/core-028`), so this is load-bearing,
 *   not tidiness.
 * - **A group is reflected as one body** about the *group's* plane, parts, hidden
 *   parts, holes and colours intact — the same one-transform-for-every-part
 *   discipline {@link mapGeometry} documents. A reflected bolt is still a bolt.
 * - **The default point is the body's own bounding-box centre** ({@link centroidOf}),
 *   so the reflection stays inside the body's own box. Note what that means for a
 *   symmetric solid: a cube mirrored about its own centre lands exactly on itself.
 *   Pass `pointMm` (only its `axis` coordinate matters) to put the copy elsewhere.
 * - **Degenerate input passes through**: an empty group comes back an empty group
 *   and an empty solid an empty solid; no plane is measured from either.
 *
 * @template {Geom3 | Group} T
 * @param {T} value
 * @param {'x' | 'y' | 'z'} axis Normal of the mirror plane.
 * @param {Vec3Mm} [pointMm] A point on the plane, millimetres. Defaults to the
 *   body's own bounding-box centre.
 * @returns {T} A group in, a group out; a solid in, a solid out.
 */
export function mirror(value, axis, pointMm) {
  const index = requireMirrorAxis(axis, 'mirror')
  if (pointMm !== undefined) requireVec3Mm(pointMm, 'mirror: pointMm')
  // An empty group has no box to take a centre from (and nothing to reflect); do not
  // ask `centroidOf` to measure one.
  if (isGroup(value) && value.holes.length === 0 && Object.keys(value.parts).length === 0) {
    return mapGeometry(value, (geometry) => geometry)
  }
  const point = pointMm ?? centroidOf(value)
  /** @type {Vec3Mm} */
  const normal = [0, 0, 0]
  normal[index] = 1
  /** @type {Vec3Mm} */
  const origin = [point[0], point[1], point[2]]
  return mapGeometry(value, (geometry) => transforms.mirror({ origin, normal }, geometry))
}

/**
 * The absolute rotation a body is in **after** being mirrored, given the one it was
 * in before — so a mirror record can carry `params.rotation` for `document.js`'s
 * `Body.rotationDeg`, exactly as a `transform.*` record does (`src/core/transform.js`).
 *
 * Why this is needed at all: a mirror record is its own new lineage root, and
 * `bodies()` reads `rotationDeg` off it; left out, a mirrored copy of a turned part
 * reports `[0, 0, 0]` and {@link localBoundsOf} measures its shadow instead of its
 * size. Why this is the answer: with `R = Rz(c)·Ry(b)·Rx(a)` (the z-y-x convention
 * `transform.rotate` applies) and `M` the reflection whose normal is axis `i`,
 * `M·R = (M·R·M)·M`, and conjugating by `M` negates every rotation about an axis
 * *other* than `i` while leaving the one about `i` alone. `M` itself only flips the
 * part within its own axis-aligned box, which does not change the box — so the
 * mirrored body is the same part, turned by `R'`. The pivot does not enter into it.
 *
 * @param {readonly number[]} rotationDeg `[x, y, z]` degrees, the source's rotation.
 * @param {'x' | 'y' | 'z'} axis The mirror plane's normal.
 * @returns {Vec3Mm} The mirrored body's rotation, degrees. Never a `-0`.
 */
export function mirrorRotationDeg(rotationDeg, axis) {
  const index = requireMirrorAxis(axis, 'mirrorRotationDeg')
  if (!Array.isArray(rotationDeg) || rotationDeg.length !== 3 || !rotationDeg.every(Number.isFinite)) {
    throw new Error(
      `mirrorRotationDeg: rotation must be three finite degree values, got ${JSON.stringify(rotationDeg)}`
    )
  }
  // `0 - angle`, not `-angle`: an unturned axis stays `0`, not `-0`.
  return /** @type {Vec3Mm} */ (
    rotationDeg.map((angle, k) => (k === index ? angle + 0 : 0 - angle))
  )
}

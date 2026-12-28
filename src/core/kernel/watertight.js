// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * T-junction repair for export (`TODO/io-004`).
 *
 * ## The defect this exists for
 *
 * `docs/decisions/persistence-export.md` (sub-decision 4) chose kernel-side STL over
 * three.js's `STLExporter` **because** `@jscad/stl-serializer` runs
 * `modifiers.generalize({ snap: true, triangulate: true })` first, and `generalize`'s
 * triangulate step calls `insertTjunctions` — "so a slicer gets a closed manifold".
 * `TODO/io-003` measured 0 unmatched edges on two shapes and read that as general. It
 * is not. Driving `TODO/ui-034` against the running app found ordinary shapes where
 * that repair silently gives up:
 *
 * | shape | undirected edges with no matching second face |
 * |---|---|
 * | a Ø40×50 cylinder ∪ a 40 mm cube, placed at (-100.89, 66.93, 25) | **6 of 303** |
 * | a placed `hardware.bolt` (m10 hex, 30 long) | **40 of 302**, all on the hex head's rim |
 * | `raspberrypi.bplus` | **24 of 1179** |
 * | `io-003`'s own two shapes | 0 — which is why it looked fine |
 *
 * The volume is right in every case and every open edge is used exactly once, which is
 * the signature of a T-junction: one face's long edge is met by two shorter edges of
 * its neighbour, so the two sides never share an endpoint.
 *
 * ## Why the serializer's own repair misses them (measured, not guessed)
 *
 * `generalize` **snaps before it repairs**. It snaps every vertex to
 * `measureEpsilon(geometry)` — a grid derived from the bounding box, so **4.8e-4 mm**
 * for the union above and 2.4e-4 mm for the bolt. `insertTjunctions` then decides
 * whether a vertex lies on an edge by comparing the distance to `maths.constants.EPS`,
 * a **fixed 1e-5 mm**, regardless of the geometry's size or the grid it was just
 * snapped to. Snapping displaces a genuinely collinear vertex by up to
 * `√3/2 × ε ≈ 4.2e-4 mm` — some 40× that tolerance — so the vertex is no longer
 * recognised as being on the edge and the junction is left open.
 *
 * That is why the failure looks arbitrary from the outside. A T-junction whose edge is
 * axis-aligned survives snapping exactly (the two coordinates that define the line do
 * not change), which is every T-junction in `io-003`'s two shapes and none of the ones
 * on a hex head's diagonal rim or in a solid placed at 66.93 mm.
 *
 * ## What this module does instead
 *
 * It inserts the missing vertices **before** the serializer sees the solid, and it does
 * so **without moving anything**:
 *
 * - The snap grid is used only as an **identity key** — the same weld
 *   (`Math.round(x / ε) × ε`, same ε, same coordinates) the serializer is about to
 *   apply — so two vertices count as "the same corner" here exactly when the serializer
 *   will fuse them.
 * - Coordinates themselves are never rounded. The collinearity test therefore runs on
 *   the kernel's own doubles, where a T-junction vertex is on the line to within float
 *   noise rather than within a snap grid, and the exported bounding box comes out
 *   **bit-identical** to what it was before this module existed.
 * - Once the vertex is inserted it is *shared*, and sharing is snap-invariant: whatever
 *   the serializer's own snap does next, two identical coordinates snap identically. It
 *   cannot undo the repair.
 *
 * Measured across eight shapes, every one reaches 0 open edges (both the parity reading
 * and the stricter "exactly two faces, opposite ways"), with no zero-area triangle
 * introduced, no bounding-box change, and volume drift unchanged from before. The
 * on-edge tolerance is not knife-edge either: a sweep from 0.05 ε to 50 ε produces
 * identical output, so `ε` is chosen as the principled value (the radius inside which
 * the serializer is about to weld anyway), not a tuned one.
 *
 * ### Rejected, with the measurement that rejected them
 *
 * - **`modifiers.generalize({ snap, simplify, triangulate })` before serializing**
 *   (`TODO/io-004`'s first proposal) — no change at all (6 / 40 / 24), because it is
 *   the very pass the serializer already runs, snapping included.
 * - **`modifiers.retessellate`, alone or with `generalize`** — no change either
 *   (6 / 40 / 24); it merges coplanar fragments, which is not what is broken here.
 * - **Snapping first, then repairing** (`generalize`'s own order, with a tolerance
 *   scaled to ε) — does reach 0, but it moves coordinates onto the grid, which shifted
 *   one measured bounding box by 2.3e-4 mm for no benefit, and ran roughly twice as
 *   slow (75 ms vs 39 ms over a 24-body export).
 *
 * ### Dense meshes (`TODO/FIND-io-031`)
 *
 * Everything above was measured on shapes under 500 triangles. A cube cut through a
 * 32,320-triangle imported scan still exported 23 open edges (141 at 240,960 triangles), and
 * two defects the T-junction test cannot see by itself were behind every one of them. Both are
 * handled around it, not inside it:
 *
 * - **Corners a hair apart across a cell boundary** ({@link fuseNearCorners}): two corners
 *   within `tolerance` of each other that the snap grid keeps apart become one, *before* any
 *   edge is tested, moving onto an existing corner and never off the bounding box.
 * - **Faces that visit a corner twice** ({@link splitAtRepeatedCorners}): a fuse, or a corner
 *   near an acute face corner that lands on both of its sides, makes a face fold back on
 *   itself, so it is split into the simple loops it walks, *after* the passes.
 *
 * A shape with neither comes back exactly as before: `bench/watertight-equivalence.mjs`
 * reports the ten `io-004` / `io-005` / benchmark shapes byte-identical in STL, OBJ and glTF.
 * The dense cases are `watertightDense.spec.js`.
 *
 * ### Slivers inside flat faces (`TODO/FIND-io-032`)
 *
 * Closed at the serializer's weld is not closed at a slicer's. `@jscad/modeling` cuts every flat
 * face a boolean makes into sweep-line strips, and on a cutter face a dense scan clips, strips a
 * micrometre or two thick; CuraEngine melds corners within 30 micrometres, unevenly, and folds
 * them (*Mesh has overlapping faces*). Once the surface is closed, {@link cleanFlatFaces}
 * (`flatFaces.js`) re-triangulates every flat face with a sliver in it. A solid without one comes
 * back as before; a library part with sweep slivers of its own (the `raspberrypi.bplus`, a
 * `kit.boardFrame`) is re-triangulated without a corner moving (straight-through ones dropped),
 * so its bytes change and its shape does not.
 *
 * ### One side walked twice each way (`TODO/FIND-io-033`)
 *
 * On the 96,600-triangle cut scan one 1.4 micrometre side was used by four triangles, two each
 * way. A corner `w` lies on one scan line and, by 0.78 micrometre (inside the 0.87 micrometre
 * weld), near a second line that leaves the same corner at an acute angle, so the T-junction pass
 * inserted `w` into the faces on both. No fuse reaches it (the side is longer than the weld) and no
 * loop split sees it (no face visits a corner twice). {@link releasePinchedEdges} runs last and
 * takes `w` out of the two faces it was only near, the reverse of that insertion. **Decided
 * against** the finding's "collapse short edges" proposal: that moves a corner by 1.6 times the
 * snap epsilon, beyond the weld radius, and `io-031` measured that opening a hole. Nothing moves
 * here, and a solid with no doubly walked side is untouched.
 *
 * The same pass also drops a sliver folded onto itself (`TODO/FIND-core-103`): a right-hand M16
 * buttress rod cut from a block left, on the top face, an 18 mm by 80 nm needle triangle and its
 * exact reverse lying on the side where two cap polygons meet, so that side had four faces. The two
 * cancel each other side for side, so dropping both changes no balance and moves no corner. Only a
 * pair on a side walked twice each way qualifies, each face no wider than the weld, and never one
 * that holds the bounding box.
 *
 * And it takes out a strip folded back along several of a neighbour's sides (`TODO/FIND-core-159`):
 * where two overlapping parts cross almost along a line, one face got the whole chain of corners
 * on that line inserted and split into itself and a strip a weld or so wide, lying back on it. Four
 * faces then met on each side of the chain. {@link foldedStrip} joins the strip to the neighbour.
 *
 * ### Corners on the bounding box (`TODO/FIND-core-089`)
 *
 * `@jscad/modeling` re-tessellates every flat face a boolean leaves with the same sweep line, which
 * splits the face's outline at the height of every other corner on it. On a gear turned off its
 * own axes (the pinion of a pair, turned to the mesh phase) some split corners land a fraction of
 * the weld from a corner of the side wall, across a cell boundary from it: measured on the default
 * gear pair, a corner 1.74e-4 mm along a 0.132 mm side, inside the 2.9e-4 mm weld, on the line to
 * 1e-14. The T-junction test rightly refuses a corner that close to an endpoint, so only the fuse
 * can close it, and the fuse never moved a corner on the bounding box. A cap of an extruded part
 * lies on the box, so every corner on it was pinned: the pinion's caps alone, re-tessellated, kept
 * 318 open edges, and every union or cut of a gear set inherited them (196 to 395 in the STL).
 *
 * The pin exists so the box cannot shrink, and moving a corner onto a corner that lies on **every
 * box face it lies on** cannot shrink it: each bound it held is still held, by the same coordinate,
 * bit for bit. So a corner on the box now fuses onto exactly such a corner ({@link boxFacesOf}),
 * and onto no other.
 *
 * `flatFaces.js` first kept treating every corner on the box as fixed, so a cut gear's caps kept
 * their sweep strips: closed at the file's exact corners, but folding at a reader's coarser weld
 * (`TODO/FIND-core-090`: a hole in the drive gear, 48 sides at 10 µm; a Subtract through the pair,
 * 20 at 1 µm and 184 at 10 µm). It now gets the same per-corner box faces and applies the same
 * rule to its removals, collapses and the corners inside a face it rebuilds (its module comment,
 * "On the bounding box"). It also writes each rebuilt corner at the vertex holding the most box
 * faces, where it used to take the first on any: a cap corner's copy one ulp inside the box's x
 * bound shrank it by 1.8e-15 mm.
 *
 * ### What a thread cut leaves on a cap (`TODO/FIND-core-091`)
 *
 * Every pass above repairs the surface the boolean meant to make. A thread subtracted from a block
 * is different: the BSP boolean splits the block's caps by the planes of the cutter's thousands of
 * thin triangles and now and then gets a fragment wrong, so 20 of the finding's 80 swept settings
 * (and three cuts made with the app's own parts) still exported 3-94 open sides, every one in a
 * cap's plane: a fragment floating, missing, or reaching over the hole, a corner a hair outside the
 * T-junction test's reach, or one side's end written as corners a few ε apart.
 * {@link closeLeftoverLoops} runs last and closes them: by insertion where that is enough, and
 * otherwise by joining, removing, filling and carving flat polygons, kept only if the whole surface
 * is then closed with the box unchanged bit for bit. It does nothing to a surface already closed,
 * so the equivalence bench is byte-identical, and a surface open for another reason, an imported
 * sheet, comes back as it was. All 80 settings and the three app cuts read 0 open edges; the whole
 * sweep is `bench/thread-cut-sweep.mjs`.
 *
 * Welded coarser than the file's corners, at 1 µm or 10 µm, 26 of the 80 settings still fold a few
 * sides (`bench/thread-cut-sweep.mjs`, 2026-12-02). Most were never touched by this pass: they are
 * the `FIND-core-090` class.
 *
 * ### Strips a slicer folds on a thread cut (`TODO/FIND-core-096`)
 *
 * The sliver cleanup ({@link cleanFlatFaces}) runs before {@link closeLeftoverLoops}, and it gives
 * up on a surface that is still open. So on a cut that last pass closed, the caps kept their sweep
 * strips. The M4 square rod logged 238 *Overlapping faces* lines in CuraEngine; it also had one
 * side of the file shared by four triangles and 6 triangles with no area. The cleanup now runs
 * again once that pass has closed the surface: 12 lines, 0 and 0. A surface that pass left alone
 * is not touched again, so the equivalence bench is byte-identical.
 *
 * Most thread cuts that still log the warning do so because of the thread itself, not the cut. A
 * thread has 48 rings a turn, so its rows are a pitch / 48 apart along Z: under Cura's 30 µm weld
 * for M4, M6 and M8. The cutter exported alone logs it too, and this repair cannot reach it
 * without moving the thread's own corners.
 *
 * ### What only the written triangles showed (`TODO/FIND-core-161`)
 *
 * Three groups of overlapping parts, out of 5,000, still wrote an open or four-face side:
 *
 * - **A gap widened by the cleanup.** Three corners in a chain, each within the weld of the next but
 *   the ends 1.16 ε apart, fuse to two, which leaves a gap. {@link cleanFlatFaces} then moved one end
 *   48 ε away, out of reach of {@link closeLeftoverLoops}. Where a surface is still open after both, it
 *   is closed first and cleaned second, from a copy; a surface the usual order closes is untouched.
 * - **A needle the snap flattens** is joined to its neighbour here ({@link joinFlattenedFaces}), not by
 *   the serializer, so that {@link turnQuads} sees the quad that makes.
 * - **A bowed quad under a weld wide**, dropped for its cancelling normals, is cut although one half
 *   turns over ({@link cutBowedQuad}).
 *
 * The result of this pass is for **serialization only**. Inserting a vertex into an
 * edge can leave a polygon a hair non-convex, so it must not be fed back into a boolean
 * — the same caveat `@jscad/modeling`'s own `insertTjunctions` carries.
 *
 * ## What it costs, and what `TODO/perf-001` changed (measured)
 *
 * `io-004` shipped this deliberately unoptimised — every open edge tested against every
 * welded corner in the solid, and a fresh `` `${ix},${iy},${iz}` `` string per vertex per
 * pass — and said so, because the sizes reachable then did not justify the code.
 * `perf-001` revisited it with numbers (`bench/results/2026-09-21-perf-001.md`), on an
 * Apple M4 Pro under Node 24, median of 20 runs:
 *
 * | solid | polygons | before | after |
 * |---|---|---|---|
 * | a `raspberrypi.bplus` | 217 | 1.71 ms | **0.39 ms** |
 * | 24 bodies (12 boards + 12 bolts) | 3,492 | 27.01 ms | **4.82 ms** |
 * | a sphere `segments: 96` ∪ a cube | 4,107 | 20.18 ms | **3.79 ms** |
 * | a sphere `segments: 192` ∪ a cube | 16,275 | 89.92 ms | **20.78 ms** |
 *
 * Two changes, both of which leave the **output identical** — proven vertex for vertex
 * and byte for byte across all ten shapes the two findings' specs cover, by
 * `bench/watertight-equivalence.mjs`:
 *
 * - **Corner identity is an integer, not a string.** {@link CornerIdentity} hashes the
 *   three rounded coordinates and compares them exactly on collision, so two vertices
 *   share an id precisely when the old string key would have matched. That turns the
 *   per-pass bookkeeping into array indexing; on the huge solid it was 15 ms a pass by
 *   itself.
 * - **A uniform spatial hash over the corners** ({@link CornerGrid}), walked along each
 *   open edge, instead of a scan over all of them. The old quadratic term reached 2.38 M
 *   candidate tests per pass on the huge solid.
 *
 * Ordering is preserved on purpose: hits are sorted by distance along the edge and then
 * by the order the corner was first walked, which is exactly what a stable sort over the
 * old insertion-ordered corner list produced. Two corners at the same distance therefore
 * still come out the same way round, and the written file does not shift by a byte.
 *
 * @module core/kernel/watertight
 */

import modeling from '@jscad/modeling'
// The snap `generalize` runs first, which leaves faces out. The package does not export it alone.
import snapPolygons from '@jscad/modeling/src/operations/modifiers/snapPolygons.js'

import { cleanFlatFaces, triangulateFace } from './flatFaces.js'

const { geometries, measurements } = modeling
// The typings describe `modifiers.generalize` as its module; at run time it is the function the
// serializers call.
const generalize = /** @type {(options: object, solid: Geom3) => Geom3} */ (/** @type {any} */ (modeling.modifiers).generalize)

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */

/**
 * Enough passes for an inserted vertex to open up a junction that was hidden behind it,
 * and a hard stop so a pathological solid cannot spin here. Every shape measured so far
 * settles in two.
 */
const MAX_PASSES = 8

/**
 * The most unmatched side walks {@link closeLeftoverLoops} works on. A boolean's leftovers are a
 * handful (91 on the worst of `TODO/FIND-core-091`'s 80 thread cuts); a surface with more is open
 * for another reason, an imported scan with a ragged edge, say, and the search for a loop's own
 * corners is quadratic in its length: 29 s on a 20,000-side boundary before this cap.
 */
const MAX_OPEN_SIDES = 512

/**
 * Make a solid watertight for export: insert a vertex wherever one face's corner sits
 * in the middle of another face's edge.
 *
 * Returns a **new** solid; the input is never modified. A solid with nothing to repair
 * comes back with the same polygons, vertex for vertex.
 *
 * @param {Geom3} solid Evaluated kernel solid, in document millimetres.
 * @returns {Geom3} The same surface, with T-junction vertices inserted.
 */
export function makeWatertight(solid) {
  const sourcePolygons = geometries.geom3.toPolygons(solid)
  if (sourcePolygons.length === 0) return solid

  const epsilon = measurements.measureEpsilon(solid)
  if (!(epsilon > 0)) return solid
  // The radius inside which the serializer's own snap will fuse two corners; a vertex
  // that close to an edge is a corner of it as far as the written file is concerned.
  const tolerance = epsilon

  /** @type {{ vertices: Vec3[] }[]} */
  let polygons = sourcePolygons.map((polygon) => ({ vertices: polygon.vertices.slice() }))

  // Every vertex's welded identity, resolved ONCE for the whole repair. Inserting a
  // vertex only ever re-uses a corner that already exists, so no pass can invent a new
  // identity — which is what lets the per-pass work below be array indexing instead of
  // string building (`TODO/perf-001`; see the module comment's Performance section).
  const identity = new CornerIdentity(epsilon)
  /** @type {number[][]} Per polygon, its vertices' corner ids — spliced alongside `vertices`. */
  let ids = polygons.map((polygon) => polygon.vertices.map((vertex) => identity.idOf(vertex)))
  const cornerCount = identity.size
  const grid = new CornerGrid(cornerCount, tolerance)

  // Before any edge is tested (`TODO/io-031`): corners closer than the weld radius that the
  // snap grid still keeps apart, because they straddle a cell boundary, become one corner.
  // A corner on the bounding box moves only onto a corner on the same box faces, so the box —
  // which the serializer's grid hangs on — does not change by a bit (`TODO/FIND-core-089`).
  const box = boxFacesOf(polygons, ids, cornerCount)
  let inserted = fuseNearCorners(polygons, ids, cornerCount, tolerance, grid, box)

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    // One representative coordinate per welded corner, and the order it was first
    // walked in — the same first-seen-wins rule, and the same ordering, the previous
    // `Map`-based pass had, because both are still read in polygon-then-corner order.
    /** @type {(Vec3 | undefined)[]} */
    const representative = new Array(cornerCount)
    const order = new Int32Array(cornerCount).fill(-1)
    let seen = 0
    // How often each directed edge is walked. A closed surface walks every edge once
    // each way, so an edge whose reverse is walked fewer times is an open side.
    /** @type {Map<number, number>} Keyed by `from * cornerCount + to`. */
    const directed = new Map()
    for (let index = 0; index < polygons.length; index += 1) {
      const { vertices } = polygons[index]
      const polygonIds = ids[index]
      for (let corner = 0; corner < vertices.length; corner += 1) {
        const from = polygonIds[corner]
        const to = polygonIds[(corner + 1) % vertices.length]
        if (order[from] === -1) {
          representative[from] = vertices[corner]
          order[from] = seen
          seen += 1
        }
        const edge = from * cornerCount + to
        directed.set(edge, (directed.get(edge) ?? 0) + 1)
      }
    }
    grid.rebuild(representative)

    let insertedThisPass = 0
    for (let index = 0; index < polygons.length; index += 1) {
      const { vertices } = polygons[index]
      const polygonIds = ids[index]
      /** @type {Map<number, Vec3[]>} Edge start index → vertices to insert after it. */
      const insertions = new Map()
      for (let corner = 0; corner < vertices.length; corner += 1) {
        const next = (corner + 1) % vertices.length
        const from = polygonIds[corner]
        const to = polygonIds[next]
        if ((directed.get(to * cornerCount + from) ?? 0) >= (directed.get(from * cornerCount + to) ?? 0)) continue
        const found = cornersOnEdge(vertices[corner], vertices[next], from, to, representative, order, grid, tolerance)
        if (found.length > 0) insertions.set(corner, found)
      }
      if (insertions.size === 0) continue

      /** @type {Vec3[]} */
      const repaired = []
      /** @type {number[]} */
      const repairedIds = []
      for (let corner = 0; corner < vertices.length; corner += 1) {
        repaired.push(vertices[corner])
        repairedIds.push(polygonIds[corner])
        const extra = insertions.get(corner)
        if (!extra) continue
        for (const vertex of extra) {
          repaired.push(vertex)
          repairedIds.push(identity.idOf(vertex))
        }
        insertedThisPass += extra.length
      }
      polygons[index] = { vertices: repaired }
      ids[index] = repairedIds
    }

    inserted += insertedThisPass
    if (insertedThisPass === 0) break
  }

  // A face can now visit one corner twice — fused onto itself, or given the same corner on
  // two sides of an acute angle — so it is split into the simple loops it walks.
  const split = splitAtRepeatedCorners(polygons, ids)
  // A strip that split left folded back on its neighbour goes before the cleanup below, which would
  // cut the neighbour into triangles that no longer walk the strip's sides in a row
  // (`TODO/FIND-core-159`).
  if (split > 0) inserted += split + releasePinchedEdges(polygons, ids, cornerCount, tolerance)

  // A gap the weld left open is closed below, after the sliver cleanup, which can first pull its two
  // ends farther apart than that pass reaches. Kept for a second try (`TODO/FIND-core-161`).
  const early = sidesBalance(ids) ? null : { polygons: polygons.slice(), ids: ids.map((polygonIds) => polygonIds.slice()) }
  inserted += cleanAndClose(polygons, ids, cornerCount, box, tolerance)
  if (early !== null && !sidesBalance(ids)) {
    const closedFirst = closeLeftoverLoops(early.polygons, early.ids, cornerCount, tolerance)
    if (closedFirst > 0 && sidesBalance(early.ids)) {
      const changed = cleanAndClose(early.polygons, early.ids, cornerCount, box, tolerance)
      if (sidesBalance(early.ids)) {
        inserted += closedFirst + changed
        polygons = early.polygons
        ids = early.ids
      }
    }
  }

  // A needle the serializer's snap flattens to a line is not written, and what it leaves open is
  // closed there by a pass that cannot see the cuts below (`TODO/FIND-core-161`).
  inserted += joinFlattenedFaces(polygons, ids, cornerCount, epsilon)
  // The file is triangles: a quad must not be cut along a side the surface already has
  // (`TODO/FIND-core-159`).
  inserted += turnQuads(polygons, ids, cornerCount, tolerance)
  // Nor may it leave out a face whose corner normals cancel (`TODO/FIND-core-160`). Last, because
  // the answer depends on each face's exact corners in their final order.
  inserted += splitVanishingFaces(polygons, ids, cornerCount, epsilon)

  // `inserted` also counts corners fused, faces dropped and loops split: the polygons changed.
  if (inserted === 0) return solid
  // `toPolygons` above already applied the solid's lazy transforms, so the rebuilt
  // solid starts from an identity transform. Copying `solid.transforms` onto it would
  // apply the user's move, rotation or scale a second time.
  return geometries.geom3.create(polygons)
}

/**
 * The passes of {@link makeWatertight} that follow the T-junction repair: clean the flat faces of
 * slivers, take out what pinches a side, close what is still open. Mutates `polygons` and `ids`.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @param {BoxFaces} box
 * @param {number} tolerance
 * @returns {number} How much changed (0 when nothing did).
 */
function cleanAndClose(polygons, ids, cornerCount, box, tolerance) {
  let changed = 0
  // The surface is closed now, at the serializer's weld. A flat face a boolean cut into sweep
  // strips thinner than a slicer's own weld is triangulated afresh from its outline
  // (`TODO/FIND-io-032`, and `flatFaces.js` for why). A corner on the bounding box goes there only
  // as it may here: where every box face it lies on is still held (`TODO/FIND-core-090`).
  const cleaned = cleanFlatFaces(polygons, ids, cornerCount, box.faces, tolerance)
  // Collapsing a short outline side can make a neighbour visit one corner twice.
  if (cleaned > 0) changed += cleaned + splitAtRepeatedCorners(polygons, ids)

  // A corner the T-junction pass put on two lines that leave one corner at an acute angle
  // pinches four faces onto one short edge (`TODO/FIND-io-033`): it comes off the line it
  // only sat near.
  changed += releasePinchedEdges(polygons, ids, cornerCount, tolerance)

  // What a boolean's own sweep left open on a flat face, which no pass above can see
  // (`TODO/FIND-core-091`): it does nothing to a surface that is already closed.
  const closed = closeLeftoverLoops(polygons, ids, cornerCount, tolerance)
  changed += closed
  // The sliver cleanup above gives up on a surface that is still open, so the caps of a cut this
  // last pass closed keep their sweep strips (`TODO/FIND-core-096`): it runs again on the closed
  // surface. A corner that closed a gap can also have put four faces on a side
  // (`TODO/FIND-core-163`), cleaned or not. A surface that pass left alone is not touched again.
  if (closed > 0) {
    const again = cleanFlatFaces(polygons, ids, cornerCount, box.faces, tolerance)
    if (again > 0) changed += again + splitAtRepeatedCorners(polygons, ids)
    changed += releasePinchedEdges(polygons, ids, cornerCount, tolerance)
  }
  return changed
}

/**
 * What is still open about a solid's surface (`TODO/ai-007`, the assistant's printability
 * check): undirected edges not walked exactly once each way, located by their midpoints.
 *
 * Corners are welded by the same snap-grid identity {@link makeWatertight} uses — the radius
 * the STL serializer is about to fuse over — so "open" here means open in the written file.
 * Run it on `makeWatertight(solid)` to ask about the export rather than about the kernel's
 * raw T-junctions, which the export repairs.
 *
 * What is counted is the sides of the triangles the file holds, not of the polygons
 * (`TODO/FIND-core-161`): {@link writtenTriangles} cuts each face as the serializer does, so a quad's
 * diagonal on a side the surface already has reads as the side of four faces it is written as.
 *
 * A face the serializer's snap leaves out ({@link leftOutOfFile}) is the one thing that cut cannot show,
 * and whether its sides end up open depends on what the serializer's own T-junction pass does next: it
 * closes over a needle snapped to a line, and not over one whose outline crosses itself
 * (`TODO/core-207`). So where a face is left out of a surface that is closed otherwise, the triangles
 * counted are the ones `generalize` hands the serializer, not a prediction of them. A surface already
 * open is reported as it stands, which on an unrepaired solid includes T-junctions that pass would close.
 *
 * @param {Geom3} solid
 * @param {{ limit?: number }} [options] `limit`: how many locations to return (default 5).
 * @returns {{ openEdges: number, where: Vec3[] }}
 */
export function openEdgesOf(solid, options = {}) {
  const limit = options.limit ?? 5
  const polygons = geometries.geom3.toPolygons(solid)
  if (polygons.length === 0) return { openEdges: 0, where: [] }
  const epsilon = measurements.measureEpsilon(solid)
  if (!(epsilon > 0)) return { openEdges: 0, where: [] }
  const surface = openSidesOf(polygons, epsilon, limit)
  if (surface.openEdges > 0 || !polygons.some(({ vertices }) => leftOutOfFile(vertices, epsilon))) return surface
  return openSidesOf(geometries.geom3.toPolygons(generalize({ snap: true, triangulate: true }, solid)), epsilon, limit)
}

/**
 * The sides not walked exactly once each way, over the triangles faces are cut into.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number} epsilon The serializer's snap.
 * @param {number} limit How many locations to return.
 * @returns {{ openEdges: number, where: Vec3[] }}
 */
function openSidesOf(polygons, epsilon, limit) {
  const identity = new CornerIdentity(epsilon)
  /** @type {number[]} Three corner ids a triangle. */
  const triangles = []
  /** @type {Vec3[]} Corner id → a coordinate of it. */
  const representative = []
  for (const { vertices } of polygons) writtenTriangles(vertices, identity, representative, triangles)
  const cornerCount = identity.size
  /** @type {Map<number, { uses: number, net: number, from: number, to: number }>} */
  const edges = new Map()
  for (let first = 0; first < triangles.length; first += 3) {
    for (let corner = 0; corner < 3; corner += 1) {
      const from = triangles[first + corner]
      const to = triangles[first + ((corner + 1) % 3)]
      const lo = Math.min(from, to)
      const hi = Math.max(from, to)
      const key = lo * cornerCount + hi
      const entry = edges.get(key)
      if (entry === undefined) edges.set(key, { uses: 1, net: from < to ? 1 : -1, from: lo, to: hi })
      else {
        entry.uses += 1
        entry.net += from < to ? 1 : -1
      }
    }
  }
  let openEdges = 0
  /** @type {Vec3[]} */
  const where = []
  for (const entry of edges.values()) {
    if (entry.uses === 2 && entry.net === 0) continue
    openEdges += 1
    if (where.length >= limit) continue
    const a = representative[entry.from]
    const b = representative[entry.to]
    where.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  return { openEdges, where }
}

/**
 * Add the triangles the serializer writes for one face, as corner ids: a quad is cut along its first
 * diagonal, and a face of more corners round the snapped mean of its corners (`triangulatePolygons`
 * in `@jscad/modeling`). A triangle with two corners in one cell is a line in the file and is left out.
 *
 * @param {Vec3[]} vertices
 * @param {CornerIdentity} identity
 * @param {Vec3[]} representative Corner id → a coordinate of it; filled in here.
 * @param {number[]} triangles Added to.
 */
function writtenTriangles(vertices, identity, representative, triangles) {
  /** @type {number[]} */
  const ring = []
  for (const vertex of vertices) {
    const id = identity.idOf(vertex)
    representative[id] ??= vertex
    if (ring[ring.length - 1] !== id) ring.push(id)
  }
  // A side the weld collapses to a point is not a side of the written file.
  while (ring.length > 1 && ring[ring.length - 1] === ring[0]) ring.pop()
  const n = ring.length
  if (n < 3) return
  /** @param {number} a @param {number} b @param {number} c */
  const add = (a, b, c) => {
    if (a !== b && b !== c && c !== a) triangles.push(a, b, c)
  }
  if (n <= 4) {
    add(ring[0], ring[1], ring[2])
    if (n === 4) add(ring[0], ring[2], ring[3])
    return
  }
  const { epsilon } = identity
  let x = 0
  let y = 0
  let z = 0
  for (const id of ring) {
    x += identity.x[id] * epsilon
    y += identity.y[id] * epsilon
    z += identity.z[id] * epsilon
  }
  /** @type {Vec3} */
  const middle = [x / n, y / n, z / n]
  const hub = identity.idOf(middle)
  representative[hub] ??= middle
  for (let corner = 0; corner < n; corner += 1) add(hub, ring[corner], ring[(corner + 1) % n])
}

/**
 * Fuse corners that lie within `tolerance` of each other but in different snap cells
 * (`TODO/io-031`). Mutates `polygons` and `ids` in place.
 *
 * ## Why the snap grid alone is not enough
 *
 * The corner identity is a cell of the serializer's snap grid, and a grid keeps two points
 * a hair apart in different cells whenever a cell boundary runs between them. A boolean
 * against a dense mesh makes many such pairs: every one of the mesh's triangle planes cuts
 * the cutter's faces, and two nearly parallel planes cut it along lines a fraction of a weld
 * radius apart. Measured on `FIND-io-031`'s 32,320-triangle scan with a cube cut through
 * it, every edge the T-junction pass left open had a pair like that at one end — 0.55 to
 * 0.97 ε apart, never closer than float noise and never farther than ε. The T-junction test
 * cannot help, by design: it refuses a corner within `tolerance` of an edge's endpoint, so
 * it never splits an edge into a piece shorter than the weld. The two corners stay distinct,
 * the snap writes them a grid step apart, and the sliver between them is a hole on one side
 * and a doubled face on the other — what CuraEngine reports as *overlapping faces*.
 *
 * ## What it does
 *
 * A corner within `tolerance` of an earlier one is given that corner's identity **and its
 * coordinate** (an existing vertex array, so nothing new is invented), which the serializer
 * then snaps identically. A side that now joins a corner to itself is dropped, and a polygon
 * left with fewer than three corners goes with it, exactly as the serializer's own snap would
 * drop them. A polygon the fuse makes visit one corner twice is left to
 * {@link splitAtRepeatedCorners}.
 *
 * The radius is `tolerance` — the weld radius the rest of the module already uses — and was
 * measured against `√2 × tolerance`, the radius that would also swallow every corner the
 * T-junction test's along-the-side endpoint clearance ignores. The larger radius opened a hole
 * the smaller one does not (the tilted-cutter case in `watertightDense.spec.js`: fusing a corner
 * 1.36 ε away collapsed a small face whose side closed a long, thin triangle), and once the
 * loop split exists it closes nothing the smaller one leaves open.
 *
 * Merging is greedy against corners that were not themselves merged, so a run of points each
 * within `tolerance` of the next cannot collapse along its length. A corner on the bounding
 * box never moves the box: `measureEpsilon` is derived from it, and a box shrunk by a hair
 * would move every cell of the serializer's grid out from under this module's identities. So
 * such a corner fuses only onto a corner whose coordinate lies on every box face it lies on
 * (`TODO/FIND-core-089`): a gear's cap lies on the box, and every corner on it used to be fixed.
 * Those corners are visited first so that their neighbours merge onto them.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids.
 * @param {number} cornerCount
 * @param {number} tolerance
 * @param {CornerGrid} grid Reused for the neighbour search; rebuilt here.
 * @param {BoxFaces} box From {@link boxFacesOf}: which box faces each corner lies on.
 * @returns {number} How many polygon corners were moved or dropped (0 when nothing fused).
 */
function fuseNearCorners(polygons, ids, cornerCount, tolerance, grid, box) {
  const { faces } = box
  /** @type {(Vec3 | undefined)[]} */
  const representative = new Array(cornerCount)
  /** @type {number[]} Corner ids in the order first walked. */
  const walked = []
  for (let index = 0; index < polygons.length; index += 1) {
    const { vertices } = polygons[index]
    const polygonIds = ids[index]
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const id = polygonIds[corner]
      if (representative[id] === undefined) {
        representative[id] = vertices[corner]
        walked.push(id)
      }
    }
  }

  grid.rebuild(representative)
  const { items, counts, size } = grid
  const root = new Int32Array(cornerCount).fill(-1)
  const toleranceSquared = tolerance * tolerance
  let fused = 0
  for (const id of [...walked.filter((id) => faces[id] !== 0), ...walked.filter((id) => faces[id] === 0)]) {
    root[id] = id
    // The box faces this corner's vertices touch; the corner it moves onto must lie on all of them.
    const held = faces[id]
    const vertex = /** @type {Vec3} */ (representative[id])
    // The grid's cell is at least 4 × tolerance, so the 3 × 3 × 3 block around a corner's
    // cell holds every corner within tolerance of it.
    const cx = grid.axisCell(vertex[0], 0)
    const cy = grid.axisCell(vertex[1], 1)
    const cz = grid.axisCell(vertex[2], 2)
    let best = -1
    let bestDistance = Infinity
    for (let z = Math.max(0, cz - 1); z <= Math.min(size[2] - 1, cz + 1); z += 1) {
      for (let y = Math.max(0, cy - 1); y <= Math.min(size[1] - 1, cy + 1); y += 1) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(size[0] - 1, cx + 1); x += 1) {
          const cell = (z * size[1] + y) * size[0] + x
          for (let slot = counts[cell]; slot < counts[cell + 1]; slot += 1) {
            const other = items[slot]
            // Only a corner already settled as its own root: no chains, no cycles.
            if (other === id || root[other] !== other) continue
            const there = /** @type {Vec3} */ (representative[other])
            const dx = there[0] - vertex[0]
            const dy = there[1] - vertex[1]
            const dz = there[2] - vertex[2]
            const distance = dx * dx + dy * dy + dz * dz
            if (distance > toleranceSquared || distance >= bestDistance) continue
            if (held !== 0 && (boxFacesAt(there, box) & held) !== held) continue
            best = other
            bestDistance = distance
          }
        }
      }
    }
    if (best !== -1) {
      root[id] = best
      fused += 1
    }
  }
  if (fused === 0) return 0

  let changed = 0
  /** @type {number[]} Polygons a fuse left with fewer than three corners. */
  const emptied = []
  for (let index = 0; index < polygons.length; index += 1) {
    const polygonIds = ids[index]
    if (polygonIds.every((id) => root[id] === id)) continue
    const { vertices } = polygons[index]
    /** @type {Vec3[]} */
    const kept = []
    /** @type {number[]} */
    const keptIds = []
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const id = root[polygonIds[corner]]
      if (keptIds.length > 0 && keptIds[keptIds.length - 1] === id) continue
      kept.push(id === polygonIds[corner] ? vertices[corner] : /** @type {Vec3} */ (representative[id]))
      keptIds.push(id)
    }
    while (keptIds.length > 1 && keptIds[keptIds.length - 1] === keptIds[0]) {
      kept.pop()
      keptIds.pop()
    }
    changed += vertices.length - kept.length + 1
    polygons[index] = { vertices: kept }
    ids[index] = keptIds
    if (kept.length < 3) emptied.push(index)
  }
  for (let at = emptied.length - 1; at >= 0; at -= 1) {
    polygons.splice(emptied[at], 1)
    ids.splice(emptied[at], 1)
  }
  return changed
}

/**
 * Split every polygon that visits a corner more than once into the simple loops it walks,
 * and drop the loops of fewer than three corners (`TODO/io-031`). Mutates `polygons` and
 * `ids` in place.
 *
 * Two things make such a polygon, both measured on `FIND-io-031`'s scans. A fuse can turn
 * `A, B, C, B′` into `A, B, C, B`. And the T-junction pass, near the apex of a face's acute
 * corner (about 10° in the case measured), finds one corner within `tolerance` of *both*
 * sides and inserts it into each, giving `P, Q, R, S, Q`. Triangulated whole, either puts
 * four triangles on one edge — `Q → P` from the face itself and `P → Q` from its fold, on
 * top of the two neighbours — which is the *overlapping faces* CuraEngine reports.
 *
 * Splitting at the repeat is exact: every directed side is kept, in a loop of its own. A
 * two-corner loop is a side walked out and straight back (`P → Q → P`), whose two directed
 * sides cancel each other, so dropping it leaves the surface's edge balance unchanged and
 * removes only the zero-width spike. What remains of `P, Q, R, S, Q` is the triangle
 * `Q, R, S`, and the neighbours that also received `Q` close up against it.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @returns {number} How many polygons were split or dropped.
 */
function splitAtRepeatedCorners(polygons, ids) {
  let changed = 0
  /** @type {{ vertices: Vec3[] }[]} */
  const extraPolygons = []
  /** @type {number[][]} */
  const extraIds = []
  let kept = 0
  for (let index = 0; index < polygons.length; index += 1) {
    const polygonIds = ids[index]
    if (!hasRepeatedCorner(polygonIds)) {
      polygons[kept] = polygons[index]
      ids[kept] = polygonIds
      kept += 1
      continue
    }
    changed += 1
    // Walk the corners on a stack; whenever a corner already on the stack comes round
    // again, everything above it is a closed loop, and is cut off as one.
    const { vertices } = polygons[index]
    /** @type {number[]} Positions into `vertices`, in walk order. */
    const stack = []
    /** @type {Map<number, number>} Corner id → its depth on the stack. */
    const depth = new Map()
    /** @param {number[]} loop */
    const emit = (loop) => {
      if (loop.length < 3) return
      extraPolygons.push({ vertices: loop.map((at) => vertices[at]) })
      extraIds.push(loop.map((at) => polygonIds[at]))
    }
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const id = polygonIds[corner]
      const seen = depth.get(id)
      if (seen === undefined) {
        depth.set(id, stack.length)
        stack.push(corner)
        continue
      }
      const loop = stack.splice(seen)
      for (const at of loop) depth.delete(polygonIds[at])
      emit(loop)
      depth.set(id, stack.length)
      stack.push(corner)
    }
    emit(stack)
  }
  polygons.length = kept
  ids.length = kept
  for (let at = 0; at < extraPolygons.length; at += 1) {
    polygons.push(extraPolygons[at])
    ids.push(extraIds[at])
  }
  return changed
}

/**
 * Undo a T-junction insertion that pinched four faces onto one edge (`TODO/FIND-io-033`).
 * Mutates `polygons` and `ids` in place. Exported for its spec; {@link makeWatertight} runs it
 * last.
 *
 * ## The defect
 *
 * Measured on the 96,600-triangle scan of `bench/results/2026-11-15-io-031.md` with a cube cut
 * through it: two scan triangles cross the pocket's flat ceiling along lines that leave one
 * corner `o` about 33° apart. A corner `w` 1.4 µm from `o` lies exactly on the first line, and so
 * 0.78 µm off the second, inside the 0.87 µm weld. The T-junction pass therefore inserts `w` into
 * the second line's two faces as well as the first line's. Each face is consistent with its
 * partner across its own line, but the side `w`–`o` ends up walked twice each way: four faces on
 * one edge, which no fuse can reach (the side is longer than the weld) and no loop split sees (no
 * face visits a corner twice).
 *
 * ## What it does
 *
 * For each side walked more than once in one direction, it looks for two faces `P` and `Q` that
 * walk the same three corners in reverse, `a → w → b` and `b → w → a`, with the over-walked side
 * among them, and takes `w` out of both. Their sides `a → w → b` cancel `b → w → a` exactly, and
 * the `a → b` and `b → a` that replace them cancel each other, so no other edge's balance changes,
 * and the side `w`–`o` keeps only the faces that genuinely meet there. No coordinate moves.
 *
 * It is bounded by the T-junction test itself. `w` must be a corner {@link cornersOnEdge} would
 * have inserted into `a`–`b` (within `tolerance` of the line and `tolerance` clear of both ends),
 * so the surface moves by less than the weld and the removal is only the reverse of an insertion.
 * Where more than one pair qualifies, the one whose line `w` lies farthest from goes first, since
 * that is the insertion the test was least sure of. A face of three corners is never reduced (it
 * would leave nothing), and a removal that would walk a side some other face already walks is
 * refused.
 *
 * ## A sliver folded onto itself (`TODO/FIND-core-103`)
 *
 * A side can also be walked twice each way with no corner to take out: two of its four faces are
 * one sliver and its exact reverse, lying on each other. When no corner qualifies and the side is
 * walked at least twice each way, such a pair is dropped ({@link foldedSliverPair} says what
 * qualifies: both faces within `tolerance` wide, and the box kept bit for bit). The side keeps one
 * face each way, and no other side's balance changes.
 *
 * ## A strip folded back along a chain of sides (`TODO/FIND-core-159`)
 *
 * The first two repairs take out one corner, or a pair that is reversed whole. A strip whose sides
 * run back along two or more of a neighbour's is neither: its last corner cannot be taken out,
 * because the side that would replace it is the strip's own far side, already walked. When nothing
 * else qualifies, the strip is joined to that neighbour ({@link foldedStrip} says what qualifies).
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, with no corner repeated.
 * @param {number} cornerCount
 * @param {number} tolerance The serializer's weld radius, mm.
 * @returns {number} How many polygons lost a corner or were dropped (0 when nothing was pinched).
 */
export function releasePinchedEdges(polygons, ids, cornerCount, tolerance) {
  /** @type {Map<number, number>} How often each directed side is walked, keyed `from * cornerCount + to`. */
  const directed = new Map()
  /** @type {number[]} Undirected keys `lo * cornerCount + hi` of sides walked more than once one way. */
  const pinched = []
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      if (from === to) continue
      const edge = from * cornerCount + to
      const uses = (directed.get(edge) ?? 0) + 1
      directed.set(edge, uses)
      if (uses === 2) pinched.push(Math.min(from, to) * cornerCount + Math.max(from, to))
    }
  }
  if (pinched.length === 0) return 0

  /** @type {Map<number, Set<number>>} Corner id → polygons that visit it, for the pinched sides' ends. */
  const visitors = new Map()
  for (const key of pinched) {
    visitors.set(Math.floor(key / cornerCount), new Set())
    visitors.set(key % cornerCount, new Set())
  }
  for (let index = 0; index < ids.length; index += 1) {
    for (const id of ids[index]) visitors.get(id)?.add(index)
  }

  /** @param {number} from @param {number} to */
  const walked = (from, to) => directed.get(from * cornerCount + to) ?? 0
  /** @param {number} from @param {number} to @param {number} by */
  const tally = (from, to, by) => directed.set(from * cornerCount + to, walked(from, to) + by)

  let changed = 0
  /** @type {Set<number>} Polygons dropped as a folded sliver pair. */
  const gone = new Set()
  /** @type {{ min: Vec3, max: Vec3 } | undefined} */
  let box
  for (const key of new Set(pinched)) {
    const low = Math.floor(key / cornerCount)
    const high = key % cornerCount
    while (walked(low, high) > 1 || walked(high, low) > 1) {
      const best = pinchedPair(polygons, ids, visitors, walked, low, high, tolerance)
      if (best === null) {
        // No corner to take out: perhaps a folded sliver pair (`TODO/FIND-core-103`).
        if (walked(low, high) < 2 || walked(high, low) < 2) break
        box ??= boxOfPolygons(polygons)
        const fold = foldedSliverPair(polygons, ids, visitors, gone, low, tolerance, box)
        // Or a strip folded back along several sides of one neighbour (`TODO/FIND-core-159`).
        const strip = fold === null ? foldedStrip(polygons, ids, visitors, walked, gone, low, high, tolerance, box) : null
        if (fold === null && strip === null) break
        /** @param {number} index @param {number} by */
        const tallySides = (index, by) => {
          const polygonIds = ids[index]
          for (let corner = 0; corner < polygonIds.length; corner += 1) tally(polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length], by)
        }
        const dropped = fold ?? [/** @type {FoldedStrip} */ (strip).strip]
        for (const index of dropped) {
          gone.add(index)
          tallySides(index, -1)
          for (const id of ids[index]) visitors.get(id)?.delete(index)
        }
        if (strip !== null) {
          const { neighbour, chain } = strip
          tallySides(neighbour, -1)
          polygons[neighbour] = { vertices: polygons[neighbour].vertices.filter((_, at) => !chain.includes(ids[neighbour][at])) }
          ids[neighbour] = ids[neighbour].filter((id) => !chain.includes(id))
          tallySides(neighbour, 1)
          for (const id of chain) visitors.get(id)?.delete(neighbour)
        }
        changed += 2
        continue
      }
      const { corner, a, b, faces } = best
      const visiting = /** @type {Set<number>} */ (visitors.get(corner))
      for (const index of faces) {
        const at = ids[index].indexOf(corner)
        ids[index].splice(at, 1)
        const vertices = polygons[index].vertices.slice()
        vertices.splice(at, 1)
        polygons[index] = { vertices }
        visiting.delete(index)
      }
      tally(a, corner, -1)
      tally(corner, b, -1)
      tally(b, corner, -1)
      tally(corner, a, -1)
      tally(a, b, 1)
      tally(b, a, 1)
      changed += 2
    }
  }
  if (gone.size > 0) {
    let kept = 0
    for (let index = 0; index < polygons.length; index += 1) {
      if (gone.has(index)) continue
      polygons[kept] = polygons[index]
      ids[kept] = ids[index]
      kept += 1
    }
    polygons.length = kept
    ids.length = kept
  }
  return changed
}

/**
 * Two faces of a side walked twice each way that are one sliver folded onto itself
 * (`TODO/FIND-core-103`), or `null` when there are none.
 *
 * ## The defect
 *
 * A right-hand M16 buttress rod cut from a block: the BSP boolean leaves, on the block's top face,
 * a needle triangle 18 mm long and 80 nm wide lying along the side where two cap polygons meet,
 * together with a second triangle that walks the same corners the other way round (its third
 * corner is 30 nm from the first's, inside the weld). The two cancel each other side for side, so
 * the surface balances and every pass above leaves it, but the long side has four faces: the two
 * cap polygons and the pair. The export then writes one edge used four times.
 *
 * ## What qualifies
 *
 * - The two faces walk the same corners in exactly reverse order. Their sides cancel each other,
 *   so dropping both changes no side's balance.
 * - Each is a sliver: twice its area over its longest side, its width, is within `tolerance`.
 *   Something wider is real surface, and is never dropped.
 * - The side keeps a face each way (the caller asks only while it has two each way).
 * - No corner of theirs holds the bounding box alone, so the box stays the same bit for bit.
 *
 * Where several pairs qualify, the first in polygon order goes, so the result does not depend on
 * anything but the input. No coordinate moves.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {Map<number, Set<number>>} visitors Holds `corner`, without the polygons in `gone`.
 * @param {Set<number>} gone Polygons already dropped.
 * @param {number} corner One end of the pinched side.
 * @param {number} tolerance
 * @param {{ min: Vec3, max: Vec3 }} box The polygons' box before anything was dropped.
 * @returns {[number, number] | null}
 */
function foldedSliverPair(polygons, ids, visitors, gone, corner, tolerance, box) {
  const around = [.../** @type {Set<number>} */ (visitors.get(corner))].sort((x, y) => x - y)
  for (let i = 0; i < around.length; i += 1) {
    const first = around[i]
    if (!isSliver(polygons[first].vertices, tolerance)) continue
    for (let j = i + 1; j < around.length; j += 1) {
      const second = around[j]
      if (!walksInReverse(ids[first], ids[second])) continue
      if (!isSliver(polygons[second].vertices, tolerance)) continue
      if (holdsBox(polygons, gone, [first, second], box)) continue
      return [first, second]
    }
  }
  return null
}

/**
 * A strip {@link releasePinchedEdges} can join to the face it is folded back on.
 *
 * @typedef {object} FoldedStrip
 * @property {number} strip Index of the polygon to drop.
 * @property {number} neighbour Index of the polygon it lies along.
 * @property {number[]} chain The corners `neighbour` loses: every corner of the strip but two.
 */

/**
 * A face of the side `low`–`high` that is a strip folded back along two or more sides in a row of
 * one neighbour (`TODO/FIND-core-159`), or `null` when there is none.
 *
 * ## The defect
 *
 * Measured on the unions of overlapping spheres, cylinders and boxes. Where a curved part leaves a
 * flat face almost along one of its own edges, a run of corners 6 to 35 ε apart lies on one line to
 * within the weld. The T-junction pass inserts the run into every open side along that line, one
 * polygon gets it on both of its long sides, and {@link splitAtRepeatedCorners} cuts that polygon
 * into real surface and a strip `a, w₁ … wₙ, b` 0.2 to 1.4 ε wide. The strip walks back along
 * `b … a` of the large face beside it, while the facets of the curved part and small slivers walk
 * the same sides rightly, so each side of the chain has four faces.
 *
 * ## What qualifies
 *
 * - The strip's corners are `a, w₁ … wₙ, b`, and the neighbour walks all of them, in a row, the
 *   other way: `b, wₙ … w₁, a`.
 * - Every `w` lies between `a` and `b`, and within `2 × tolerance` of the line between them, at both
 *   polygons' own coordinates ({@link alongSide}). A corner gets into a strip by lying within
 *   `tolerance` of a line, and a strip has one on either side, so that is as wide as one can be:
 *   the two parts of the finding's case 137 alone leave one 1.42 ε wide. A wider one is real surface.
 *   How near `w` is to an end does not matter (`TODO/FIND-core-163`, 0.76 ε): the clearance
 *   {@link offsetFromSide} keeps is for a side about to be made, and a join makes none.
 * - The strip's remaining side is shared: another face walks it the other way. Where none does, the
 *   surface is open there, and that is not this pass's to close.
 * - The neighbour has a corner besides these, so it is still a polygon.
 * - The box stays the same bit for bit.
 *
 * Joined, the neighbour walks `b → a` straight, which is the strip's own remaining side. The strip's
 * other sides and the neighbour's cancel, so each side of the chain loses one face each way, no
 * side gains one, and no balance changes. No coordinate moves, and no surface either: every corner
 * of the strip is one of the neighbour's, so the two lie on each other. The first that qualifies in
 * polygon order goes.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {Map<number, Set<number>>} visitors Holds `low` and `high`, without the polygons in `gone`.
 * @param {(from: number, to: number) => number} walked How often a directed side is walked.
 * @param {Set<number>} gone Polygons already dropped.
 * @param {number} low
 * @param {number} high
 * @param {number} tolerance
 * @param {{ min: Vec3, max: Vec3 }} box The polygons' box before anything was dropped.
 * @returns {FoldedStrip | null}
 */
function foldedStrip(polygons, ids, visitors, walked, gone, low, high, tolerance, box) {
  const reach = 2 * tolerance
  const atHigh = /** @type {Set<number>} */ (visitors.get(high))
  const around = [.../** @type {Set<number>} */ (visitors.get(low))].filter((index) => atHigh.has(index)).sort((x, y) => x - y)
  for (const strip of around) {
    const stripIds = ids[strip]
    const n = stripIds.length
    for (let last = 0; last < n; last += 1) {
      // The strip read from the far end of its remaining side, `b → a`: a, w₁ … wₙ, b.
      const walk = stripIds.map((_, step) => (last + 1 + step) % n)
      const run = walk.map((at) => stripIds[at])
      const chain = run.slice(1, -1)
      // The pinched side must be one of the chain's, not the side that stays.
      const lowAt = run.indexOf(low)
      const highAt = run.indexOf(high)
      if (Math.abs(lowAt - highAt) !== 1) continue
      if (walked(run[0], run[n - 1]) < walked(run[n - 1], run[0])) continue
      const points = walk.map((at) => polygons[strip].vertices[at])
      if (!points.slice(1, -1).every((point) => alongSide(points[0], point, points[n - 1], reach) !== null)) continue
      for (const neighbour of around) {
        const neighbourIds = ids[neighbour]
        const size = neighbourIds.length
        if (neighbour === strip || size <= n) continue
        const start = neighbourIds.indexOf(run[n - 1])
        if (start === -1 || !run.every((id, step) => neighbourIds[(start + n - 1 - step) % size] === id)) continue
        const { vertices } = polygons[neighbour]
        const from = vertices[start]
        const to = vertices[(start + n - 1) % size]
        if (!chain.every((_, step) => alongSide(from, vertices[(start + 1 + step) % size], to, reach) !== null)) continue
        const rest = { vertices: vertices.filter((_, at) => !chain.includes(neighbourIds[at])) }
        if (holdsBox(polygons, gone, [strip, neighbour], box, rest)) continue
        return { strip, neighbour, chain }
      }
    }
  }
  return null
}

/**
 * Whether `second` walks the corners of `first` in exactly the reverse order.
 *
 * @param {number[]} first
 * @param {number[]} second
 * @returns {boolean}
 */
function walksInReverse(first, second) {
  const n = first.length
  if (n < 3 || second.length !== n) return false
  const at = second.indexOf(first[0])
  if (at < 0) return false
  for (let k = 1; k < n; k += 1) if (second[(at - k + n) % n] !== first[k]) return false
  return true
}

/**
 * Whether a flat polygon is no wider than `tolerance`: twice its area over its longest side.
 *
 * @param {Vec3[]} vertices
 * @param {number} tolerance
 * @returns {boolean}
 */
function isSliver(vertices, tolerance) {
  const [x, y, z] = newellOf(vertices)
  const area = Math.hypot(x, y, z) / 2
  let longest = 0
  for (let corner = 0; corner < vertices.length; corner += 1) {
    const a = vertices[corner]
    const b = vertices[(corner + 1) % vertices.length]
    longest = Math.max(longest, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
  }
  return longest > 0 && (2 * area) / longest <= tolerance
}

/**
 * Whether dropping `drop` (and what is in `gone`), and adding `instead` when given, would change the
 * bounding box: only when one of their corners lies on it, and then by measuring what is left.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {Set<number>} gone
 * @param {number[]} drop
 * @param {{ min: Vec3, max: Vec3 }} box
 * @param {{ vertices: Vec3[] }} [instead] What replaces a dropped polygon.
 * @returns {boolean}
 */
function holdsBox(polygons, gone, drop, box, instead) {
  const touches = drop.some((index) =>
    polygons[index].vertices.some((vertex) => [0, 1, 2].some((axis) => vertex[axis] === box.min[axis] || vertex[axis] === box.max[axis]))
  )
  if (!touches) return false
  const left = polygons.filter((_, index) => !gone.has(index) && !drop.includes(index))
  if (instead) left.push(instead)
  return !boxIs(left, box)
}

/**
 * The best pair of faces {@link releasePinchedEdges} can take a corner out of for the pinched
 * side `low`–`high`, or `null` when none qualifies.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {Map<number, Set<number>>} visitors
 * @param {(from: number, to: number) => number} walked
 * @param {number} low
 * @param {number} high
 * @param {number} tolerance
 * @returns {{ corner: number, a: number, b: number, faces: [number, number] } | null}
 */
function pinchedPair(polygons, ids, visitors, walked, low, high, tolerance) {
  /** @type {{ corner: number, a: number, b: number, faces: [number, number] } | null} */
  let best = null
  let bestOffset = -1
  for (const [corner, other] of [
    [low, high],
    [high, low],
  ]) {
    const around = [.../** @type {Set<number>} */ (visitors.get(corner))]
    for (const first of around) {
      const firstIds = ids[first]
      if (firstIds.length < 4) continue
      const at = firstIds.indexOf(corner)
      const a = firstIds[(at - 1 + firstIds.length) % firstIds.length]
      const b = firstIds[(at + 1) % firstIds.length]
      if (a !== other && b !== other) continue
      // The sides the removal makes must be new to the surface.
      if (a === b || walked(a, b) > 0 || walked(b, a) > 0) continue
      const { vertices } = polygons[first]
      const offset = offsetFromSide(
        vertices[(at - 1 + firstIds.length) % firstIds.length],
        vertices[at],
        vertices[(at + 1) % firstIds.length],
        tolerance
      )
      if (offset < 0 || offset <= bestOffset) continue
      for (const second of around) {
        if (second === first) continue
        const secondIds = ids[second]
        if (secondIds.length < 4) continue
        const there = secondIds.indexOf(corner)
        if (secondIds[(there - 1 + secondIds.length) % secondIds.length] !== b) continue
        if (secondIds[(there + 1) % secondIds.length] !== a) continue
        best = { corner, a, b, faces: [first, second] }
        bestOffset = offset
        break
      }
    }
  }
  return best
}

/**
 * How far `point` lies from the segment `start`→`end`, when it is a corner the T-junction pass
 * would insert there: within `tolerance` of the line and `tolerance` clear of both ends, the
 * test {@link cornersOnEdge} applies. `-1` when it is not.
 *
 * @param {Vec3} start
 * @param {Vec3} point
 * @param {Vec3} end
 * @param {number} tolerance
 * @returns {number} Perpendicular distance in mm, or -1.
 */
function offsetFromSide(start, point, end, tolerance) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  if (lengthSquared === 0) return -1
  const margin = tolerance / Math.sqrt(lengthSquared)
  if (margin >= 0.5) return -1
  const along = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / lengthSquared
  if (along <= margin || along >= 1 - margin) return -1
  const offX = start[0] + dx * along - point[0]
  const offY = start[1] + dy * along - point[1]
  const offZ = start[2] + dz * along - point[2]
  const offset = Math.sqrt(offX * offX + offY * offY + offZ * offZ)
  return offset > tolerance ? -1 : offset
}

/**
 * Start a quad one corner later where the serializer would cut it along a side the surface already
 * has (`TODO/FIND-core-159`). Mutates `polygons` and `ids` in place.
 *
 * The serializer writes a quad as two triangles split along its first diagonal, corner 0 to corner
 * 2 (a polygon of more corners is split round a point of its own, so only a quad can do this).
 * Measured on the unions of overlapping parts: slivers about a weld wide lie on one line, and a
 * quad `721, 55, 11, 54` there had the 15 mm side 721–11 of two other faces as its diagonal. Every
 * side of the polygons was walked once each way, so {@link openEdgesOf} read 0, and in the file that
 * side had four triangles.
 *
 * Only where the quad starts changes, so the same quad is cut along its other diagonal. That one
 * must be no side and no other quad's cut either, and must not turn over a triangle wider than the
 * weld (the quad would have to be dented); otherwise the quad is left as it was. Exported for its
 * spec; {@link makeWatertight} runs it last but for
 * {@link splitVanishingFaces}.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @param {number} tolerance
 * @returns {number} How many quads were turned.
 */
export function turnQuads(polygons, ids, cornerCount, tolerance) {
  /** @param {number} a @param {number} b */
  const keyOf = (a, b) => Math.min(a, b) * cornerCount + Math.max(a, b)
  /** @type {Map<number, number>} The cut a quad gets → how many quads get it. */
  const cuts = new Map()
  for (const polygonIds of ids) {
    if (polygonIds.length !== 4) continue
    const key = keyOf(polygonIds[0], polygonIds[2])
    cuts.set(key, (cuts.get(key) ?? 0) + 1)
  }
  if (cuts.size === 0) return 0
  /** @type {Set<number>} The sides that are also a cut. */
  const taken = new Set()
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const key = keyOf(polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length])
      if (cuts.has(key)) taken.add(key)
    }
  }
  /** @param {number} key */
  const doubled = (key) => taken.has(key) || /** @type {number} */ (cuts.get(key)) > 1
  /** @type {number[]} */
  const stuck = []
  for (let index = 0; index < ids.length; index += 1) {
    if (ids[index].length === 4 && doubled(keyOf(ids[index][0], ids[index][2]))) stuck.push(index)
  }
  if (stuck.length === 0) return 0

  /** @type {Set<number>} */
  const sides = new Set()
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) sides.add(keyOf(polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length]))
  }
  let turned = 0
  for (const index of stuck) {
    const [a, b, c, d] = ids[index]
    const now = keyOf(a, c)
    // An earlier turn may have freed it.
    if (!doubled(now)) continue
    const next = keyOf(b, d)
    if (sides.has(next) || (cuts.get(next) ?? 0) > 0) continue
    const [p, q, r, s] = polygons[index].vertices
    const normal = newellOf(polygons[index].vertices)
    const sound = [
      [q, r, s],
      [q, s, p],
    ].every((triangle) => facesOrSliver(triangle, normal, tolerance))
    if (!sound) continue
    polygons[index] = { vertices: [q, r, s, p] }
    ids[index] = [b, c, d, a]
    cuts.set(now, /** @type {number} */ (cuts.get(now)) - 1)
    cuts.set(next, 1)
    turned += 1
  }
  return turned
}

/**
 * Whether the serializer's snap leaves a face out of the file: `generalize`'s own `snapPolygons`, run on
 * that face alone, behind a quick answer for the faces it plainly keeps. The one place this module decides
 * it (`TODO/core-207`: a rule written to match the serializer's missed two kinds of face).
 *
 * It drops a polygon whose `poly3.measureArea` is no more than `√3/4 × ε²`, which is meant for a sliver the
 * snap closed. Three kinds of face with somewhere to be are dropped with them:
 *
 * - **Corner normals that cancel** (`TODO/FIND-core-160`). `measureArea` measures along the polygon's plane,
 *   whose normal is the sum of a unit normal per corner, however little the outline bends there. A side with
 *   corners inserted a hair inside it has a unit normal the wrong way at each of them, so three such corners
 *   cancel the three a triangle has. Measured on a union of four parts: a flat 4.48 mm² cap.
 * - **Corners exactly along a side** (`TODO/core-207`). The turn there is a rounding error, 1e-16, and it is
 *   scaled to a unit normal all the same, pointing anywhere. Measured on case 455 of `TODO/core-209`: a 7 by
 *   12 mm wall with five of them along its top read 9e-15 mm².
 * - **An outline that crosses itself** (`TODO/core-207`). Measured on a wing cut across its span: a needle
 *   0.2 mm long whose two middle corners snap one step either side of its long side. Its two halves turn
 *   opposite ways, 222 steps² each, and the area is exactly 0. It is no line, so the serializer's
 *   T-junction pass cannot close over it.
 *
 * @param {Vec3[]} vertices
 * @param {number} epsilon The serializer's snap, `measureEpsilon` of the whole solid.
 * @returns {boolean}
 */
function leftOutOfFile(vertices, epsilon) {
  return !turnsOneWay(vertices, epsilon) && snapPolygons(epsilon, [geometries.poly3.create(vertices)]).length === 0
}

/**
 * Whether the file leaves a face out ({@link leftOutOfFile}) that is more than a line once snapped, so that
 * its sides would be left open. A line is {@link joinFlattenedFaces}' work. A triangle is one or the other.
 *
 * @param {Vec3[]} vertices
 * @param {number} epsilon The serializer's snap.
 * @returns {boolean}
 */
function vanishesInFile(vertices, epsilon) {
  return vertices.length > 3 && leftOutOfFile(vertices, epsilon) && !isFlattened(vertices, epsilon)
}

/**
 * Whether a polygon's snapped corners all plainly turn the way its outline does, so that its corner
 * normals cannot cancel: the quick answer for almost every face, with no allocation, before
 * {@link leftOutOfFile} runs the serializer's own measure. `false` only means "measure it", as for a face
 * with a corner exactly along a side, whose normal is noise (`TODO/core-207`).
 *
 * Every corner normal within 25.8° (`cos² ≥ 0.81`) of the Newell vector puts their sum there too,
 * whose largest component is then on an axis at most 54.8° + 25.8° from the Newell vector. So the
 * serializer measures at least `cos 80.6° > 0.16` of the true area, and that must clear its limit.
 *
 * @param {Vec3[]} vertices
 * @param {number} epsilon
 * @returns {boolean}
 */
function turnsOneWay(vertices, epsilon) {
  const n = vertices.length
  // In whole steps of the snap grid, from the first corner.
  const ox = Math.round(vertices[0][0] / epsilon)
  const oy = Math.round(vertices[0][1] / epsilon)
  const oz = Math.round(vertices[0][2] / epsilon)
  let nx = 0
  let ny = 0
  let nz = 0
  // The first round sums the outline's Newell vector, the second holds each corner against it.
  for (let round = 0; round < 2; round += 1) {
    const length2 = nx * nx + ny * ny + nz * nz
    // Twice the area, squared, against twice the limit (√3/4 of a grid step squared) over 0.16.
    if (round === 1 && !(length2 > 30)) return false
    let ax = 0
    let ay = 0
    let az = 0
    let bx = Math.round(vertices[1][0] / epsilon) - ox
    let by = Math.round(vertices[1][1] / epsilon) - oy
    let bz = Math.round(vertices[1][2] / epsilon) - oz
    for (let corner = 0; corner < n; corner += 1) {
      const next = vertices[(corner + 2) % n]
      const cx = Math.round(next[0] / epsilon) - ox
      const cy = Math.round(next[1] / epsilon) - oy
      const cz = Math.round(next[2] / epsilon) - oz
      if (round === 0) {
        // The snap closed this side, so the serializer sees other corners than these.
        if (ax === bx && ay === by && az === bz) return false
        nx += ay * bz - az * by
        ny += az * bx - ax * bz
        nz += ax * by - ay * bx
      } else {
        const ux = bx - ax
        const uy = by - ay
        const uz = bz - az
        const vx = cx - ax
        const vy = cy - ay
        const vz = cz - az
        const x = uy * vz - uz * vy
        const y = uz * vx - ux * vz
        const z = ux * vy - uy * vx
        const along = x * nx + y * ny + z * nz
        if (along <= 0 || along * along < 0.81 * (x * x + y * y + z * z) * length2) return false
      }
      ax = bx
      ay = by
      az = bz
      bx = cx
      by = cy
      bz = cz
    }
  }
  return true
}

/**
 * Cut every face the serializer would leave out ({@link vanishesInFile}) into triangles, which it
 * keeps (`TODO/FIND-core-160`, `TODO/core-207`). Mutates `polygons` and `ids` in place.
 *
 * The triangles use the face's own corners, all of them and no others ({@link triangulateFace}), so
 * the outline, and with it every neighbour's side, stays as it was. A new side is never one the
 * surface already has, nor the diagonal the serializer cuts a quad along, which would put four
 * triangles on it (see {@link turnQuads}). A strip narrower than the weld may be bowed so that one half
 * is turned over, which that refuses; a quad then goes to {@link cutBowedQuad}. A face that cannot be
 * cut either way is left as it was, and {@link openEdgesOf} then reports it. Exported for its spec; {@link makeWatertight} runs it last.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, with no corner repeated.
 * @param {number} cornerCount
 * @param {number} epsilon The serializer's snap.
 * @returns {number} How many faces were cut.
 */
export function splitVanishingFaces(polygons, ids, cornerCount, epsilon) {
  let split = 0
  // Triangles are appended, and never vanish themselves.
  const count = polygons.length
  for (let index = 0; index < count; index += 1) {
    const { vertices } = polygons[index]
    if (!vanishesInFile(vertices, epsilon)) continue
    const loop = ids[index]
    const own = new Set(loop)
    if (own.size !== loop.length) continue
    /** @type {Set<number>} */
    const chords = new Set()
    const take = (/** @type {number} */ from, /** @type {number} */ to) => {
      if (own.has(from) && own.has(to)) chords.add(Math.min(from, to) * cornerCount + Math.max(from, to))
    }
    for (const polygonIds of ids) {
      for (let corner = 0; corner < polygonIds.length; corner += 1) take(polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length])
      // Another quad's cut; its own is gone once it is cut here.
      if (polygonIds.length === 4 && polygonIds !== loop) take(polygonIds[0], polygonIds[2])
    }
    const normal = newellOf(vertices)
    const length = Math.hypot(normal[0], normal[1], normal[2])
    /** @type {Vec3[]} */
    const coordinates = new Array(cornerCount)
    loop.forEach((id, at) => {
      coordinates[id] = vertices[at]
    })
    const flat = length > 0 ? triangulateFace([loop], coordinates, [normal[0] / length, normal[1] / length, normal[2] / length], chords) : null
    const triangles = flat ?? cutBowedQuad(loop, coordinates, normal, chords, epsilon)
    if (triangles === null) continue
    const pieces = triangles.map((triangle) => ({ vertices: triangle.map((id) => coordinates[id]) }))
    polygons[index] = pieces[0]
    ids[index] = triangles[0]
    polygons.push(...pieces.slice(1))
    ids.push(...triangles.slice(1))
    split += 1
  }
  return split
}

/**
 * Cut a quad along a diagonal the surface does not have, where one half may be turned over by less
 * than the weld (`TODO/FIND-core-161`), or `null`. Measured on the union of a rounded box and a ball:
 * a strip 1.2 mm long and 0.4 ε wide, two of whose corner normals point up and two down. No choice of
 * triangles keeps both facing its way; nor does one for a needle whose outline crosses itself
 * (`TODO/core-207`). It takes the rule {@link turnQuads} has: a half turned over
 * must be no wider than the weld. Neither half may be one the snap flattens, which the file leaves out.
 *
 * @param {number[]} loop
 * @param {Vec3[]} coordinates Per corner id.
 * @param {Vec3} normal The quad's Newell vector.
 * @param {Set<number>} chords Sides the cut must not be, `min * coordinates.length + max`.
 * @param {number} epsilon The serializer's snap.
 * @returns {number[][] | null}
 */
function cutBowedQuad(loop, coordinates, normal, chords, epsilon) {
  if (loop.length !== 4) return null
  for (let start = 0; start < 2; start += 1) {
    const [a, b, c, d] = [0, 1, 2, 3].map((step) => loop[(start + step) % 4])
    if (chords.has(Math.min(a, c) * coordinates.length + Math.max(a, c))) continue
    const halves = [
      [a, b, c],
      [a, c, d],
    ]
    const sound = halves.every((half) => {
      const triangle = half.map((id) => coordinates[id])
      return !isFlattened(triangle, epsilon) && facesOrSliver(triangle, normal, epsilon)
    })
    if (sound) return halves
  }
  return null
}

/**
 * Whether a triangle faces the way `normal` does, or is no wider than `tolerance`.
 *
 * @param {Vec3[]} triangle @param {Vec3} normal @param {number} tolerance
 * @returns {boolean}
 */
function facesOrSliver(triangle, normal, tolerance) {
  const own = newellOf(triangle)
  return own[0] * normal[0] + own[1] * normal[1] + own[2] * normal[2] > 0 || isSliver(triangle, tolerance)
}

/**
 * Whether the serializer's snap puts all of a face's corners on one line, so that the face is not
 * written. Allocation-free: it runs once per polygon of every exported solid.
 *
 * @param {Vec3[]} vertices
 * @param {number} epsilon The serializer's snap.
 * @returns {boolean}
 */
function isFlattened(vertices, epsilon) {
  // In whole steps of the snap grid, from the first corner.
  const ox = Math.round(vertices[0][0] / epsilon)
  const oy = Math.round(vertices[0][1] / epsilon)
  const oz = Math.round(vertices[0][2] / epsilon)
  let ax = 0
  let ay = 0
  let az = 0
  for (let corner = 1; corner < vertices.length; corner += 1) {
    const bx = Math.round(vertices[corner][0] / epsilon) - ox
    const by = Math.round(vertices[corner][1] / epsilon) - oy
    const bz = Math.round(vertices[corner][2] / epsilon) - oz
    if (ax === 0 && ay === 0 && az === 0) {
      ax = bx
      ay = by
      az = bz
    } else if (ay * bz !== az * by || az * bx !== ax * bz || ax * by !== ay * bx) return false
  }
  return true
}

/**
 * Give the corners of a needle the serializer will not write to the face along its long side, and drop
 * it (`TODO/FIND-core-161`). Mutates `polygons` and `ids` in place.
 *
 * `generalize` drops a face its snap flattens to a line, and then closes the sides that opens with
 * JSCAD's own T-junction pass, which does what this does. But that comes after {@link turnQuads}, so
 * nothing looks at the quads it makes: measured on one colour of a cylinder, a ball and a box, the
 * needle `a, p, c` went into the triangle beside it, and the quad that made was cut along a side two
 * other faces share. Done here, the later passes see the faces the file will have.
 *
 * The needle's sides cancel: its long side `a → c` meets the neighbour's `c → a`, which becomes the
 * needle's other sides, so every other side keeps its faces. No corner moves, and the surface moves by
 * less than the weld. A needle is left as it is where no face lies along its long side, or where an end
 * holds a box face that the neighbour's does not.
 *
 * A neighbour that already has one of the corners between would visit it twice, and the triangles the
 * serializer cuts round a middle point would then put four on one side (`TODO/core-189`). Measured on a
 * wing cut across its span: the needle `a, c, p` lies folded back on the end of a face `p, …, c, a`, 0.9 ε
 * wide there. So what the join makes is split into the simple loops it walks ({@link splitAtRepeatedCorners}),
 * here `p, …, c`: a side walked out and straight back goes, and every other side keeps its faces. A
 * neighbour without such a corner is taken first, and a join that would change the bounding box is refused.
 * Exported for its spec.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, with no corner repeated.
 * @param {number} cornerCount
 * @param {number} epsilon The serializer's snap.
 * @returns {number} How many faces went: the needles joined, and a neighbour that was a needle's exact reverse.
 */
export function joinFlattenedFaces(polygons, ids, cornerCount, epsilon) {
  /** @type {Set<number>} */
  const flat = new Set()
  for (let index = 0; index < polygons.length; index += 1) if (isFlattened(polygons[index].vertices, epsilon)) flat.add(index)
  if (flat.size === 0) return 0

  const box = boxOfPolygons(polygons)
  /** @type {Set<number>} */
  const ends = new Set()
  for (const index of flat) for (const id of ids[index]) ends.add(id)
  /** @type {Map<number, number[]>} Directed side between two needle corners → the faces that walk it. */
  const walkers = new Map()
  /** @param {number} index */
  const enter = (index) => {
    const polygonIds = ids[index]
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      if (!ends.has(from) || !ends.has(to)) continue
      const key = from * cornerCount + to
      const list = walkers.get(key)
      if (list === undefined) walkers.set(key, [index])
      else if (!list.includes(index)) list.push(index)
    }
  }
  for (let index = 0; index < ids.length; index += 1) enter(index)

  /** @type {Set<number>} */
  const gone = new Set()
  for (const needle of flat) {
    // A neighbour that was this needle's exact reverse took it along.
    if (gone.has(needle)) continue
    const { vertices } = polygons[needle]
    const needleIds = ids[needle]
    const n = needleIds.length
    let long = 0
    let longest = -1
    for (let corner = 0; corner < n; corner += 1) {
      const from = vertices[corner]
      const to = vertices[(corner + 1) % n]
      const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
      if (length <= longest) continue
      long = corner
      longest = length
    }
    // The long side runs `a → c`; the rest of the needle runs back from `c` to `a`.
    const a = needleIds[long]
    const c = needleIds[(long + 1) % n]
    const between = Array.from({ length: n - 2 }, (_, step) => (long + 2 + step) % n)
    const held = [boxFacesAt(vertices[long], box), boxFacesAt(vertices[(long + 1) % n], box)]
    /** @type {{ neighbour: number, at: number, repeats: boolean } | null} */
    let chosen = null
    for (const neighbour of walkers.get(c * cornerCount + a) ?? []) {
      if (neighbour === needle || gone.has(neighbour)) continue
      const near = polygons[neighbour].vertices
      const nearIds = ids[neighbour]
      const at = nearIds.findIndex((id, corner) => id === c && nearIds[(corner + 1) % nearIds.length] === a)
      if (at === -1) continue
      if ((held[0] & ~boxFacesAt(near[(at + 1) % near.length], box)) !== 0 || (held[1] & ~boxFacesAt(near[at], box)) !== 0) continue
      const repeats = between.some((corner) => nearIds.includes(needleIds[corner]))
      if (chosen === null || !repeats) chosen = { neighbour, at, repeats }
      if (!repeats) break
    }
    if (chosen === null) continue

    const { neighbour, at, repeats } = chosen
    const near = polygons[neighbour].vertices
    const nearIds = ids[neighbour]
    // A corner both faces have can be stored a rounding apart in them, and the split can keep either copy. The
    // needle's gives way to the neighbour's unless it lies on the bounding box; a join that still moves the box
    // is refused below.
    const middle = between.map((corner) => {
      const own = nearIds.indexOf(needleIds[corner])
      return own === -1 || boxFacesAt(vertices[corner], box) !== 0 ? vertices[corner] : near[own]
    })
    const loops = [{ vertices: [...near.slice(0, at + 1), ...middle, ...near.slice(at + 1)] }]
    const loopIds = [[...nearIds.slice(0, at + 1), ...between.map((corner) => needleIds[corner]), ...nearIds.slice(at + 1)]]
    if (repeats) {
      splitAtRepeatedCorners(loops, loopIds)
      if (holdsBox(polygons, gone, [needle, neighbour], box, { vertices: loops.flatMap((loop) => loop.vertices) })) continue
    }
    gone.add(needle)
    if (loops.length === 0) gone.add(neighbour)
    loops.forEach((loop, step) => {
      const index = step === 0 ? neighbour : polygons.length
      polygons[index] = loop
      ids[index] = loopIds[step]
      enter(index)
      // Part of a face can be a needle where all of it was not. The loop over `flat` visits what is added.
      if (repeats && isFlattened(loop.vertices, epsilon)) flat.add(index)
    })
  }
  if (gone.size === 0) return 0
  let kept = 0
  for (let index = 0; index < polygons.length; index += 1) {
    if (gone.has(index)) continue
    polygons[kept] = polygons[index]
    ids[kept] = ids[index]
    kept += 1
  }
  polygons.length = kept
  ids.length = kept
  return gone.size
}

/**
 * Close what a boolean's own sweep left open on a flat face (`TODO/FIND-core-091`). Mutates
 * `polygons` and `ids` in place. Exported for its spec; {@link makeWatertight} runs it last.
 *
 * ## The defect
 *
 * A thread subtracted from a block: `@jscad/modeling`'s BSP boolean splits the block's cap by the
 * planes of the cutter's thousands of thin triangles (planar, and closed on their own), and now and
 * then classifies or computes a fragment of the cap wrongly. Measured on the finding's 80-setting
 * sweep (20 still open after every pass above, 3-94 sides each) and on the three cuts the app's own
 * parts met: every side left open lies in a cap's plane, in one of five shapes.
 *
 * - **A thin loop.** A cap side `a → b` is met by the wall's `b → c → a`, `c` on the line to 1e-8 mm
 *   but 0.8 ε from the side's own `a` (inside the endpoint clearance the T-junction test keeps)
 *   and 1.0-1.8 ε from the representative of `a`'s corner (outside the fuse). The kernel had a cap
 *   triangle `a, c, a′` there, `a′` in `a`'s cell, which the loop split rightly drops as a spike
 *   (the M20 Acme hole, left hand).
 * - **A floating fragment.** A cap polygon sharing no side with anything: the M6 hole's 9 open
 *   sides are a quad and a pentagon lying over the thread's groove.
 * - **A missing fragment.** A hole in the cap, up to 0.18 mm² (the M16 buttress rod).
 * - **A side split at one end.** Two cap polygons that should share a side from a box corner write
 *   its far end as two to four corners 1-4 ε apart in neighbouring cells, so a sliver wedge up to
 *   7 mm long is walked round one way: 91 of the M4 square rod's 94.
 * - **A cap over the hole.** A corner the sweep put on the cap's outline 0.0117 mm outside the
 *   thread wall's straight top edge, so the cap reaches 1.57e-3 mm² over the hole (the app's M8
 *   cutter at 0.15 mm clearance).
 *
 * ## What it does
 *
 * Nothing at all on a surface whose sides all balance ({@link sidesBalance}, about 1.4 ms on an
 * 87,000-polygon cut scan): every shape that closed before comes back polygon for polygon, so
 * `bench/watertight-equivalence.mjs` is byte-identical. Nothing either on one with more than
 * {@link MAX_OPEN_SIDES} unmatched side walks. Otherwise the sides walked more often than
 * their reverse are chained into loops, and:
 *
 * 1. **A loop that closes by insertion is zipped**: a corner of the loop that lies within
 *    `tolerance` of another of its sides, strictly between that side's ends and in a cell of its
 *    own, is inserted there, as the T-junction pass inserts one, and kept only if the loop's sides
 *    then cancel each other. Nothing moves and no area is added. The insertion leaves out the
 *    endpoint clearance the T-junction test keeps: that clearance stops a piece shorter than the
 *    weld collapsing in the file, and here the corner is in a cell of its own, so the serializer
 *    writes it apart. A triangle that becomes a quad starts at the inserted corner, so the
 *    serializer's split along its first diagonal cannot be a zero-area triangle. Kept loop by loop.
 * 2. **The rest is all or nothing** ({@link patchFlatLoops}), on copies, in this order:
 *    - a loop with corners within `2 × tolerance` of one of its corners, or linked to it in steps
 *      that short and none farther than `4 × tolerance`, has them joined onto it, where that makes
 *      the loop's own sides cancel ({@link mergeShortLoopSides});
 *    - a polygon none of whose sides is shared is removed;
 *    - a loop whose corners lie in one plane, and whose rim polygons in that plane face the way
 *      the loop's fill would, is filled from its own corners ({@link flatFill});
 *    - a loop wound the way its plane's polygons face is carved out of them, and they are
 *      triangulated afresh ({@link flatCarve}).
 *
 *    These move corners (by at most `4 × tolerance`, onto a corner that exists) or change area, so
 *    they are kept only if then no side is walked more one way than the other, no side has other
 *    than two faces that had them before, and the bounding box is the same bit for bit. A surface
 *    open for some other reason (an imported sheet, a cube missing a face) comes back as it was.
 *
 * Nothing is invented: every corner written is one the kernel made. The volume of the closed result
 * is what the open one's measured volume could only approximate; measured against the cutter's own
 * volume (not the boolean's intersection, which repeats the same cap mistakes), the 20 fixed sweep
 * settings come out within 3e-6 of it, where before they were off by up to 4.4e-4.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, with no corner repeated.
 * @param {number} cornerCount
 * @param {number} tolerance The serializer's weld radius, mm.
 * @returns {number} How many polygons were changed, removed or added (0 when nothing was open).
 */
export function closeLeftoverLoops(polygons, ids, cornerCount, tolerance) {
  if (sidesBalance(ids)) return 0
  const open = excessSides(ids, cornerCount)
  if (open === null) return 0
  let walks = 0
  for (const count of open.values()) walks += count
  if (walks > MAX_OPEN_SIDES) return 0
  const zipped = zipThinLoops(polygons, ids, chainLoops(ids, cornerCount, open), tolerance)
  const excess = excessSides(ids, cornerCount)
  if (excess === null) return zipped
  return zipped + patchFlatLoops(polygons, ids, cornerCount, tolerance, excess)
}

/**
 * Whether every side is walked as often one way as the other, read without building a map: the
 * sum over every walk `from → to` of `h(from, to) − h(to, from)`, in 32-bit integers, is exactly 0
 * when every side balances, and is 0 for a side that does not with a chance of about 2⁻³² (and
 * then the surface is left as it was before `TODO/FIND-core-091`). On a closed 87,208-polygon cut
 * scan it costs 1.4 ms where the map {@link excessSides} builds costs 8.6.
 *
 * @param {number[][]} ids
 * @returns {boolean}
 */
function sidesBalance(ids) {
  let sum = 0
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      sum = (sum + sideHash(from, to) - sideHash(to, from)) | 0
    }
  }
  return sum === 0
}

/**
 * A 32-bit mix of a directed side's two corner ids.
 *
 * @param {number} from @param {number} to
 * @returns {number}
 */
function sideHash(from, to) {
  let h = Math.imul(from ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(to + 0x7f4a7c15, 0xc2b2ae35)
  h ^= h >>> 16
  h = Math.imul(h, 0x27d4eb2d)
  return h ^ (h >>> 15)
}

/**
 * One walk of a directed side that is walked more often than its reverse.
 *
 * @typedef {object} OpenSide
 * @property {number} from Corner id.
 * @property {number} to Corner id.
 * @property {number} polygon Index into `polygons`.
 * @property {number} corner Index of `from` in that polygon.
 */

/**
 * How many more times each directed side is walked than its reverse, for the sides where that is
 * more than none; `null` when the surface is closed.
 *
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @returns {Map<number, number> | null} Keyed `from * cornerCount + to`.
 */
function excessSides(ids, cornerCount) {
  /** @type {Map<number, number>} Undirected side `lo * cornerCount + hi` → walks lo→hi minus walks hi→lo. */
  const net = new Map()
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      if (from === to) continue
      const key = from < to ? from * cornerCount + to : to * cornerCount + from
      net.set(key, (net.get(key) ?? 0) + (from < to ? 1 : -1))
    }
  }
  /** @type {Map<number, number>} Directed side → how many of its walks are unmatched. */
  const excess = new Map()
  for (const [key, value] of net) {
    if (value === 0) continue
    const lo = Math.floor(key / cornerCount)
    const hi = key - lo * cornerCount
    if (value > 0) excess.set(lo * cornerCount + hi, value)
    else excess.set(hi * cornerCount + lo, -value)
  }
  return excess.size === 0 ? null : excess
}

/**
 * The walks {@link excessSides} counts, chained end to start into loops. Of the walks of one
 * directed side, the first ones met in polygon order are taken. A chain that does not come back to
 * its start is left out.
 *
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @param {Map<number, number>} excessOf Not modified.
 * @returns {OpenSide[][]}
 */
function chainLoops(ids, cornerCount, excessOf) {
  const excess = new Map(excessOf)
  /** @type {Map<number, OpenSide[]>} Corner → unmatched sides leaving it. */
  const leaving = new Map()
  for (let polygon = 0; polygon < ids.length; polygon += 1) {
    const polygonIds = ids[polygon]
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      const key = from * cornerCount + to
      const left = excess.get(key)
      if (left === undefined || left === 0) continue
      excess.set(key, left - 1)
      const list = leaving.get(from) ?? []
      list.push({ from, to, polygon, corner })
      leaving.set(from, list)
    }
  }
  /** @type {OpenSide[][]} */
  const loops = []
  /** @type {Set<OpenSide>} */
  const used = new Set()
  for (const sides of leaving.values()) {
    for (const first of sides) {
      if (used.has(first)) continue
      /** @type {OpenSide[]} */
      const loop = []
      /** @type {OpenSide | undefined} */
      let side = first
      while (side !== undefined && !used.has(side)) {
        used.add(side)
        loop.push(side)
        side = (leaving.get(side.to) ?? []).find((next) => !used.has(next))
      }
      if (loop[loop.length - 1].to === loop[0].from) loops.push(loop)
    }
  }
  return loops
}

/**
 * Step 1 of {@link closeLeftoverLoops}: insert each loop's corners into its own sides where they
 * lie on them, and keep the insertions of a loop only if its sides then cancel.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {OpenSide[][]} loops
 * @param {number} tolerance
 * @returns {number} How many polygons gained a corner.
 */
function zipThinLoops(polygons, ids, loops, tolerance) {
  /** @type {Map<number, Map<number, { id: number, vertex: Vec3 }[]>>} Polygon → corner → corners to insert after it. */
  const insertions = new Map()
  for (const loop of loops) {
    if (loop.length < 3) continue
    // The loop's corners as its own polygons walk them.
    const corners = loop.map((side) => ({ id: side.from, vertex: polygons[side.polygon].vertices[side.corner] }))
    /** @type {{ side: OpenSide, add: { id: number, vertex: Vec3 }[] }[]} */
    const planned = []
    for (const side of loop) {
      const { vertices } = polygons[side.polygon]
      const polygonIds = ids[side.polygon]
      const start = vertices[side.corner]
      const end = vertices[(side.corner + 1) % vertices.length]
      /** @type {[number, { id: number, vertex: Vec3 }][]} */
      const hits = []
      for (const candidate of corners) {
        if (candidate.id === side.from || candidate.id === side.to || polygonIds.includes(candidate.id)) continue
        if (hits.some(([, hit]) => hit.id === candidate.id)) continue
        const along = alongSide(start, candidate.vertex, end, tolerance)
        if (along !== null) hits.push([along, candidate])
      }
      if (hits.length === 0) continue
      hits.sort((left, right) => left[0] - right[0])
      planned.push({ side, add: hits.map(([, hit]) => hit) })
    }
    if (planned.length === 0) continue
    // Keep the loop's insertions only if its sides, split at them, all cancel.
    /** @type {Map<string, number>} */
    const balance = new Map()
    const tally = (/** @type {number} */ from, /** @type {number} */ to) => {
      const key = from < to ? `${from},${to}` : `${to},${from}`
      balance.set(key, (balance.get(key) ?? 0) + (from < to ? 1 : -1))
    }
    for (const side of loop) {
      const plan = planned.find((entry) => entry.side === side)
      const chain = [side.from, ...(plan ? plan.add.map((hit) => hit.id) : []), side.to]
      for (let at = 0; at + 1 < chain.length; at += 1) tally(chain[at], chain[at + 1])
    }
    if ([...balance.values()].some((value) => value !== 0)) continue
    for (const { side, add } of planned) {
      const byCorner = insertions.get(side.polygon) ?? new Map()
      byCorner.set(side.corner, add)
      insertions.set(side.polygon, byCorner)
    }
  }
  for (const [polygon, byCorner] of insertions) {
    const { vertices } = polygons[polygon]
    const polygonIds = ids[polygon]
    /** @type {Vec3[]} */
    const repaired = []
    /** @type {number[]} */
    const repairedIds = []
    let first = -1
    for (let corner = 0; corner < vertices.length; corner += 1) {
      repaired.push(vertices[corner])
      repairedIds.push(polygonIds[corner])
      for (const { id, vertex } of byCorner.get(corner) ?? []) {
        if (first === -1) first = repaired.length
        repaired.push(vertex)
        repairedIds.push(id)
      }
    }
    // A quad is written as two triangles split along its first diagonal; starting it at the
    // inserted corner keeps that corner off the far side of either triangle.
    if (repaired.length === 4 && first > 0) {
      repaired.push(...repaired.splice(0, first))
      repairedIds.push(...repairedIds.splice(0, first))
    }
    polygons[polygon] = { vertices: repaired }
    ids[polygon] = repairedIds
  }
  return insertions.size
}

/**
 * Where `point` lies along the segment `start`→`end` (0 to 1, exclusive), when it is within
 * `tolerance` of the segment; `null` when it is not.
 *
 * @param {Vec3} start
 * @param {Vec3} point
 * @param {Vec3} end
 * @param {number} tolerance
 * @returns {number | null}
 */
function alongSide(start, point, end, tolerance) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  if (!(lengthSquared > 0)) return null
  const along = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / lengthSquared
  if (!(along > 0 && along < 1)) return null
  const offX = start[0] + dx * along - point[0]
  const offY = start[1] + dy * along - point[1]
  const offZ = start[2] + dz * along - point[2]
  return offX * offX + offY * offY + offZ * offZ <= tolerance * tolerance ? along : null
}

/**
 * Step 2 of {@link closeLeftoverLoops}: join the corners a short side split, remove the polygons
 * that share no side, fill the flat holes and carve the flat overlaps, all on copies, and keep the
 * result only if the surface is then closed, no side gained other than two faces, and the box is
 * unchanged.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @param {number} tolerance
 * @param {Map<number, number>} excessOf From {@link excessSides}; not modified.
 * @returns {number} How many polygons were removed or added (0 when the result was not kept).
 */
function patchFlatLoops(polygons, ids, cornerCount, tolerance, excessOf) {
  const box = boxOfPolygons(polygons)
  const before = sideBalance(ids, cornerCount)
  // Everything below works on copies, and is kept only if it closes the surface.
  /** @type {{ vertices: Vec3[] }[]} */
  let nextPolygons = polygons.slice()
  /** @type {number[][]} */
  let nextIds = ids.slice()
  let changed = 0

  // A loop with a side no longer than twice the weld, whose sides all cancel once its two ends
  // are one corner: a side of two faces split at its end into two corners in neighbouring cells.
  let excess = /** @type {Map<number, number> | null} */ (excessOf)
  for (let round = 0; round < MAX_PASSES && excess !== null; round += 1) {
    const merged = mergeShortLoopSides(nextPolygons, nextIds, chainLoops(nextIds, cornerCount, excess), tolerance, box)
    if (merged === 0) break
    changed += merged
    const kept = nextIds.map((polygonIds) => polygonIds.length >= 3)
    nextPolygons = nextPolygons.filter((_, at) => kept[at])
    nextIds = nextIds.filter((_, at) => kept[at])
    changed += splitAtRepeatedCorners(nextPolygons, nextIds)
    excess = excessSides(nextIds, cornerCount)
  }

  // A polygon whose every side is walked more often than its reverse shares no side with the
  // surface. Taking one out uses up one walk of each of its sides, so a second polygon over the
  // same sides only goes if they are walked more than once too much.
  /** @type {Set<number>} */
  const floating = new Set()
  if (excess !== null) {
    const remaining = new Map(excess)
    for (let index = 0; index < nextIds.length; index += 1) {
      const polygonIds = nextIds[index]
      const keys = polygonIds.map((from, corner) => from * cornerCount + polygonIds[(corner + 1) % polygonIds.length])
      if (!keys.every((key) => (remaining.get(key) ?? 0) > 0)) continue
      for (const key of keys) remaining.set(key, /** @type {number} */ (remaining.get(key)) - 1)
      floating.add(index)
    }
  }
  if (floating.size > 0) {
    nextPolygons = nextPolygons.filter((_, at) => !floating.has(at))
    nextIds = nextIds.filter((_, at) => !floating.has(at))
    changed += floating.size
  }

  const left = excessSides(nextIds, cornerCount)
  const holes = left === null ? [] : chainLoops(nextIds, cornerCount, left)
  if (holes.length > 0) {
    /** @type {Set<number>} */
    const rim = new Set(holes.flatMap((loop) => loop.map((side) => side.from)))
    // Sides already in the surface between two rim corners: a fill must not add one again.
    /** @type {Set<number>} */
    const chords = new Set()
    for (const polygonIds of nextIds) {
      for (let corner = 0; corner < polygonIds.length; corner += 1) {
        const from = polygonIds[corner]
        const to = polygonIds[(corner + 1) % polygonIds.length]
        if (from !== to && rim.has(from) && rim.has(to)) chords.add(Math.min(from, to) * cornerCount + Math.max(from, to))
      }
    }
    /** @type {Set<number>} Polygons a carve replaces. */
    const carved = new Set()
    /** @type {{ vertices: Vec3[], ids: number[] }[]} */
    const added = []
    for (const loop of holes) {
      const fill = flatFill(nextPolygons, loop, cornerCount, tolerance, chords)
      if (fill !== null) {
        added.push(...fill)
        continue
      }
      const carve = flatCarve(nextPolygons, nextIds, loop, cornerCount, tolerance)
      if (carve === null || carve.members.some((index) => carved.has(index))) return 0
      for (const index of carve.members) carved.add(index)
      added.push(...carve.triangles)
      changed += carve.members.length
    }
    if (carved.size > 0) {
      nextPolygons = nextPolygons.filter((_, at) => !carved.has(at))
      nextIds = nextIds.filter((_, at) => !carved.has(at))
    }
    for (const triangle of added) {
      nextPolygons.push({ vertices: triangle.vertices })
      nextIds.push(triangle.ids)
    }
    changed += added.length
  }
  if (excessSides(nextIds, cornerCount) !== null) return 0
  // No side may end up with other than two faces, opposite ways, that did not have them before.
  const after = sideBalance(nextIds, cornerCount)
  if (after.strict > before.strict - before.unbalanced) return 0
  if (!boxIs(nextPolygons, box)) return 0
  polygons.length = 0
  ids.length = 0
  for (let at = 0; at < nextPolygons.length; at += 1) {
    polygons.push(nextPolygons[at])
    ids.push(nextIds[at])
  }
  return changed
}

/**
 * Join corners of an open loop that lie close together onto one of them, where that, and only
 * that, closes the loop. Mutates `polygons` and `ids`; a polygon left with fewer than three corners
 * keeps its slot with them, for the caller to drop.
 *
 * Measured on the M4 square rod of `TODO/FIND-core-091`: two cap polygons that should share a
 * 5 mm side from a corner of the box write its far end as two corners 1.0-1.8 ε apart, in
 * neighbouring cells (once, as four corners spread over 3.9 ε), so a sliver wedge is walked round
 * one way and nothing closes it. The fuse keeps to the weld radius (`io-031` measured √2 ε opening
 * a hole on a tilted cutter), so this reaches past it only here and only so far. For each corner
 * of the loop it tries the loop's corners within `2 × tolerance` of it, then the ones linked to it
 * by steps that short, none farther than `4 × tolerance`. A join is kept only if the loop's own
 * sides then all cancel, every corner that moves goes onto a coordinate on every box face it lies
 * on (the fuse's rule, `TODO/FIND-core-089`), and no polygon that keeps three corners is turned
 * over. Its caller keeps the result only if the whole surface then closes.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {OpenSide[][]} loops
 * @param {number} tolerance
 * @param {{ min: Vec3, max: Vec3 }} box
 * @returns {number} How many polygons were changed.
 */
function mergeShortLoopSides(polygons, ids, loops, tolerance, box) {
  const reach = 2 * tolerance
  /** @type {Map<number, number[]>} Corner → polygons using it, for the loops' corners. */
  const users = new Map()
  for (const loop of loops) for (const side of loop) users.set(side.from, [])
  for (let index = 0; index < ids.length; index += 1) {
    for (const id of new Set(ids[index])) users.get(id)?.push(index)
  }
  /** @type {Set<number>} Polygons a merge this round changed: a loop through one waits a round. */
  const touched = new Set()
  let changed = 0
  for (const loop of loops) {
    if (loop.some((side) => touched.has(side.polygon))) continue
    // The loop's corners, at the coordinates its own polygons give them.
    const corners = loop.map((side) => ({ id: side.from, at: polygons[side.polygon].vertices[side.corner] }))
    /** @param {Vec3} a @param {Vec3} b */
    const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    for (const keep of corners) {
      // The corners within reach of `keep`; failing that, every corner linked to it by steps
      // within reach, as long as none of them is more than twice that from it.
      const near = new Set(corners.filter((other) => other.id !== keep.id && apart(other.at, keep.at) <= reach).map((other) => other.id))
      const linked = new Set([keep.id])
      for (let grown = true; grown; ) {
        grown = false
        for (const other of corners) {
          if (linked.has(other.id) || apart(other.at, keep.at) > 2 * reach) continue
          if (!corners.some((member) => linked.has(member.id) && apart(member.at, other.at) <= reach)) continue
          linked.add(other.id)
          grown = true
        }
      }
      linked.delete(keep.id)
      let plan = near.size > 0 ? planMerge(polygons, ids, loop, users, near, keep.id, keep.at, box) : null
      if (plan === null && linked.size > near.size) plan = planMerge(polygons, ids, loop, users, linked, keep.id, keep.at, box)
      if (plan === null) continue
      if (plan.some(({ index }) => touched.has(index))) continue
      for (const { index, vertices: next, ids: nextIds } of plan) {
        polygons[index] = { vertices: next }
        ids[index] = nextIds
        touched.add(index)
      }
      changed += plan.length
      break
    }
  }
  return changed
}

/**
 * The polygons {@link mergeShortLoopSides} would rewrite to move the corners `drop` onto `keep` at
 * `there`, or `null` when the move does not close `loop`, would shrink the box, or would turn a
 * polygon over.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {OpenSide[]} loop
 * @param {Map<number, number[]>} users
 * @param {Set<number>} drop
 * @param {number} keep
 * @param {Vec3} there
 * @param {{ min: Vec3, max: Vec3 }} box
 * @returns {{ index: number, vertices: Vec3[], ids: number[] }[] | null}
 */
function planMerge(polygons, ids, loop, users, drop, keep, there, box) {
  /** @type {Map<string, number>} */
  const balance = new Map()
  for (const side of loop) {
    const from = drop.has(side.from) ? keep : side.from
    const to = drop.has(side.to) ? keep : side.to
    if (from === to) continue
    const key = from < to ? `${from},${to}` : `${to},${from}`
    balance.set(key, (balance.get(key) ?? 0) + (from < to ? 1 : -1))
  }
  if ([...balance.values()].some((value) => value !== 0)) return null
  const held = boxFacesAt(there, box)
  /** @type {{ index: number, vertices: Vec3[], ids: number[] }[]} */
  const plan = []
  /** @type {Set<number>} */
  const affected = new Set()
  for (const id of drop) for (const index of users.get(id) ?? []) affected.add(index)
  for (const index of affected) {
    const { vertices } = polygons[index]
    const polygonIds = ids[index]
    /** @type {Vec3[]} */
    const next = []
    /** @type {number[]} */
    const nextIds = []
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const moved = drop.has(polygonIds[corner])
      if (moved && (boxFacesAt(vertices[corner], box) & ~held) !== 0) return null
      const id = moved ? keep : polygonIds[corner]
      if (nextIds.length > 0 && nextIds[nextIds.length - 1] === id) continue
      next.push(moved ? there : vertices[corner])
      nextIds.push(id)
    }
    while (nextIds.length > 1 && nextIds[nextIds.length - 1] === nextIds[0]) {
      next.pop()
      nextIds.pop()
    }
    if (nextIds.length >= 3) {
      const old = newellOf(vertices)
      const now = newellOf(next)
      if (!(old[0] * now[0] + old[1] * now[1] + old[2] * now[2] > 0)) return null
    }
    plan.push({ index, vertices: next, ids: nextIds })
  }
  return plan
}

/**
 * How many undirected sides are not walked exactly twice, once each way (`strict`, the reading
 * {@link openEdgesOf} gives), and how many are walked more often one way than the other.
 *
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @returns {{ strict: number, unbalanced: number }}
 */
function sideBalance(ids, cornerCount) {
  /** @type {Map<number, number>} Undirected side `lo * cornerCount + hi` → how often it is walked. */
  const uses = new Map()
  /** @type {Map<number, number>} The same side → walks lo→hi minus walks hi→lo. */
  const net = new Map()
  for (const polygonIds of ids) {
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      if (from === to) continue
      const key = from < to ? from * cornerCount + to : to * cornerCount + from
      uses.set(key, (uses.get(key) ?? 0) + 1)
      net.set(key, (net.get(key) ?? 0) + (from < to ? 1 : -1))
    }
  }
  let strict = 0
  let unbalanced = 0
  for (const [key, count] of uses) {
    const value = /** @type {number} */ (net.get(key))
    if (value !== 0) unbalanced += 1
    if (count !== 2 || value !== 0) strict += 1
  }
  return { strict, unbalanced }
}

/**
 * Triangles that fill one open loop, wound against it, or `null` when it is not a hole in a flat
 * face: its corners must lie within `tolerance` of one plane, at least one polygon walking one of
 * its sides must lie in that plane, and every one that does must face the way the fill does. A rim
 * polygon that only meets the plane along its side (a thread wall standing on the cap) is allowed:
 * measured on the M6 ISO rod, left hand, a sliver gap 1.2 ε wide between the cap and a wall's foot.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {OpenSide[]} loop
 * @param {number} cornerCount
 * @param {number} tolerance
 * @param {Set<number>} chords Sides the fill must not add, `min * cornerCount + max`.
 * @returns {{ vertices: Vec3[], ids: number[] }[] | null}
 */
function flatFill(polygons, loop, cornerCount, tolerance, chords) {
  if (loop.length < 3) return null
  // The fill walks the loop backwards, at the coordinates its neighbours write.
  const corners = loop.map((side) => polygons[side.polygon].vertices[side.corner]).reverse()
  const cornerIds = loop.map((side) => side.from).reverse()
  if (new Set(cornerIds).size !== cornerIds.length) return null
  const normal = newellOf(corners)
  const length = Math.hypot(normal[0], normal[1], normal[2])
  if (!(length > 0)) return null
  /** @type {Vec3} */
  const unit = [normal[0] / length, normal[1] / length, normal[2] / length]
  const offset = unit[0] * corners[0][0] + unit[1] * corners[0][1] + unit[2] * corners[0][2]
  const onPlane = (/** @type {Vec3} */ v) => Math.abs(unit[0] * v[0] + unit[1] * v[1] + unit[2] * v[2] - offset) <= tolerance
  if (!corners.every(onPlane)) return null
  // A rim polygon in the plane must face the fill's way (the other way would be a fold), and at
  // least one must be in it. One that only meets the plane along its rim side is a wall standing
  // on the face, which is what the face ends at.
  let inPlane = 0
  for (const side of loop) {
    const { vertices } = polygons[side.polygon]
    if (!vertices.every(onPlane)) continue
    const own = newellOf(vertices)
    const ownLength = Math.hypot(own[0], own[1], own[2])
    if (!(ownLength > 0) || (own[0] * unit[0] + own[1] * unit[1] + own[2] * unit[2]) / ownLength < 1 - 1e-9) return null
    inPlane += 1
  }
  if (inPlane === 0) return null
  /** @type {Vec3[]} */
  const coordinates = new Array(cornerCount)
  cornerIds.forEach((id, at) => {
    coordinates[id] = corners[at]
  })
  const triangles = triangulateFace([cornerIds], coordinates, unit, chords)
  if (triangles === null) return null
  return triangles.map((triangle) => ({ ids: triangle, vertices: triangle.map((id) => coordinates[id]) }))
}

/**
 * The other way to close a flat loop: when it is wound the way the face it lies on is, the face
 * covers its region once too often, so the region is taken out of the face's polygons that walk its
 * sides and they are triangulated afresh. `null` when the loop is not flat, no polygon in its plane
 * faces its way, or what is left is not a clean outline that {@link triangulateFace} can fill.
 *
 * Measured on `TODO/FIND-core-091`'s M8 cutter at 0.15 mm clearance: a corner the boolean's sweep put
 * on the cap's outline 0.0117 mm outside the thread wall's straight top edge, so the cap reached
 * 1.57e-3 mm² over the hole and its far side was the wall's edge, walked one way only.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {OpenSide[]} loop
 * @param {number} cornerCount
 * @param {number} tolerance
 * @returns {{ members: number[], triangles: { vertices: Vec3[], ids: number[] }[] } | null}
 */
function flatCarve(polygons, ids, loop, cornerCount, tolerance) {
  if (loop.length < 3) return null
  const corners = loop.map((side) => polygons[side.polygon].vertices[side.corner])
  const normal = newellOf(corners)
  const length = Math.hypot(normal[0], normal[1], normal[2])
  if (!(length > 0)) return null
  /** @type {Vec3} */
  const unit = [normal[0] / length, normal[1] / length, normal[2] / length]
  const offset = unit[0] * corners[0][0] + unit[1] * corners[0][1] + unit[2] * corners[0][2]
  const onPlane = (/** @type {Vec3} */ v) => Math.abs(unit[0] * v[0] + unit[1] * v[1] + unit[2] * v[2] - offset) <= tolerance
  if (!corners.every(onPlane)) return null
  /** @type {number[]} */
  const members = []
  for (const side of loop) {
    if (members.includes(side.polygon)) continue
    const { vertices } = polygons[side.polygon]
    if (!vertices.every(onPlane)) continue
    const own = newellOf(vertices)
    const ownLength = Math.hypot(own[0], own[1], own[2])
    if (!(ownLength > 0) || (own[0] * unit[0] + own[1] * unit[1] + own[2] * unit[2]) / ownLength < 1 - 1e-9) return null
    members.push(side.polygon)
  }
  if (members.length === 0) return null

  // The members' sides and the loop walked backwards: what does not cancel is the new outline.
  /** @type {Vec3[]} */
  const coordinates = new Array(cornerCount)
  /** @type {Map<number, number>} Directed side → net walks. */
  const sides = new Map()
  const walk = (/** @type {number} */ from, /** @type {number} */ to) => {
    if (from === to) return
    const back = sides.get(to * cornerCount + from) ?? 0
    if (back > 0) sides.set(to * cornerCount + from, back - 1)
    else sides.set(from * cornerCount + to, (sides.get(from * cornerCount + to) ?? 0) + 1)
  }
  for (const index of members) {
    const { vertices } = polygons[index]
    const polygonIds = ids[index]
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      coordinates[polygonIds[corner]] ??= vertices[corner]
      walk(polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length])
    }
  }
  for (const side of loop) {
    coordinates[side.from] ??= polygons[side.polygon].vertices[side.corner]
    walk(side.to, side.from)
  }
  /** @type {Map<number, number>} */
  const nextOf = new Map()
  for (const [key, walks] of sides) {
    if (walks === 0) continue
    const from = Math.floor(key / cornerCount)
    if (walks !== 1 || nextOf.has(from)) return null
    nextOf.set(from, key - from * cornerCount)
  }
  /** @type {number[][]} */
  const outline = []
  /** @type {Set<number>} */
  const visited = new Set()
  for (const first of nextOf.keys()) {
    if (visited.has(first)) continue
    /** @type {number[]} */
    const ring = []
    let id = first
    while (!visited.has(id)) {
      visited.add(id)
      ring.push(id)
      const next = nextOf.get(id)
      if (next === undefined) return null
      id = next
    }
    if (id !== first || ring.length < 3) return null
    outline.push(ring)
  }
  if (outline.length === 0) return null
  // Sides elsewhere in the surface between two outline corners: the new triangles must not add one.
  const memberSet = new Set(members)
  /** @type {Set<number>} */
  const chords = new Set()
  for (let index = 0; index < ids.length; index += 1) {
    if (memberSet.has(index)) continue
    const polygonIds = ids[index]
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      if (from !== to && visited.has(from) && visited.has(to)) chords.add(Math.min(from, to) * cornerCount + Math.max(from, to))
    }
  }
  const triangles = triangulateFace(outline, coordinates, unit, chords)
  if (triangles === null) return null
  return { members, triangles: triangles.map((triangle) => ({ ids: triangle, vertices: triangle.map((id) => coordinates[id]) })) }
}

/** @param {Vec3[]} vertices @returns {Vec3} A polygon's Newell vector: its normal, twice its area long. */
export function newellOf(vertices) {
  let x = 0
  let y = 0
  let z = 0
  for (let corner = 0; corner < vertices.length; corner += 1) {
    const a = vertices[corner]
    const b = vertices[(corner + 1) % vertices.length]
    x += (a[1] - b[1]) * (a[2] + b[2])
    y += (a[2] - b[2]) * (a[0] + b[0])
    z += (a[0] - b[0]) * (a[1] + b[1])
  }
  return [x, y, z]
}

/**
 * @param {{ vertices: Vec3[] }[]} polygons
 * @returns {{ min: Vec3, max: Vec3 }}
 */
function boxOfPolygons(polygons) {
  /** @type {Vec3} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { vertices } of polygons) {
    for (const vertex of vertices) {
      for (let axis = 0; axis < 3; axis += 1) {
        if (vertex[axis] < min[axis]) min[axis] = vertex[axis]
        if (vertex[axis] > max[axis]) max[axis] = vertex[axis]
      }
    }
  }
  return { min, max }
}

/**
 * Whether `polygons` have exactly the bounding box `box`, bit for bit.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {{ min: Vec3, max: Vec3 }} box
 * @returns {boolean}
 */
function boxIs(polygons, box) {
  const { min, max } = boxOfPolygons(polygons)
  return [0, 1, 2].every((axis) => min[axis] === box.min[axis] && max[axis] === box.max[axis])
}

/**
 * Whether a polygon visits any corner twice. Allocation-free: almost every polygon is a
 * triangle or a quad, and this runs once per polygon of every exported solid.
 *
 * @param {number[]} polygonIds
 * @returns {boolean}
 */
function hasRepeatedCorner(polygonIds) {
  for (let first = 0; first < polygonIds.length - 1; first += 1) {
    for (let second = first + 1; second < polygonIds.length; second += 1) {
      if (polygonIds[first] === polygonIds[second]) return true
    }
  }
  return false
}

/**
 * The bounding box and which of its six faces each corner lies on (`TODO/FIND-core-089`).
 *
 * @typedef {object} BoxFaces
 * @property {Vec3} min
 * @property {Vec3} max
 * @property {Uint8Array} faces Per corner id, the box faces any of its vertices lies on, as
 *   {@link boxFacesAt}'s bits; 0 for a corner off the box.
 */

/**
 * Which box faces a corner touches. `measureEpsilon`, and so the serializer's whole snap grid, is
 * derived from the box, so a box shrunk by a hair would re-grid every corner: a corner on it may
 * move only onto a coordinate that lies on all the same faces ({@link boxFacesAt}), which holds
 * every bound exactly where it was. `flatFaces.js` takes `faces` as it is and applies the same
 * rule (`TODO/FIND-core-090`).
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @returns {BoxFaces}
 */
function boxFacesOf(polygons, ids, cornerCount) {
  /** @type {Vec3} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { vertices } of polygons) {
    for (const vertex of vertices) {
      for (let axis = 0; axis < 3; axis += 1) {
        if (vertex[axis] < min[axis]) min[axis] = vertex[axis]
        if (vertex[axis] > max[axis]) max[axis] = vertex[axis]
      }
    }
  }
  const box = { min, max, faces: new Uint8Array(cornerCount) }
  for (let index = 0; index < polygons.length; index += 1) {
    const { vertices } = polygons[index]
    for (let corner = 0; corner < vertices.length; corner += 1) box.faces[ids[index][corner]] |= boxFacesAt(vertices[corner], box)
  }
  return box
}

/**
 * The box faces one coordinate lies on, exactly: bit `2 × axis` for the minimum, `2 × axis + 1`
 * for the maximum.
 *
 * @param {Vec3} vertex
 * @param {{ min: Vec3, max: Vec3 }} box
 * @returns {number}
 */
function boxFacesAt(vertex, box) {
  let faces = 0
  for (let axis = 0; axis < 3; axis += 1) {
    if (vertex[axis] === box.min[axis]) faces |= 1 << (2 * axis)
    if (vertex[axis] === box.max[axis]) faces |= 1 << (2 * axis + 1)
  }
  return faces
}

/**
 * A vertex's welded identity as a small integer: which cell of the serializer's own
 * snap grid it lands in. Coordinates are never modified — this is an identity, not a
 * rounding of the geometry, exactly as the string key it replaces was.
 *
 * The three rounded coordinates are hashed into a bucket and then compared exactly, so
 * a hash collision costs a comparison rather than a wrong answer. Two vertices get the
 * same id precisely when `` `${ix},${iy},${iz}` `` would have matched.
 *
 * Exported for `offset.js` (`TODO/ai-049`), which welds the repaired surface's corners
 * the same way before it moves them.
 */
export class CornerIdentity {
  /** @param {number} epsilon */
  constructor(epsilon) {
    this.epsilon = epsilon
    /** @type {Map<number, number | number[]>} Hash → id, or ids sharing that hash. */
    this.buckets = new Map()
    /** @type {number[]} */
    this.x = []
    /** @type {number[]} */
    this.y = []
    /** @type {number[]} */
    this.z = []
  }

  /** @returns {number} How many distinct corners have been seen. */
  get size() {
    return this.x.length
  }

  /**
   * @param {Vec3} vertex
   * @returns {number} Its corner id, assigning a new one the first time.
   */
  idOf(vertex) {
    const ix = Math.round(vertex[0] / this.epsilon)
    const iy = Math.round(vertex[1] / this.epsilon)
    const iz = Math.round(vertex[2] / this.epsilon)
    const hash = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) >>> 0
    const bucket = this.buckets.get(hash)
    if (bucket !== undefined) {
      if (typeof bucket === 'number') {
        if (this.x[bucket] === ix && this.y[bucket] === iy && this.z[bucket] === iz) return bucket
      } else {
        for (const id of bucket) {
          if (this.x[id] === ix && this.y[id] === iy && this.z[id] === iz) return id
        }
      }
    }
    const id = this.x.length
    this.x.push(ix)
    this.y.push(iy)
    this.z.push(iz)
    if (bucket === undefined) this.buckets.set(hash, id)
    else if (typeof bucket === 'number') this.buckets.set(hash, [bucket, id])
    else bucket.push(id)
    return id
  }
}

/**
 * A uniform spatial hash over the solid's welded corners, so walking an open edge asks
 * only the corners near it instead of every corner in the solid (`TODO/perf-001`; the
 * previous pass compared every open edge against the whole corner list, which is the
 * term that grows with a *single body's* polygon count).
 *
 * The cell size is held at or above `4 × tolerance`, which is what makes the query
 * below exhaustive: sampling the segment every half-cell puts any point of it within a
 * quarter-cell of a sample, so a corner within `tolerance` of the segment is at most
 * half a cell from some sample and therefore inside that sample's 3×3×3 block.
 */
class CornerGrid {
  /**
   * @param {number} cornerCount
   * @param {number} tolerance
   */
  constructor(cornerCount, tolerance) {
    this.tolerance = tolerance
    this.cornerCount = cornerCount
    /** Per-corner "already answered this query" marks, so a corner is tested once per edge. */
    this.stamp = new Int32Array(cornerCount)
    this.query = 0
    this.cells = 1
    this.counts = new Int32Array(1)
    this.items = new Int32Array(cornerCount)
    this.min = [0, 0, 0]
    this.size = [1, 1, 1]
    this.step = 1
  }

  /**
   * Rebuild from this pass's representative coordinates. Cheap enough to redo every
   * pass (a counting sort over the corners) and simpler than proving the
   * representatives cannot move.
   *
   * @param {(Vec3 | undefined)[]} representative
   */
  rebuild(representative) {
    const count = this.cornerCount
    let minX = Infinity
    let minY = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let maxZ = -Infinity
    for (let id = 0; id < count; id += 1) {
      const vertex = representative[id]
      if (vertex === undefined) continue
      if (vertex[0] < minX) minX = vertex[0]
      if (vertex[1] < minY) minY = vertex[1]
      if (vertex[2] < minZ) minZ = vertex[2]
      if (vertex[0] > maxX) maxX = vertex[0]
      if (vertex[1] > maxY) maxY = vertex[1]
      if (vertex[2] > maxZ) maxZ = vertex[2]
    }
    if (!(minX <= maxX)) {
      // No corners at all: leave a single cell, which degrades to a linear scan.
      minX = minY = minZ = 0
      maxX = maxY = maxZ = 0
    }
    const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, this.tolerance)
    // Corners sit on a surface, so aiming at roughly one corner per occupied cell means
    // about `count` occupied cells out of `(extent / step)³` — the cube root of the
    // corner count per axis is the usual choice and keeps the arrays small.
    const perAxis = Math.max(1, Math.min(256, Math.ceil(Math.cbrt(Math.max(count, 1))) * 2))
    this.step = Math.max(extent / perAxis, this.tolerance * 4)
    this.min = [minX, minY, minZ]
    this.size = [
      Math.max(1, Math.min(256, Math.floor((maxX - minX) / this.step) + 1)),
      Math.max(1, Math.min(256, Math.floor((maxY - minY) / this.step) + 1)),
      Math.max(1, Math.min(256, Math.floor((maxZ - minZ) / this.step) + 1)),
    ]
    const cells = this.size[0] * this.size[1] * this.size[2]
    if (cells !== this.cells || this.counts.length !== cells + 1) {
      this.cells = cells
      this.counts = new Int32Array(cells + 1)
    } else {
      this.counts.fill(0)
    }
    if (this.items.length !== count) this.items = new Int32Array(count)

    // Counting sort: tally per cell, prefix-sum, then place.
    for (let id = 0; id < count; id += 1) {
      const vertex = representative[id]
      if (vertex === undefined) continue
      this.counts[this.cellOf(vertex) + 1] += 1
    }
    for (let cell = 0; cell < cells; cell += 1) this.counts[cell + 1] += this.counts[cell]
    const cursor = this.counts.slice(0, cells)
    for (let id = 0; id < count; id += 1) {
      const vertex = representative[id]
      if (vertex === undefined) continue
      const cell = this.cellOf(vertex)
      this.items[cursor[cell]] = id
      cursor[cell] += 1
    }
  }

  /**
   * @param {Vec3} vertex
   * @returns {number} Flat cell index.
   */
  cellOf(vertex) {
    const ix = this.axisCell(vertex[0], 0)
    const iy = this.axisCell(vertex[1], 1)
    const iz = this.axisCell(vertex[2], 2)
    return (iz * this.size[1] + iy) * this.size[0] + ix
  }

  /**
   * @param {number} value
   * @param {0 | 1 | 2} axis
   * @returns {number}
   */
  axisCell(value, axis) {
    const cell = Math.floor((value - this.min[axis]) / this.step)
    return cell < 0 ? 0 : cell >= this.size[axis] ? this.size[axis] - 1 : cell
  }
}

/**
 * Corners that lie in the interior of the segment `start`→`end`, nearest first.
 *
 * A corner has to be `tolerance` clear of *both* endpoints as well as within
 * `tolerance` of the line, so the repair can never split an edge into a piece shorter
 * than the distance the serializer welds over — which would produce the zero-area
 * triangle this is supposed to avoid.
 *
 * Candidates come from the spatial hash rather than from the whole corner list, and
 * the result is ordered by distance along the edge and then by the order the corner was
 * first walked in — which is exactly the order a stable sort over the old corner list
 * produced, so two corners at the same distance still come out the same way round.
 *
 * @param {Vec3} start
 * @param {Vec3} end
 * @param {number} startId
 * @param {number} endId
 * @param {(Vec3 | undefined)[]} representative
 * @param {Int32Array} order
 * @param {CornerGrid} grid
 * @param {number} tolerance
 * @returns {Vec3[]}
 */
function cornersOnEdge(start, end, startId, endId, representative, order, grid, tolerance) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  if (lengthSquared === 0) return []
  const length = Math.sqrt(lengthSquared)
  const margin = tolerance / length
  if (margin >= 0.5) return []

  grid.query += 1
  const mark = grid.query
  const { stamp, items, counts, size, step } = grid
  /** @type {[number, number, Vec3][]} `[along, first-walked order, coordinate]`. */
  const hits = []

  const samples = Math.max(1, Math.ceil((2 * length) / step))
  for (let sample = 0; sample <= samples; sample += 1) {
    const t = sample / samples
    const cx = grid.axisCell(start[0] + dx * t, 0)
    const cy = grid.axisCell(start[1] + dy * t, 1)
    const cz = grid.axisCell(start[2] + dz * t, 2)
    for (let oz = -1; oz <= 1; oz += 1) {
      const z = cz + oz
      if (z < 0 || z >= size[2]) continue
      for (let oy = -1; oy <= 1; oy += 1) {
        const y = cy + oy
        if (y < 0 || y >= size[1]) continue
        for (let ox = -1; ox <= 1; ox += 1) {
          const x = cx + ox
          if (x < 0 || x >= size[0]) continue
          const cell = (z * size[1] + y) * size[0] + x
          for (let slot = counts[cell]; slot < counts[cell + 1]; slot += 1) {
            const id = items[slot]
            if (stamp[id] === mark) continue
            stamp[id] = mark
            if (id === startId || id === endId) continue
            const vertex = representative[id]
            if (vertex === undefined) continue
            const along =
              ((vertex[0] - start[0]) * dx + (vertex[1] - start[1]) * dy + (vertex[2] - start[2]) * dz) / lengthSquared
            if (along <= margin || along >= 1 - margin) continue
            const offX = start[0] + dx * along - vertex[0]
            const offY = start[1] + dy * along - vertex[1]
            const offZ = start[2] + dz * along - vertex[2]
            if (offX * offX + offY * offY + offZ * offZ > tolerance * tolerance) continue
            hits.push([along, order[id], vertex])
          }
        }
      }
    }
  }

  if (hits.length === 0) return []
  hits.sort((left, right) => left[0] - right[0] || left[1] - right[1])
  return hits.map(([, , vertex]) => vertex)
}

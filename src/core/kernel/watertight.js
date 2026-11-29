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

import { cleanFlatFaces } from './flatFaces.js'

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */

/**
 * Enough passes for an inserted vertex to open up a junction that was hidden behind it,
 * and a hard stop so a pathological solid cannot spin here. Every shape measured so far
 * settles in two.
 */
const MAX_PASSES = 8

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
  const polygons = sourcePolygons.map((polygon) => ({ vertices: polygon.vertices.slice() }))

  // Every vertex's welded identity, resolved ONCE for the whole repair. Inserting a
  // vertex only ever re-uses a corner that already exists, so no pass can invent a new
  // identity — which is what lets the per-pass work below be array indexing instead of
  // string building (`TODO/perf-001`; see the module comment's Performance section).
  const identity = new CornerIdentity(epsilon)
  /** @type {number[][]} Per polygon, its vertices' corner ids — spliced alongside `vertices`. */
  const ids = polygons.map((polygon) => polygon.vertices.map((vertex) => identity.idOf(vertex)))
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
  inserted += splitAtRepeatedCorners(polygons, ids)

  // The surface is closed now, at the serializer's weld. A flat face a boolean cut into sweep
  // strips thinner than a slicer's own weld is triangulated afresh from its outline
  // (`TODO/FIND-io-032`, and `flatFaces.js` for why). A corner on the bounding box goes there only
  // as it may here: where every box face it lies on is still held (`TODO/FIND-core-090`).
  const cleaned = cleanFlatFaces(polygons, ids, cornerCount, box.faces, tolerance)
  // Collapsing a short outline side can make a neighbour visit one corner twice.
  if (cleaned > 0) inserted += cleaned + splitAtRepeatedCorners(polygons, ids)

  // A corner the T-junction pass put on two lines that leave one corner at an acute angle
  // pinches four faces onto one short edge (`TODO/FIND-io-033`): it comes off the line it
  // only sat near.
  inserted += releasePinchedEdges(polygons, ids, cornerCount, tolerance)

  // `inserted` also counts corners fused, faces dropped and loops split: the polygons changed.
  if (inserted === 0) return solid
  // `toPolygons` above already applied the solid's lazy transforms, so the rebuilt
  // solid starts from an identity transform. Copying `solid.transforms` onto it would
  // apply the user's move, rotation or scale a second time.
  return geometries.geom3.create(polygons)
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
  const identity = new CornerIdentity(epsilon)
  const ids = polygons.map((polygon) => polygon.vertices.map((vertex) => identity.idOf(vertex)))
  const cornerCount = identity.size
  /** @type {(Vec3 | undefined)[]} */
  const representative = new Array(cornerCount)
  /** @type {Map<number, { uses: number, net: number, from: number, to: number }>} */
  const edges = new Map()
  for (let index = 0; index < polygons.length; index += 1) {
    const { vertices } = polygons[index]
    const polygonIds = ids[index]
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % vertices.length]
      if (representative[from] === undefined) representative[from] = vertices[corner]
      // A side the weld collapses to a point is not an edge of the written file.
      if (from === to) continue
      const lo = Math.min(from, to)
      const hi = Math.max(from, to)
      const key = lo * cornerCount + hi
      const entry = edges.get(key) ?? { uses: 0, net: 0, from: lo, to: hi }
      entry.uses += 1
      entry.net += from < to ? 1 : -1
      edges.set(key, entry)
    }
  }
  let openEdges = 0
  /** @type {Vec3[]} */
  const where = []
  for (const entry of edges.values()) {
    if (entry.uses === 2 && entry.net === 0) continue
    openEdges += 1
    if (where.length >= limit) continue
    const a = /** @type {Vec3} */ (representative[entry.from])
    const b = /** @type {Vec3} */ (representative[entry.to])
    where.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  return { openEdges, where }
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
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, with no corner repeated.
 * @param {number} cornerCount
 * @param {number} tolerance The serializer's weld radius, mm.
 * @returns {number} How many polygons lost a corner (0 when nothing was pinched).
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
  for (const key of new Set(pinched)) {
    const low = Math.floor(key / cornerCount)
    const high = key % cornerCount
    while (walked(low, high) > 1 || walked(high, low) > 1) {
      const best = pinchedPair(polygons, ids, visitors, walked, low, high, tolerance)
      if (best === null) break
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
  return changed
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

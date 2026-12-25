// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Sliver cleanup inside the flat faces of a solid, for export (`TODO/FIND-io-032`).
 *
 * ## The defect this exists for
 *
 * `@jscad/modeling` re-tessellates every flat face a boolean produces with a **sweep line**: it
 * cuts the face into strips at the height of corners on it. A cutter face that a dense scan clips
 * has hundreds of corners, and two of them a few micrometres apart in that direction make a strip
 * that thin across the face. Measured on `FIND-io-031`'s 32,320-triangle scan with a cube cut
 * through it: the cutter's top face had corners at y 13.1936, 13.1945, 13.2058 and 13.2128 mm,
 * four strips within 19 micrometres, each 16 mm long; 381 corners, 311 pairs closer than 30.
 *
 * The file is closed (`watertight.js` makes it so at the serializer's own weld), but CuraEngine
 * melds every corner within 30 micrometres of an earlier one **in the same hash cell**
 * (`src/mesh.cpp`), so unevenly, and drops what collapses. The strip triangles that survive fold
 * onto their neighbours; on an axis-aligned face every corner rounds to the same integer height,
 * so an edge ends up with a third face lying exactly in the plane of another, and Cura prints
 * *Mesh has overlapping faces*. `__fixtures__/curaMesh.js` is that check, for the specs.
 *
 * ## What this does instead
 *
 * Only a flat face with a sliver in it is touched: two or more coplanar polygons joined edge to
 * edge, one of them thinner than {@link SLIVER_RADIUS} or with a side that short. For each:
 *
 * 1. **Its outline is read off**: the sides walked once and not walked back inside the face,
 *    as loops. A fault (a side walked twice, two loops through one corner, a corner inside the
 *    face that something else uses — at 96,600 triangles, the `FIND-io-033` four-face edge) leaves
 *    the polygons at it out, and the pass runs again on the rest.
 * 2. **The sweep's own corners are taken out again.** A corner on the outline that exactly one
 *    other face or polygon passes straight through (to {@link STRAIGHT}) is dropped from both.
 *    This moves nothing, and keeps the bounding box (below).
 * 3. **Outline sides shorter than the radius are collapsed**, and two corners of one loop that
 *    close are joined (a zero-width spike goes; a neck splits into two loops). These corners are
 *    real — where the scan's skin grazes the cutter's plane, neighbouring scan edges cross it
 *    micrometres apart — and no triangulation of such a cluster survives Cura's uneven meld. This
 *    **does move geometry**, by less than {@link MOVE_CAP}, onto a corner that already exists; a
 *    corner on the bounding box moves only as below; and a collapse is refused if it would fold anything:
 *    turn a neighbouring triangle over, lay one flat on another face, or make two polygons the
 *    same corners, or if it would change the volume the solid encloses by more than
 *    {@link RENAME_BULGE} of it or {@link BULGE_CAP_MM3}, whichever is less (below, "A skin kept on
 *    purpose").
 * 4. **The face is triangulated afresh** from what is left — holes bridged in, ear clipping that
 *    takes the fattest ear first, then Delaunay flips — never using as a diagonal a side that a
 *    polygon outside the face already has between two outline corners.
 *
 * A face whose new triangles do not add up to its area is left as it was, and the pass runs again
 * without it, so a corner is never dropped from a neighbour for a face that kept its polygons.
 *
 * ## On the bounding box (`TODO/FIND-core-090`)
 *
 * The box must come out bit for bit: `watertight.js` keys every corner on the serializer's snap
 * grid, which `measureEpsilon` derives from the box. This pass first treated every corner on the
 * box as fixed. A gear's caps lie on the box (z minimum and maximum), so every corner of a cap was
 * fixed, and the sweep strips a boolean leaves there were never cleaned: a hole cut in the drive
 * gear exported closed at its exact corners but folded 48 sides welded at 10 µm, a Subtract
 * through a gear pair 20 at 1 µm and 184 at 10 µm.
 *
 * A box face is *held* while some vertex of the surface lies exactly on it. The box is unchanged
 * exactly when each of its six faces is still held at the end, so each step that takes a vertex
 * away must leave every face it held held by a vertex that stays:
 *
 * - **Removal** (step 2) takes a corner out of the surface entirely and moves nothing. It goes
 *   only if every box face it lies on is held by `previous` or `next`, the corners either side of
 *   it on the outline, as the new triangles will write them.
 * - **Collapse** (step 3) moves a corner onto `keep`, whose coordinate is what every polygon that
 *   used it now writes. It goes only if `keep`'s coordinate lies on every box face the dropped
 *   corner, and every corner already collapsed onto it, lies on: the core-089 rule for the fuse.
 * - **A corner inside a face** (step 1) disappears with the face's polygons. It may only if every
 *   box face it lies on is held by the outline.
 * - **The new triangles** are written at one coordinate per corner, so a corner on a face's outline
 *   whose vertices do not all agree must be written at one that lies on every box face any of
 *   them does. The coordinate kept is the vertex with the most box faces; a corner whose vertices
 *   hold box faces that no single one of them holds leaves the polygons at it out of the face.
 *
 * Each check is against a corner that stays at that moment, and a corner that later goes is
 * checked the same way for everything it holds, so the holding passes along and no face is left
 * empty. The check is local, and stricter than "some other vertex anywhere still holds it": a box
 * corner is never collapsed onto a corner on one of its edges even where another vertex holds
 * the third face, which costs nothing measured. Every corner of a cap lies on the cap's face of
 * the box, as do its neighbours on the outline, so a cap is now cleaned like any other face, and
 * the four cases of `FIND-core-090` read 0 open edges bit for bit, at 1 µm and at 10 µm.
 *
 * A **global** 30 micrometre fuse was rejected in principle (`FIND-io-032`): a dense scan has real
 * detail that fine — the 240,960-triangle scan's pole rings are 7 micrometres apart — and Cura
 * accepts it. This pass changes nothing outside a sliver's flat face and the polygons that meet
 * its outline; an uncut scan comes back untouched.
 *
 * ## A face the boolean left open (`TODO/FIND-core-091`)
 *
 * This pass rebuilds a face as its polygons outline it, and does not ask whether that outline is
 * the face the boolean meant. A thread cut can leave a cap that is not: a fragment floating on it
 * (a face of one polygon, so never rebuilt here), a piece missing (rebuilt here as a hole), a piece
 * reaching over the hole. `watertight.js`'s `closeLeftoverLoops` runs after this pass, on whatever
 * is still open, and uses {@link triangulateFace} for the pieces it fills or carves.
 *
 * ## Two parts of a set within the radius (`TODO/FIND-core-094`)
 *
 * A Subtract through a planetary set makes one solid of all its parts, and where a planet's tooth
 * comes within {@link SLIVER_RADIUS} of the ring's, one cap is one face, narrowed to a neck there.
 * Three things went wrong at those necks, each now handled where it happens:
 *
 * - The pinch split a hole into several that share a corner, and the hole cut ran across one of
 *   them, so the cap failed to triangulate and kept its strips (`bridgeHoles` now joins a hole at
 *   a corner it shares with the ring).
 * - Pinched at both caps, the planet's wall and the ring's had one side down their height between
 *   them, walked four times (`foldsNeighbour` refuses a move that stacks two walls' sides).
 * - Two walls facing each other ended up lying on each other with three corners shared, which the
 *   serializer split onto one diagonal (`cutSharedRuns` cuts the shared triangle out of both).
 *
 * ## Where four faces meet at one point (`TODO/FIND-core-099`)
 *
 * Where a hole's edge crosses the edge between two facets of a gear's flank, four faces meet at one
 * point, and the boolean often writes it as two corners 0.6 to 9.8 µm apart, joined by a short side
 * between two of the faces. The file is closed at its own corners, but a reader that welds them
 * flattens the needle triangles there, so a side reads four times walked (five turned or tilted gear
 * cuts: 4 to 18 sides at a 10 µm weld). Four changes let the step-3 collapse reach that pair:
 *
 * - A face's loop is no longer checked against its own plane (`liesFlatOnAnother`). It always lies
 *   there, so no short side two faces shared ever collapsed.
 * - A third face that touches only one end of the short side has that corner renamed to the one
 *   kept (`sharedSide`), and is then checked: the volume between its new triangles and its plane
 *   must stay under {@link RENAME_BULGE} of the solid (at most {@link BULGE_CAP_MM3}), or the go is
 *   redone with its corners kept.
 * - A polygon left out of a face after a fault no longer blocks the collapse if the short side is
 *   its own and it is not thin (`leftOutMayLose`).
 * - The rebuilt faces' new triangles go through the same twin and shared-run checks as the
 *   polygons a collapse touched, so two walls pressed onto the same three corners both go.
 *
 * ## A skin kept on purpose (`TODO/FIND-core-149`)
 *
 * The radius is a slicer's weld, not a statement that nothing that thin is real. `core-111` keeps a
 * skin thicker than 0.01 mm exactly as entered, and the kernel does. Cut two 40 mm cubes 20 mm deep
 * with the tool missing flush by 0.0101 mm, and each cap has a 0.0101 mm side across the skin's end.
 * Step 3 collapsed it, moving the skin's far corners onto the outer face: the skin's 20 by 40 mm cut
 * face, a polygon outside every sliver face, tilted into a wedge, and the export, `massPropertiesOf`
 * and `voxelize` read 32,004.04 mm³ for the kernel's 32,008.08. Every guard above passed it, because
 * nothing folds: the face only tilts. Misses of 0.02, 0.025 and 0.03 mm lost half their skin the
 * same way; from 0.035 mm the side is longer than the radius.
 *
 * So each collapse also measures what it does to the enclosed volume: every polygon that uses the
 * corner, as the serializer will cut it into triangles, before and after the move (`volumeMoved`).
 * One collapse may move at most {@link RENAME_BULGE} of the solid, the budget a renamed face already
 * had. Each skin collapse moved 4.2e-5 to 2.5e-4 of the solid and is refused, so the skin keeps its
 * sliver strips (closed at the file's corners; a slicer will meld them, as it would any wall that
 * thin). The guard also refuses some collapses elsewhere, each over the budget: on the cutter
 * faces of the dense-scan cuts (1.3e-5 to 1.9e-5 of the solid a collapse), on M6 and M8 thread
 * cutters (8e-6 to 1.5e-5), where a hinge leaf misses a body's top by 0.001 to 0.02 mm (1.3e-5 to
 * 2.5e-4; at 0.02 mm, a step `core-111` keeps on purpose, that is a skin like this one), and on a
 * dropped gear pair merged with a cube (2.8e-5 and 7.2e-5). Every spec of those still passes:
 * closed, the box bit for bit, and no overlapping faces where CuraEngine's check is run.
 *
 * ## The same skin in a large body (`TODO/FIND-core-151`)
 *
 * A budget that is only a fraction of the solid grows with the body. The skin above, cut 20 mm into
 * the edge of a larger cube, was kept whole on a 100 mm cube; from 140 mm (2.7 litres) one collapse,
 * 2.69 mm³, was under 1e-6 of the solid and went, and the skin wedged again. So the budget is also
 * capped at an absolute volume, {@link BULGE_CAP_MM3}: 0.1 mm³. Measured across the 55 spec files
 * that reach this pass (every export, thread, hinge, gear, dense-scan and closed-finding case), the
 * largest collapse the relative budget let through moved 0.050 mm³ (a 25 × 25 × 75 mm cube cut
 * through the dense scan, 2.4e-7 of its solid) and the largest rename bulge 0.045 mm³ (the same
 * cut); next, 0.042 mm³ on a merged gear pair and on planetary sets cut by a hole, and 0.011 on the
 * 200-tooth helical gear (1.34 litres). The cap
 * is twice the largest, so not one of those repairs is refused, and the equivalence bench stays
 * byte-identical; and it is 27 times under the skin's 2.69 mm³, which is now refused at every body
 * size. A skin 0.0101 mm thick is kept in any body once a collapse would tilt about 30 mm² of it;
 * a smaller one, in a body over about 46 mm across, is still read as a sliver, and moves at most
 * 0.1 mm³.
 *
 * ## A tip that holds the bounding box (`TODO/FIND-core-159`)
 *
 * Two overlapping cylinders, one shell per colour: the shell ends in a thin tip, and the rename of a
 * corner 0.029 mm away onto the tip's own neighbour flattened it, leaving a triangle 0.13 mm long
 * lying on the wall beside it. `cutSharedRuns` is what takes such a flap away, but the tip was the
 * box's lowest x, so it could not. The surface balanced, and only the file showed it: the
 * serializer cut the wall along the flap's own side, which then carried four triangles. A flap that
 * cannot be cut now undoes what made it: the go is redone with that face's corners kept, as for a
 * bulge.
 *
 * @module core/kernel/flatFaces
 */

/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */

/**
 * The size below which a polygon of a flat face counts as a sliver, in mm. CuraEngine melds
 * corners within 30 micrometres (`vertex_meld_distance = MM2INT(0.03)` in its `src/mesh.cpp`)
 * after rounding each coordinate to a micrometre; 35 covers that rounding with room to spare.
 */
export const SLIVER_RADIUS = 0.035

/**
 * How far off a straight side a corner may sit and still be dropped from it, in mm. The corners
 * the sweep adds are computed on the side, so they sit on it to float noise (about 1e-12 mm at
 * these sizes); anything farther off is a real corner. Dropping one this far off moves the
 * face's area by at most this times the side's length, far inside the 1e-5 volume budget.
 */
const STRAIGHT = 1e-6

/**
 * The farthest a collapse may carry any corner, in mm: twice {@link SLIVER_RADIUS}, so two
 * neighbouring clusters a slicer would meld into each other can still become one corner.
 */
const MOVE_CAP = 2 * SLIVER_RADIUS

/** A face left out after a failure can split the rest; a hard stop for a pathological solid. */
const MAX_ATTEMPTS = 6

/** Relative slack on a face's area when checking its new triangles against its old polygons. */
const AREA_SLACK = 1e-7

/**
 * The most volume a face that had a corner renamed (see `sharedSide`) may bulge off its own plane
 * once rebuilt, as a fraction of the solid's volume: a tenth of the 1e-5 the export specs allow the
 * whole repair (`TODO/FIND-core-099`). Since `TODO/FIND-core-149` it also caps the volume any one
 * collapse may move (module comment, "A skin kept on purpose").
 *
 * The renamed corner is up to {@link SLIVER_RADIUS} off the face's plane, and every new triangle
 * that uses it tilts by that much. On a gear's facet or cap those triangles are small: the largest
 * bulge measured on the five gear rows was 5.0e-7 of the solid. On a cut scan, a cutter face 25 by
 * 75 mm has only about a hundred corners, its triangles are large, and two renames there bulged
 * 2.3e-5 and 2.5e-5 of the solid, over the whole budget alone.
 */
const RENAME_BULGE = 1e-6

/**
 * The most volume one collapse may move, or a renamed face bulge, in mm³, whatever the solid's size
 * (`TODO/FIND-core-151`; module comment, "The same skin in a large body"). The budget is
 * {@link RENAME_BULGE} of the solid or this, whichever is less. Twice the largest repair measured
 * on every shape the specs cover (0.050 mm³), and 27 times under what a 20 × 40 mm skin 0.0101 mm
 * thick moves when one of its sides collapses (2.69 mm³).
 */
const BULGE_CAP_MM3 = 0.1

/**
 * Re-triangulate every flat face that has a sliver in it. Mutates `polygons` and `ids` in place.
 *
 * The bounding box comes out bit for bit (`TODO/FIND-core-090`; module comment, "On the
 * bounding box").
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its vertices' corner ids, as `watertight.js` keys them.
 * @param {number} cornerCount
 * @param {Uint8Array} boxFaces Per corner id, the faces of the bounding box its vertices lie on
 *   (`watertight.js`'s `boxFacesOf`: bit `2 × axis` for the minimum, `2 × axis + 1` for the
 *   maximum; 0 off the box). The pass also reads them off the vertices it is handed, and counts a
 *   corner as on every face either says.
 * @param {number} tolerance The serializer's weld radius, in mm: two polygons whose planes are this
 *   far apart over a thousand count as one flat face.
 * @returns {number} How many polygons were replaced or changed (0 when nothing was touched).
 */
export function cleanFlatFaces(polygons, ids, cornerCount, boxFaces, tolerance) {
  // A face that cannot be triangulated cleanly is left as it was, and the pass runs again
  // without it, so a corner is never dropped from a neighbour for a face that kept its polygons.
  const excluded = new Uint8Array(polygons.length)
  // A face a rename bulged too far is still rebuilt on the next go, just with no corner renamed.
  const unrenamed = new Uint8Array(polygons.length)
  // In mm³: a fraction of the solid, capped so a large body's budget cannot swallow a skin.
  const budget = Math.min(RENAME_BULGE * Math.abs(volumeOfPolygons(polygons)), BULGE_CAP_MM3)
  let attempts = 0
  let retries = 0
  while (attempts < MAX_ATTEMPTS && retries < MAX_ATTEMPTS) {
    const outcome = cleanOnce(polygons, ids, cornerCount, boxFaces, tolerance, excluded, unrenamed, budget)
    if (outcome.failed.length === 0 && outcome.bulging.length === 0) return outcome.changed
    if (outcome.failed.length > 0) attempts += 1
    else retries += 1
    for (const index of outcome.failed) excluded[index] = 1
    for (const index of outcome.bulging) unrenamed[index] = 1
  }
  return 0
}

/**
 * The volume a closed surface's polygons enclose, signed by their winding.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @returns {number} In mm³.
 */
function volumeOfPolygons(polygons) {
  let volume = 0
  for (const { vertices } of polygons) {
    const a = vertices[0]
    for (let at = 1; at + 1 < vertices.length; at += 1) {
      const b = vertices[at]
      const c = vertices[at + 1]
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    }
  }
  return volume
}

/**
 * One go at {@link cleanFlatFaces}, leaving `excluded` polygons out of every face and renaming no
 * corner of a face with an `unrenamed` polygon. Changes nothing when any face fails, and says which
 * polygons it was made of; or when a face a rename moved bulges more than `budget` off its plane
 * ({@link RENAME_BULGE}, capped at {@link BULGE_CAP_MM3}), and says which polygons that face was made of.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids
 * @param {number} cornerCount
 * @param {Uint8Array} boxFaces
 * @param {number} tolerance
 * @param {Uint8Array} excluded
 * @param {Uint8Array} unrenamed
 * @param {number} budget In mm³.
 * @returns {{ changed: number, failed: number[], bulging: number[] }}
 */
function cleanOnce(polygons, ids, cornerCount, boxFaces, tolerance, excluded, unrenamed, budget) {
  const count = polygons.length
  // Per polygon: unit normal and offset (Newell), and whether it is a sliver.
  const nx = new Float64Array(count)
  const ny = new Float64Array(count)
  const nz = new Float64Array(count)
  const nw = new Float64Array(count)
  /** @type {number[]} */
  const seeds = []
  for (let index = 0; index < count; index += 1) {
    const { vertices } = polygons[index]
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
    const length = Math.hypot(x, y, z)
    if (!(length > 0)) continue
    nx[index] = x / length
    ny[index] = y / length
    nz[index] = z / length
    const first = vertices[0]
    nw[index] = nx[index] * first[0] + ny[index] * first[1] + nz[index] * first[2]
    if (excluded[index] === 0 && isSliver(vertices, ids[index], length / 2)) seeds.push(index)
  }
  if (seeds.length === 0) return { changed: 0, failed: [], bulging: [] }

  // Which polygons use each corner, as flat arrays (a corner → polygons index).
  const start = new Int32Array(cornerCount + 1)
  for (let index = 0; index < count; index += 1) for (const id of ids[index]) start[id + 1] += 1
  for (let id = 0; id < cornerCount; id += 1) start[id + 1] += start[id]
  const users = new Int32Array(start[cornerCount])
  const cursor = start.slice(0, cornerCount)
  for (let index = 0; index < count; index += 1) for (const id of ids[index]) users[cursor[id]++] = index

  /**
   * The polygon on the other side of the side `from → to` of polygon `index`, or -1.
   *
   * @param {number} index @param {number} from @param {number} to
   */
  const across = (index, from, to) => {
    for (let slot = start[to]; slot < start[to + 1]; slot += 1) {
      const other = users[slot]
      if (other === index) continue
      const otherIds = ids[other]
      for (let corner = 0; corner < otherIds.length; corner += 1) {
        if (otherIds[corner] === to && otherIds[(corner + 1) % otherIds.length] === from) return other
      }
    }
    return -1
  }
  /** @param {number} a @param {number} b */
  const coplanar = (a, b) => {
    const cx = ny[a] * nz[b] - nz[a] * ny[b]
    const cy = nz[a] * nx[b] - nx[a] * nz[b]
    const cz = nx[a] * ny[b] - ny[a] * nx[b]
    const dot = nx[a] * nx[b] + ny[a] * ny[b] + nz[a] * nz[b]
    return dot > 0 && cx * cx + cy * cy + cz * cz < 1e-18 && Math.abs(nw[a] - nw[b]) < tolerance * 1e-3
  }

  /**
   * A face's plane: the area-weighted normal of its polygons, through their first corners.
   *
   * @param {number[]} members
   * @returns {[number, number, number, number]}
   */
  const planeOf = (members) => {
    let x = 0
    let y = 0
    let z = 0
    let w = 0
    let weight = 0
    for (const index of members) {
      const area = polygonArea(polygons[index].vertices)
      x += nx[index] * area
      y += ny[index] * area
      z += nz[index] * area
      w += nw[index] * area
      weight += area
    }
    const length = Math.hypot(x, y, z)
    return [x / length, y / length, z / length, w / weight]
  }

  // Flood each sliver's flat face across coplanar neighbours.
  const faceOf = new Int32Array(count).fill(-1)
  /** @type {number[][]} */
  const faces = []
  /** @type {Map<number, [number, number, number, number]>} face → its plane (unit normal, offset) */
  const planes = new Map()
  for (const seed of seeds) {
    if (faceOf[seed] !== -1) continue
    const face = faces.length
    const members = [seed]
    faceOf[seed] = face
    for (let at = 0; at < members.length; at += 1) {
      const index = members[at]
      const polygonIds = ids[index]
      for (let corner = 0; corner < polygonIds.length; corner += 1) {
        const other = across(index, polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length])
        if (other === -1 || faceOf[other] !== -1 || excluded[other] === 1 || !coplanar(index, other)) continue
        faceOf[other] = face
        members.push(other)
      }
    }
    // Then take in every neighbour that lies in the face's own plane to within the weld, however
    // its normal reads. A small polygon whose corners sit the weld apart from the face's (the
    // serializer fuses them; the kernel kept both) has a normal off by 1e-3 and fails the test
    // above, but left outside it is a flat sliver a collapse below would fold (measured at 96,600
    // triangles). The plane is the face's, fixed, so this cannot creep across a curved surface.
    if (members.length > 1) {
      const plane = planeOf(members)
      planes.set(face, plane)
      for (let at = 0; at < members.length; at += 1) {
        const index = members[at]
        const polygonIds = ids[index]
        for (let corner = 0; corner < polygonIds.length; corner += 1) {
          const other = across(index, polygonIds[corner], polygonIds[(corner + 1) % polygonIds.length])
          if (other === -1 || faceOf[other] !== -1 || excluded[other] === 1) continue
          if (nx[other] * plane[0] + ny[other] * plane[1] + nz[other] * plane[2] <= 0) continue
          if (!polygons[other].vertices.every((v) => Math.abs(plane[0] * v[0] + plane[1] * v[1] + plane[2] * v[2] - plane[3]) <= tolerance)) continue
          faceOf[other] = face
          members.push(other)
        }
      }
    }
    faces.push(members)
  }

  // One coordinate per corner id: the first walked, unless another vertex of that id lies on
  // every box face it does and more. Vertices that share an id can differ by up to the weld, and a
  // new triangle given the one just inside the box would shrink it (measured: the pole of the scan,
  // 6e-13 mm; a cut gear's cap, whose every corner is on the box's z bound, 1.8e-15 mm on x and y,
  // `FIND-core-090`).
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { vertices } of polygons) {
    for (const vertex of vertices) {
      for (let axis = 0; axis < 3; axis += 1) {
        if (vertex[axis] < min[axis]) min[axis] = vertex[axis]
        if (vertex[axis] > max[axis]) max[axis] = vertex[axis]
      }
    }
  }
  /** @param {Vec3} vertex @returns {number} The box faces it lies on, as `boxFaces`' bits. */
  const facesAt = (vertex) => {
    let faces = 0
    for (let axis = 0; axis < 3; axis += 1) {
      if (vertex[axis] === min[axis]) faces |= 1 << (2 * axis)
      if (vertex[axis] === max[axis]) faces |= 1 << (2 * axis + 1)
    }
    return faces
  }
  /** @type {Vec3[]} */
  const coordinates = new Array(cornerCount)
  // Per corner id: the box faces any of its vertices lies on, and those its written coordinate does.
  const held = Uint8Array.from(boxFaces)
  const written = new Uint8Array(cornerCount)
  for (let index = 0; index < count; index += 1) {
    const { vertices } = polygons[index]
    const polygonIds = ids[index]
    for (let corner = 0; corner < vertices.length; corner += 1) {
      const id = polygonIds[corner]
      const here = facesAt(vertices[corner])
      held[id] |= here
      if (coordinates[id] === undefined || ((here & written[id]) === written[id] && here !== written[id])) {
        coordinates[id] = vertices[corner]
        written[id] = here
      }
    }
  }

  /** @type {Map<number, Outline>} face → its outline, for faces of two or more polygons. */
  const outlines = new Map()
  /** @type {number[]} Polygons to leave out of every face on the next go. */
  const failed = []
  for (let face = 0; face < faces.length; face += 1) {
    const members = faces[face]
    if (members.length < 2) {
      faceOf[members[0]] = -1
      continue
    }
    const outline = outlineOf(members, { polygons, ids, cornerCount, start, users, faceOf, coordinates, held, written }, face, [nx[members[0]], ny[members[0]], nz[members[0]]], tolerance)
    if ('bad' in outline) {
      // Leave out the polygons at the fault, and only them: the rest of the face is still a
      // face, and the polygons left out sit on its outline like any other neighbour.
      const bad = new Set(outline.bad)
      for (const index of members) if (bad.size === 0 || ids[index].some((id) => bad.has(id))) failed.push(index)
      continue
    }
    outlines.set(face, outline)
  }
  if (failed.length > 0) return { changed: 0, failed, bulging: [] }
  if (outlines.size === 0) return { changed: 0, failed: [], bulging: [] }

  // Drop the corners on an outline that one other face, or one polygon, passes straight through.
  /** @type {Map<number, number[]>} polygon outside any face → its new corner ids */
  const trimmed = new Map()
  for (const [face, outline] of outlines) {
    for (const loop of outline.loops) {
      let at = 0
      let guard = loop.length * 2
      while (loop.length > 3 && guard > 0) {
        guard -= 1
        if (at >= loop.length) at = 0
        const id = loop[at]
        const previous = loop[(at - 1 + loop.length) % loop.length]
        const next = loop[(at + 1) % loop.length]
        if (removable(id, previous, next, face)) {
          loop.splice(at, 1)
          guard = loop.length * 2
          continue
        }
        at += 1
      }
    }
  }

  /**
   * Whether corner `id`, walked `previous → id → next` on `face`'s outline, can go: straight,
   * used by exactly one other thing that walks `next → id → previous` straight through — either
   * another sliver face's outline or a single polygon outside every face — and every box face it
   * lies on held by `previous` or `next` as they will be written (module comment, "On the
   * bounding box").
   *
   * @param {number} id @param {number} previous @param {number} next @param {number} face
   */
  function removable(id, previous, next, face) {
    if ((held[id] & ~(written[previous] | written[next])) !== 0) return false
    if (!straight(coordinates[id], coordinates[previous], coordinates[next], STRAIGHT)) return false
    let otherFace = -1
    let outside = -1
    for (let slot = start[id]; slot < start[id + 1]; slot += 1) {
      const index = users[slot]
      const owner = faceOf[index]
      if (owner === face) continue
      if (owner !== -1) {
        if (otherFace !== -1 && otherFace !== owner) return false
        otherFace = owner
      } else {
        if (outside !== -1 && outside !== index) return false
        outside = index
      }
    }
    if ((otherFace === -1) === (outside === -1)) return false
    if (otherFace !== -1) {
      const other = /** @type {Outline} */ (outlines.get(otherFace))
      const loop = other.loops.find((candidate) => candidate.includes(id))
      if (!loop || loop.length <= 3 || !passesThrough(loop, id, next, previous)) return false
      loop.splice(loop.indexOf(id), 1)
      return true
    }
    const current = trimmed.get(outside) ?? ids[outside].slice()
    if (current.length <= 3 || !passesThrough(current, id, next, previous)) return false
    current.splice(current.indexOf(id), 1)
    trimmed.set(outside, current)
    return true
  }

  // Collapse every outline side shorter than a slicer's weld, and join two corners of one loop
  // that close (step 3 of the module comment). Repeated until nothing changes, because a collapse
  // can bring two other corners together.
  /** @type {Map<number, number>} corner collapsed → the corner it now is */
  const mergedInto = new Map()
  /** @type {Map<number, number[]>} corner → the corners collapsed onto it */
  const absorbed = new Map()
  /** @type {Set<number>} Faces that had a corner renamed, to be checked for bulge once rebuilt. */
  const renamedFaces = new Set()
  for (const [face, outline] of outlines) {
    for (let sweep = 0; sweep < 8; sweep += 1) {
      let collapsed = 0
      for (const loop of outline.loops) collapsed += collapseShortSides(loop, face)
      collapsed += pinchNearCorners(outline, face)
      if (collapsed === 0) break
    }
  }

  /**
   * Collapse every side of `loop` shorter than the radius, once round. Mutates `loop`.
   *
   * @param {number[]} loop @param {number} face
   * @returns {number} How many corners went.
   */
  function collapseShortSides(loop, face) {
    let collapsed = 0
    let at = 0
    while (loop.length > 3 && at < loop.length) {
      const a = loop[at]
      const b = loop[(at + 1) % loop.length]
      if (distance(coordinates[a], coordinates[b]) >= SLIVER_RADIUS) {
        at += 1
        continue
      }
      // The later corner goes by default; the earlier one if only it can.
      let keep = a
      let drop = b
      let alongside = collapsible(drop, keep, face)
      if (alongside === null) {
        keep = b
        drop = a
        alongside = collapsible(drop, keep, face)
      }
      if (alongside === null) {
        at += 1
        continue
      }
      for (const other of alongside.collapsing) other.splice(other.indexOf(drop), 1)
      for (const other of alongside.renaming) other[other.indexOf(drop)] = keep
      for (const owner of alongside.renamingFaces) renamedFaces.add(owner)
      const where = loop.indexOf(drop)
      loop.splice(where, 1)
      if (where < at) at -= 1
      absorb(drop, keep)
      collapsed += 1
    }
    return collapsed
  }

  /**
   * Two corners of one loop within the radius that are not neighbours on it: the face narrows
   * to a spike or a neck there. The later corner becomes the earlier, which splits the loop in
   * two at that corner; a part left with fewer than three corners was a zero-width spike and
   * goes. Only a corner that no other face uses can go this way. Mutates `outline.loops`.
   *
   * @param {Outline} outline @param {number} face
   * @returns {number} How many corners went.
   */
  function pinchNearCorners(outline, face) {
    let collapsed = 0
    for (let which = 0; which < outline.loops.length; which += 1) {
      const loop = outline.loops[which]
      const size = loop.length
      if (size < 5) continue
      let found = false
      for (let i = 0; i < size && !found; i += 1) {
        for (let j = i + 2; j < size && !found; j += 1) {
          if (i === 0 && j === size - 1) continue
          if (distance(coordinates[loop[i]], coordinates[loop[j]]) >= SLIVER_RADIUS) continue
          const keep = loop[i]
          const drop = loop[j]
          // `keep` is not beside `drop`, so this is empty only when no other face uses `drop`.
          const alongside = collapsible(drop, keep, face)
          if (alongside === null || alongside.collapsing.length + alongside.renaming.length !== 0) continue
          const inner = loop.slice(i, j)
          const outer = [...loop.slice(j + 1), ...loop.slice(0, i + 1)]
          const parts = [inner, outer].filter((part) => part.length >= 3)
          outline.loops.splice(which, 1, ...parts)
          absorb(drop, keep)
          collapsed += 1
          found = true
        }
      }
      if (found) which -= 1
    }
    return collapsed
  }

  /** @param {number} drop @param {number} keep */
  function absorb(drop, keep) {
    const taken = absorbed.get(drop) ?? []
    absorbed.delete(drop)
    for (const id of [drop, ...taken]) mergedInto.set(id, keep)
    absorbed.set(keep, [...(absorbed.get(keep) ?? []), drop, ...taken])
  }

  /**
   * {@link sharedSide}, after the corner-level rules: `keep` as written lies on every box face
   * `drop`, and each corner already collapsed onto it, lies on (module comment, "On the bounding
   * box"); `drop` is on one loop of `face` only; every corner already collapsed onto it stays
   * within {@link MOVE_CAP} of `keep`; the move folds nothing; and it changes the volume the
   * surface encloses by no more than `budget` ({@link RENAME_BULGE} of the solid, at most
   * {@link BULGE_CAP_MM3}).
   *
   * @param {number} drop @param {number} keep @param {number} face
   * @returns {Alongside | null}
   */
  function collapsible(drop, keep, face) {
    let onBox = held[drop]
    for (const id of absorbed.get(drop) ?? []) onBox |= held[id]
    if ((onBox & ~written[keep]) !== 0) return null
    // A pinch leaves its corner on two loops of the face; it stays, or one loop would keep it.
    if (/** @type {Outline} */ (outlines.get(face)).loops.filter((loop) => loop.includes(drop)).length > 1) return null
    const there = coordinates[keep]
    for (const id of absorbed.get(drop) ?? []) {
      const here = coordinates[id]
      if (Math.hypot(here[0] - there[0], here[1] - there[1], here[2] - there[2]) >= MOVE_CAP) return null
    }
    const alongside = sharedSide(drop, keep, face)
    if (alongside === null || foldsNeighbour(drop, keep, face)) return null
    // The face's own loop, and the others losing `drop`, must not end up flat on another face.
    const own = /** @type {Outline} */ (outlines.get(face)).loops.find((loop) => loop.includes(drop))
    for (const loop of own ? [own, ...alongside.collapsing] : alongside.collapsing) {
      if (liesFlatOnAnother(loop, loop.filter((id) => id !== drop), keep)) return null
    }
    for (const loop of alongside.renaming) {
      if (liesFlatOnAnother(loop, loop.map((id) => (id === drop ? keep : id)), keep)) return null
    }
    // The move may not change the volume the surface encloses by more than the budget: a skin kept
    // on purpose, thinner than the radius, is not a sliver to fold away (`TODO/FIND-core-149`).
    if (Math.abs(volumeMoved(drop, keep)) > budget) return null
    return alongside
  }

  /**
   * How much the volume the surface encloses changes when `drop`, and every corner already
   * collapsed onto it, moves onto `keep`: every polygon that uses them, as the serializer will
   * triangulate it, before and after. Signed, in mm³.
   *
   * @param {number} drop @param {number} keep
   * @returns {number}
   */
  function volumeMoved(drop, keep) {
    const origin = coordinates[keep]
    const move = new Map([[drop, keep]])
    /** @type {Set<number>} */
    const seen = new Set()
    let moved = 0
    for (const source of [drop, ...(absorbed.get(drop) ?? [])]) {
      for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
        const index = users[slot]
        if (seen.has(index)) continue
        seen.add(index)
        const before = collapse(trimmed.get(index) ?? ids[index], mergedInto)
        if (before.length < 3) continue
        const after = collapse(before, move)
        moved -= coneVolume(before.map((id) => coordinates[id]), origin)
        if (after.length >= 3) moved += coneVolume(after.map((id) => coordinates[id]), origin)
      }
    }
    return moved
  }

  /**
   * Whether every corner of `after`, what `loop` becomes, lies to within the weld on the plane of
   * a face that uses `keep`, other than the face `loop` belongs to: what was a thin wedge under that
   * face would become a lid on it.
   *
   * The face `loop` belongs to is skipped, not only the face being cleaned (`TODO/FIND-core-099`).
   * A loop always lies on its own face's plane, so for another face losing `drop` alongside, the
   * old check always answered yes, and no short side two faces share ever collapsed. Measured on a
   * spur gear turned by 86.2, 0, 137.9° and cut by a 2 mm hole: where the hole's edge crosses the
   * edge between two facets of a tooth's flank, the boolean wrote two corners 0.6 µm apart, and a
   * reader welding at 10 µm found 4 sides each walked four times.
   *
   * @param {number[]} loop @param {number[]} after @param {number} keep
   */
  function liesFlatOnAnother(loop, after, keep) {
    for (const owner of facesUsing(keep)) {
      if (/** @type {Outline} */ (outlines.get(owner)).loops.includes(loop)) continue
      const plane = /** @type {[number, number, number, number]} */ (planes.get(owner))
      if (after.every((id) => Math.abs(plane[0] * coordinates[id][0] + plane[1] * coordinates[id][1] + plane[2] * coordinates[id][2] - plane[3]) <= tolerance)) return true
    }
    return false
  }

  /**
   * The faces whose polygons use `id`, or a corner collapsed onto it.
   *
   * @param {number} id
   * @returns {Set<number>}
   */
  function facesUsing(id) {
    /** @type {Set<number>} */
    const owners = new Set()
    for (const source of [id, ...(absorbed.get(id) ?? [])]) {
      for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
        const owner = faceOf[users[slot]]
        if (owner !== -1 && outlines.has(owner)) owners.add(owner)
      }
    }
    return owners
  }

  /**
   * Whether moving `drop` onto `keep` would fold a polygon that is not being re-triangulated:
   * make it the same corners as another, walked the same way, turn one of the triangles the
   * serializer will cut it into over, or lay one flat on a face that uses `keep`. Measured at 96,600 triangles: a scan corner 21 micrometres below the
   * cutter's face, on the outline of a small sliver face of its own, collapsed onto a corner of
   * the cutter's face; the scan quad it belonged to kept a corner 85 micrometres off the face,
   * but the serializer's split of that quad laid one triangle flat on the face, wound the
   * other way.
   *
   * @param {number} drop @param {number} keep @param {number} face
   */
  function foldsNeighbour(drop, keep, face) {
    const facesAtKeep = facesUsing(keep)
    // Two polygons that would share every corner after the move: one is the other folded back
    // (measured on the tilted-cutter cut: the two scan triangles under a zero-width spike).
    const move = new Map([[drop, keep]])
    /** @type {Map<string, number[]>} */
    const shapes = new Map()
    /** @type {Set<string>} Shapes of the pairs the commit removes as folds. */
    const twins = new Set()
    /** @type {{ shape: string, after: number[], moved: boolean }[]} */
    const outside = []
    /** @type {Set<number>} */
    const seen = new Set()
    for (const source of [drop, keep, ...(absorbed.get(drop) ?? []), ...(absorbed.get(keep) ?? [])]) {
      for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
        const index = users[slot]
        if (faceOf[index] !== -1 || seen.has(index)) continue
        seen.add(index)
        const before = collapse(trimmed.get(index) ?? ids[index], mergedInto)
        const after = collapse(before, move)
        if (after.length < 3) continue
        const shape = after.slice().sort((left, right) => left - right).join(',')
        const twin = shapes.get(shape)
        // The same corners walked the other way is a zero-volume fold the move closes, which
        // the commit removes, both polygons; the same way round is a fold it would make.
        if (twin !== undefined && !reverses(twin, after)) return true
        if (twin !== undefined) twins.add(shape)
        shapes.set(shape, after)
        outside.push({ shape, after, moved: before.includes(drop) })
      }
    }
    // A side the move gives `keep` that a polygon not moved already walks the same way
    // (`TODO/FIND-core-094`): two walls that each had a side of their own now stack on one, and
    // once a pinch at the other end has moved too, four faces meet there. Measured on a planetary set
    // cut by a 2 mm hole: a planet's tooth within the sliver radius of the ring's, pinched at both
    // caps, left the 8 mm side down the planet's wall and the ring's one side of four triangles.
    // A sliver's own collapse joins sides walked opposite ways, which this lets through.
    /** @type {Set<number>} Directed sides at `keep`, `from * cornerCount + to`, of polygons not moved. */
    const walkedAtKeep = new Set()
    for (const { shape, after, moved } of outside) {
      if (moved || twins.has(shape)) continue
      for (let at = 0; at < after.length; at += 1) {
        const from = after[at]
        const to = after[(at + 1) % after.length]
        if (from === keep || to === keep) walkedAtKeep.add(from * cornerCount + to)
      }
    }
    for (const { shape, after, moved } of outside) {
      if (!moved || twins.has(shape)) continue
      for (let at = 0; at < after.length; at += 1) {
        const from = after[at]
        const to = after[(at + 1) % after.length]
        if ((from === keep || to === keep) && walkedAtKeep.has(from * cornerCount + to)) return true
      }
    }
    for (const source of [drop, ...(absorbed.get(drop) ?? [])]) {
      for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
        const index = users[slot]
        if (faceOf[index] !== -1) continue
        const before = collapse(trimmed.get(index) ?? ids[index], mergedInto)
        if (before.length < 3) continue
        const after = collapse(before, new Map([[drop, keep]]))
        if (after.length < 3) continue
        const from = newell(before.map((id) => coordinates[id]))
        /** @param {[number, number, number, number]} plane @param {Vec3} v */
        const onPlane = (plane, v) => Math.abs(plane[0] * v[0] + plane[1] * v[1] + plane[2] * v[2] - plane[3]) <= tolerance
        // Judge it as the serializer will write it: triangle by triangle.
        for (const triangle of serializerTriangles(after.map((id) => coordinates[id]))) {
          const to = newell(triangle)
          if (from[0] * to[0] + from[1] * to[1] + from[2] * to[2] <= 0) return true
          for (const owner of facesAtKeep) {
            const plane = /** @type {[number, number, number, number]} */ (planes.get(owner))
            // A polygon left out of a face already lies in that face's plane; staying there, wound
            // the same way (checked above), is no fold.
            if (excluded[index] === 1 && before.every((id) => onPlane(plane, coordinates[id]))) continue
            if (triangle.every((v) => onPlane(plane, v))) return true
          }
        }
      }
    }
    return false
  }

  /**
   * What the other outlines that use `drop` must do for the side `drop`–`keep` of `face` to
   * collapse, or `null` if it cannot. Every polygon using `drop`, or a corner already collapsed
   * onto it, must be one of these:
   *
   * - in `face`;
   * - outside every face (its corner moves with the collapse, checked by `foldsNeighbour`);
   * - left out of a face after a fault, only along a side of its own (see {@link leftOutMayLose});
   * - in a face whose outline also has the side `drop`–`keep`: that loop loses `drop` too
   *   (`collapsing`);
   * - in a face whose outline has `drop` once and `keep` nowhere: `drop` is renamed `keep` there
   *   (`renaming`), so that face's corner moves the same short way.
   *
   * ## Why a third face may move (`TODO/FIND-core-099`)
   *
   * Where four faces meet at one point, the boolean often writes two corners a few micrometres
   * apart, joined by a short side between two of the faces. Each of the other two faces touches
   * only one end, and before this rule each blocked the collapse its own way, so the pair stayed
   * and a reader that welds them sees needle triangles fold. Measured on a worm turned by
   * 0, 0, 212.6° and cut by a 2 mm hole: three such points, 5 to 9.7 µm apart, 18 sides open at a
   * 10 µm weld. The old note against renaming (worm 4 / 6 / 18) was measured while a later
   * collapse of `keep` still read only the polygons that had used `keep` at the start: a face that
   * had `drop` renamed was missed, and kept a corner that had already moved. This reads the users
   * of every corner collapsed onto `drop` as well.
   *
   * A renamed face is no longer quite flat. Once it is rebuilt, `cleanOnce` measures how far it
   * bulges off its plane and refuses more than {@link RENAME_BULGE} of the solid; a face refused
   * that way (`unrenamed`) is never renamed again, so the collapse stops here.
   *
   * @param {number} drop @param {number} keep @param {number} face
   * @returns {Alongside | null}
   */
  function sharedSide(drop, keep, face) {
    /** @type {Set<number>} */
    const others = new Set()
    for (const source of [drop, ...(absorbed.get(drop) ?? [])]) {
      for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
        const index = users[slot]
        if (excluded[index] === 1 && !leftOutMayLose(index, drop, keep)) return null
        const owner = faceOf[index]
        if (owner !== face && owner !== -1) others.add(owner)
      }
    }
    /** @type {Alongside} */
    const alongside = { collapsing: [], renaming: [], renamingFaces: [] }
    for (const owner of others) {
      const outline = /** @type {Outline} */ (outlines.get(owner))
      const loop = outline.loops.find((candidate) => candidate.includes(drop))
      if (!loop) return null
      const at = loop.indexOf(drop)
      if (loop[(at + 1) % loop.length] === keep || loop[(at - 1 + loop.length) % loop.length] === keep) {
        if (loop.length <= 3) return null
        alongside.collapsing.push(loop)
        continue
      }
      // A face a rename bulged too far on an earlier go (`RENAME_BULGE`) keeps its corners.
      if (faces[owner].some((index) => unrenamed[index] === 1)) return null
      // Renamed, the loop must still be a simple loop that touches no other loop of its face.
      if (loop.indexOf(drop, at + 1) !== -1 || outline.loops.some((other) => other.includes(keep) || (other !== loop && other.includes(drop)))) return null
      alongside.renaming.push(loop)
      alongside.renamingFaces.push(owner)
    }
    return alongside
  }

  /**
   * Whether polygon `index`, left out of its face after a fault, may lose `drop` to the collapse
   * onto `keep`. A polygon left out is usually a flat sliver, and moving its corner would fold it,
   * the very thing this pass is for. It may lose `drop` only where `keep` is its own next corner,
   * so it just loses that short side, and only if it is not thin across: twice its area over its
   * longest side is at least {@link SLIVER_RADIUS}.
   *
   * Measured on a planetary set turned by 89.1, 0, 86.8° and cut by a 2 mm hole
   * (`TODO/FIND-core-099`): a corner inside a cap was also used by a planet's wall and the ring's,
   * so the 13-corner cap polygon around it was left out, and that one polygon, 3.4 mm across,
   * blocked a 8.6 µm side at its far end.
   *
   * @param {number} index @param {number} drop @param {number} keep
   */
  function leftOutMayLose(index, drop, keep) {
    const now = collapse(trimmed.get(index) ?? ids[index], mergedInto)
    const at = now.indexOf(drop)
    if (now.length <= 3 || at === -1) return false
    if (now[(at + 1) % now.length] !== keep && now[(at - 1 + now.length) % now.length] !== keep) return false
    const { vertices } = polygons[index]
    let longest = 0
    for (let corner = 0; corner < vertices.length; corner += 1) longest = Math.max(longest, distance(vertices[corner], vertices[(corner + 1) % vertices.length]))
    return (2 * polygonArea(vertices)) / longest >= SLIVER_RADIUS
  }

  /**
   * Sides of polygons outside `face` that join two corners of its outline: a fin standing on
   * the face (measured at 96,600 triangles, next to the `FIND-io-033` four-face edge). The new
   * triangles must not use one as a diagonal, or that side would carry four faces.
   *
   * @param {Outline} outline @param {number} face
   * @returns {Set<number>} Keyed `min(a, b) * cornerCount + max(a, b)`, in corner ids.
   */
  function chordsOf(outline, face) {
    const onOutline = new Set(outline.loops.flat())
    /** @type {Set<number>} */
    const chords = new Set()
    for (const id of onOutline) {
      for (const source of [id, ...(absorbed.get(id) ?? [])]) {
        for (let slot = start[source]; slot < start[source + 1]; slot += 1) {
          const index = users[slot]
          if (faceOf[index] === face) continue
          const polygonIds = trimmed.get(index) ?? ids[index]
          const at = polygonIds.indexOf(source)
          if (at === -1) continue
          for (const other of [polygonIds[(at + 1) % polygonIds.length], polygonIds[(at - 1 + polygonIds.length) % polygonIds.length]]) {
            const now = mergedInto.get(other) ?? other
            if (now !== id && onOutline.has(now)) chords.add(Math.min(id, now) * cornerCount + Math.max(id, now))
          }
        }
      }
    }
    return chords
  }

  // Triangulate each face from what is left.
  /** @type {Map<number, number[][]>} face → triangles as corner ids */
  const triangulated = new Map()
  for (const [face, outline] of outlines) {
    const members = faces[face]
    const reference = members[0]
    const chordSet = chordsOf(outline, face)
    const triangles = triangulateFace(outline.loops, coordinates, [nx[reference], ny[reference], nz[reference]], chordSet)
    if (triangles !== null) triangulated.set(face, triangles)
    else failed.push(...members)
  }
  if (failed.length > 0) return { changed: 0, failed, bulging: [] }

  // A face that had a corner renamed is no longer flat: the volume between its new triangles and
  // its plane must stay within the budget, or the go is redone with that face's corners kept.
  /** @type {number[]} */
  const bulging = []
  for (const face of renamedFaces) {
    const plane = /** @type {[number, number, number, number]} */ (planes.get(face))
    let bulge = 0
    for (const triangle of /** @type {number[][]} */ (triangulated.get(face))) {
      const points = triangle.map((id) => coordinates[id])
      let height = 0
      for (const point of points) height += plane[0] * point[0] + plane[1] * point[1] + plane[2] * point[2] - plane[3]
      bulge += (polygonArea(points) * height) / 3
    }
    if (Math.abs(bulge) > budget) bulging.push(...faces[face])
  }
  if (bulging.length > 0) return { changed: 0, failed: [], bulging }

  let changed = 0
  /** @type {number[]} Where in `keptPolygons` the polygons a collapse touched landed. */
  const collapsedAt = []
  /** @type {Map<number, number>} Where in `keptPolygons` a new triangle landed → the face it is of. */
  const rebuiltAt = new Map()
  /** @type {{ vertices: Vec3[] }[]} */
  const keptPolygons = []
  /** @type {number[][]} */
  const keptIds = []
  for (let index = 0; index < count; index += 1) {
    if (faceOf[index] !== -1) {
      changed += 1
      continue
    }
    let trim = trimmed.get(index)
    const collapsedHere = mergedInto.size > 0 && ids[index].some((id) => mergedInto.has(id))
    if (collapsedHere) trim = collapse(trim ?? ids[index], mergedInto)
    // Either of a pair the collapse folded shut uses the corner it kept.
    const atSurvivor = collapsedHere || (absorbed.size > 0 && ids[index].some((id) => absorbed.has(id)))
    if (trim) {
      changed += 1
      if (trim.length < 3) continue
      if (atSurvivor) collapsedAt.push(keptPolygons.length)
      // A corner it keeps keeps its own vertex; only a collapsed one takes its new corner's.
      const own = polygons[index].vertices
      const polygonIds = ids[index]
      keptPolygons.push({ vertices: trim.map((id) => (polygonIds.includes(id) ? own[polygonIds.indexOf(id)] : /** @type {Vec3} */ (coordinates[id]))) })
      keptIds.push(trim)
      continue
    }
    if (atSurvivor) collapsedAt.push(keptPolygons.length)
    keptPolygons.push(polygons[index])
    keptIds.push(ids[index])
  }
  // The new triangles go in the same checks (`TODO/FIND-core-099`): two walls facing each other
  // across a gap under the radius, each rebuilt as a face, can be collapsed onto the same three
  // corners. Measured on a planetary set turned by 89.1, 0, 86.8° and cut by a 2 mm hole: a
  // planet's flank and the ring's, one triangle each, walked opposite ways, so one side of the file
  // carried four triangles.
  for (const [face, triangles] of triangulated) {
    for (const triangle of triangles) {
      collapsedAt.push(keptPolygons.length)
      rebuiltAt.set(keptPolygons.length, face)
      keptPolygons.push({ vertices: triangle.map((id) => /** @type {Vec3} */ (coordinates[id])) })
      keptIds.push(triangle)
    }
  }
  // Two polygons a collapse made the same corners, walked opposite ways (the scan's two
  // triangles under a zero-width spike): a fold of no volume. Both go; every side they had is
  // still walked once each way by what is left.
  /** @type {Map<string, number>} */
  const collapsedShapes = new Map()
  const gone = new Uint8Array(keptPolygons.length)
  for (const at of collapsedAt) {
    const shape = keptIds[at].slice().sort((left, right) => left - right).join(',')
    const twin = collapsedShapes.get(shape)
    if (twin !== undefined && gone[twin] === 0 && reverses(keptIds[twin], keptIds[at])) {
      gone[twin] = 1
      gone[at] = 1
      changed += 2
      collapsedShapes.delete(shape)
    } else {
      collapsedShapes.set(shape, at)
    }
  }
  // Two that walk back along two sides of each other in a row share a triangle of no volume.
  const shared = cutSharedRuns(keptPolygons, keptIds, collapsedAt, gone, (vertex) => facesAt(vertex) !== 0)
  changed += shared.changed
  // One it had to leave, because its tip holds the bounding box, is a flap lying on its neighbour:
  // the go is redone without what made it (`TODO/FIND-core-159`).
  const flapped = new Set(shared.left.flatMap((at) => rebuiltAt.get(at) ?? []))
  if (flapped.size > 0) {
    const renamed = [...flapped].filter((face) => renamedFaces.has(face))
    if (renamed.length > 0) return { changed: 0, failed: [], bulging: renamed.flatMap((face) => faces[face]) }
    return { changed: 0, failed: [...flapped].flatMap((face) => faces[face]), bulging: [] }
  }
  if (gone.includes(1)) {
    let write = 0
    for (let at = 0; at < keptPolygons.length; at += 1) {
      if (gone[at] === 1) continue
      keptPolygons[write] = keptPolygons[at]
      keptIds[write] = keptIds[at]
      write += 1
    }
    keptPolygons.length = write
    keptIds.length = write
  }
  // The rules above keep the bounding box by construction; this is the net under them, for a
  // polygon a collapse folded shut or emptied, whose own vertices go unchecked. A box that moved
  // by a bit leaves every face this go rebuilt as it was.
  if (!sameBox(keptPolygons, min, max)) return { changed: 0, failed: faces.flat(), bulging: [] }
  polygons.length = 0
  ids.length = 0
  for (let at = 0; at < keptPolygons.length; at += 1) {
    polygons.push(keptPolygons[at])
    ids.push(keptIds[at])
  }
  return { changed, failed: [], bulging: [] }
}

/**
 * Whether `polygons` have exactly the bounding box `min`–`max`, bit for bit.
 *
 * @param {{ vertices: Vec3[] }[]} polygons @param {number[]} min @param {number[]} max
 * @returns {boolean}
 */
function sameBox(polygons, min, max) {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const { vertices } of polygons) {
    for (const vertex of vertices) {
      for (let axis = 0; axis < 3; axis += 1) {
        if (vertex[axis] < low[axis]) low[axis] = vertex[axis]
        if (vertex[axis] > high[axis]) high[axis] = vertex[axis]
      }
    }
  }
  return [0, 1, 2].every((axis) => low[axis] === min[axis] && high[axis] === max[axis])
}

/**
 * Whether two corner lists are the same loop walked opposite ways.
 *
 * @param {number[]} first @param {number[]} second
 */
function reverses(first, second) {
  if (first.length !== second.length) return false
  const start = second.indexOf(first[0])
  if (start === -1) return false
  for (let at = 0; at < first.length; at += 1) {
    if (first[at] !== second[(start - at + second.length) % second.length]) return false
  }
  return true
}

/**
 * Cut the triangle two polygons share out of both, wherever a collapse left one walking
 * `x → y → z` and the other `z → y → x` (`TODO/FIND-core-094`). Mutates the arrays in place;
 * a polygon left with fewer than three corners is marked in `gone`.
 *
 * ## Why
 *
 * Two walls facing each other across a gap thinner than {@link SLIVER_RADIUS} have their corners
 * collapsed together where the caps are cleaned. When every corner meets, the two are twins walked
 * opposite ways, and the commit drops both. When only some do, they are left lying on each other:
 * measured on a planetary set turned by 89.1, 0, 86.8° and cut by a 2 mm hole, a planet's tooth
 * flank and the ring's, 12.8 micrometres apart at the fourth corner, shared three. The serializer
 * cuts each quad along its first diagonal, the same side for both, and that side carried four
 * triangles in the file.
 *
 * ## What it does
 *
 * Taking `y` out of both removes triangle `x, y, z` from one and `z, y, x` from the other, which
 * cancel: the sides `x–y` and `y–z` lose one walk each way, and `x–z` gains one each way. No corner
 * moves, every side keeps its balance, and the volume changes only by the two triangles'
 * difference, a weld at most. A polygon that is then two corners was the shared triangle itself. It
 * repeats until no pair is left, so two polygons that share all their corners end up both gone, as
 * twins do. A `y` that `pinned` holds (a vertex on the bounding box) stays, and the two polygons are
 * reported in `left`.
 *
 * @param {{ vertices: Vec3[] }[]} polygons
 * @param {number[][]} ids Per polygon, its corner ids.
 * @param {number[]} candidates Indices into `polygons` a collapse touched.
 * @param {Uint8Array} gone Per polygon, 1 once dropped.
 * @param {(vertex: Vec3) => boolean} pinned
 * @returns {{ changed: number, left: number[] }} How many polygons changed, and the indices of those
 *   still sharing a triangle that `pinned` holds.
 */
function cutSharedRuns(polygons, ids, candidates, gone, pinned) {
  let changed = 0
  /** @type {number[]} */
  let left = []
  for (let round = 0; round < candidates.length; round += 1) {
    /** @type {Map<string, number>} `x,y,z` → the polygon walking those three corners in a row. */
    const runs = new Map()
    for (const at of candidates) {
      if (gone[at] === 1) continue
      const polygonIds = ids[at]
      for (let corner = 0; corner < polygonIds.length; corner += 1) {
        runs.set(`${polygonIds[corner]},${polygonIds[(corner + 1) % polygonIds.length]},${polygonIds[(corner + 2) % polygonIds.length]}`, at)
      }
    }
    let cut = false
    left = []
    for (const at of candidates) {
      if (gone[at] === 1) continue
      const polygonIds = ids[at]
      for (let corner = 0; corner < polygonIds.length && !cut; corner += 1) {
        const x = polygonIds[corner]
        const middle = (corner + 1) % polygonIds.length
        const y = polygonIds[middle]
        const z = polygonIds[(corner + 2) % polygonIds.length]
        const other = runs.get(`${z},${y},${x}`)
        if (other === undefined || other === at || gone[other] === 1) continue
        const otherIds = ids[other]
        const otherMiddle = (otherIds.indexOf(z) + 1) % otherIds.length
        if (pinned(polygons[at].vertices[middle]) || pinned(polygons[other].vertices[otherMiddle])) {
          left.push(at, other)
          continue
        }
        for (const [index, where] of /** @type {[number, number][]} */ ([
          [at, middle],
          [other, otherMiddle],
        ])) {
          const vertices = polygons[index].vertices.slice()
          vertices.splice(where, 1)
          polygons[index] = { vertices }
          ids[index] = ids[index].slice()
          ids[index].splice(where, 1)
          if (vertices.length < 3) gone[index] = 1
        }
        changed += 2
        cut = true
      }
      if (cut) break
    }
    if (!cut) break
  }
  return { changed, left }
}

/**
 * A polygon's corner ids with collapsed corners replaced by the ones they became, and the
 * sides that shrank to nothing dropped. It can come back with fewer than three corners (the
 * polygon was a sliver along a collapsed side) or visiting a corner twice (left to
 * `watertight.js`'s loop split).
 *
 * @param {number[]} polygonIds @param {Map<number, number>} mergedInto
 * @returns {number[]}
 */
function collapse(polygonIds, mergedInto) {
  /** @type {number[]} */
  const kept = []
  for (const id of polygonIds) {
    const now = mergedInto.get(id) ?? id
    if (kept.length > 0 && kept[kept.length - 1] === now) continue
    kept.push(now)
  }
  while (kept.length > 1 && kept[kept.length - 1] === kept[0]) kept.pop()
  return kept
}

/**
 * @typedef {object} Outline
 * @property {number[][]} loops Corner ids, each loop walked the way the face's sides are.
 * @property {number} area The face's signed area, summed over its polygons, in mm².
 */

/**
 * What a collapse of `drop` onto `keep` does to the outlines of faces other than the one being
 * cleaned.
 *
 * @typedef {object} Alongside
 * @property {number[][]} collapsing Loops that also have the side `drop`–`keep`: they lose `drop`.
 * @property {number[][]} renaming Loops that have `drop` but not `keep`: `drop` becomes `keep`.
 * @property {number[]} renamingFaces The face each of `renaming` belongs to.
 */

/**
 * Whether a polygon is thinner than {@link SLIVER_RADIUS} anywhere: two of its corners that
 * close, or a corner that close to a side it is not on.
 *
 * @param {Vec3[]} vertices
 * @param {number[]} polygonIds
 * @param {number} area
 * @returns {boolean}
 */
function isSliver(vertices, polygonIds, area) {
  let longest = 0
  for (let corner = 0; corner < vertices.length; corner += 1) {
    const a = vertices[corner]
    const b = vertices[(corner + 1) % vertices.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (length < SLIVER_RADIUS && polygonIds[corner] !== polygonIds[(corner + 1) % vertices.length]) return true
    if (length > longest) longest = length
  }
  // Every polygon here is convex or nearly so; its narrowest width is at most 2·area / longest side.
  return (2 * area) / longest < SLIVER_RADIUS
}

/**
 * The outline of one flat face: the sides its polygons walk that no other polygon of the face
 * walks back, chained into loops. When that is not a clean set of simple loops — a side walked
 * twice, two loops touching at a corner — or a corner inside the face (on no loop) is also used
 * outside it, the corners at fault come back as `bad` instead (empty: the whole face).
 *
 * The last one is measured, not hypothetical: at 96,600 triangles `FIND-io-031`'s cut has a scan
 * polygon lying along a crease inside the cutter's top face (the `FIND-io-033` four-face edge).
 *
 * Polygons that share a corner id may hold coordinates up to the weld radius apart, so the
 * outline's area (read at one coordinate per id) may differ from the polygons' own by up to that
 * times its length. Anything more means the outline is not this face's, and the whole face is bad.
 *
 * A face's polygons go and its new triangles are written at one coordinate per corner, so the
 * bounding box must not hang on anything else of theirs (module comment, "On the bounding box"):
 * a corner whose vertices hold box faces its written coordinate does not is bad, and so is a
 * corner inside the face on a box face that no outline corner holds.
 *
 * @param {number[]} members
 * @param {{ polygons: { vertices: Vec3[] }[], ids: number[][], cornerCount: number, start: Int32Array, users: Int32Array, faceOf: Int32Array, coordinates: Vec3[], held: Uint8Array, written: Uint8Array }} mesh
 *   `held`: per corner, the box faces any of its vertices lies on; `written`: those its coordinate does.
 * @param {number} face
 * @param {Vec3} normal The face's unit normal; a polygon wound against it counts negative.
 * @param {number} weld The radius inside which two corners share an id, in mm.
 * @returns {Outline | { bad: number[] }}
 */
function outlineOf(members, mesh, face, normal, weld) {
  const { polygons, ids, cornerCount, start, users, faceOf, coordinates, held, written } = mesh
  /** @type {Map<number, number>} directed side → net walks */
  const sides = new Map()
  let area = 0
  for (const index of members) {
    const polygonIds = ids[index]
    for (let corner = 0; corner < polygonIds.length; corner += 1) {
      const from = polygonIds[corner]
      const to = polygonIds[(corner + 1) % polygonIds.length]
      const reverse = to * cornerCount + from
      const back = sides.get(reverse)
      if (back !== undefined) {
        if (back === 1) sides.delete(reverse)
        else sides.set(reverse, back - 1)
        continue
      }
      const key = from * cornerCount + to
      sides.set(key, (sides.get(key) ?? 0) + 1)
    }
    area += signedArea(polygons[index].vertices, normal)
  }
  /** @type {Map<number, number>} corner → the corner after it on the outline */
  const nextOf = new Map()
  for (const [key, walks] of sides) {
    const from = Math.floor(key / cornerCount)
    if (walks !== 1) return { bad: [from, key - from * cornerCount] }
    if (nextOf.has(from)) return { bad: [from] }
    nextOf.set(from, key - from * cornerCount)
  }
  /** @type {number[][]} */
  const loops = []
  const visited = new Set()
  for (const first of nextOf.keys()) {
    if (visited.has(first)) continue
    /** @type {number[]} */
    const loop = []
    let id = first
    while (!visited.has(id)) {
      visited.add(id)
      loop.push(id)
      const next = nextOf.get(id)
      if (next === undefined) return { bad: [id] }
      id = next
    }
    if (id !== first || loop.length < 3) return { bad: loop }
    loops.push(loop)
  }
  // The box faces the outline will hold, as written.
  let outlineFaces = 0
  for (const id of visited) outlineFaces |= written[id]
  // A corner inside the face must belong to the face alone, and every box face it lies on must
  // be held by the outline: it is about to disappear. A corner on the outline is written at one
  // coordinate, which must lie on every box face any of its vertices does.
  for (const index of members) {
    for (const id of ids[index]) {
      if (visited.has(id)) {
        if ((held[id] & ~written[id]) !== 0) return { bad: [id] }
        continue
      }
      if ((held[id] & ~outlineFaces) !== 0) return { bad: [id] }
      for (let slot = start[id]; slot < start[id + 1]; slot += 1) if (faceOf[users[slot]] !== face) return { bad: [id] }
    }
  }
  let outlineArea = 0
  let perimeter = 0
  for (const loop of loops) {
    const points = loop.map((id) => coordinates[id])
    outlineArea += signedArea(points, normal)
    for (let at = 0; at < points.length; at += 1) {
      const a = points[at]
      const b = points[(at + 1) % points.length]
      perimeter += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    }
  }
  if (Math.abs(outlineArea - area) > 2 * weld * perimeter + AREA_SLACK * Math.max(1, Math.abs(area))) return { bad: [] }
  return { loops, area }
}

/** @param {Vec3} a @param {Vec3} b @returns {number} */
function distance(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
}

/**
 * The triangles `@jscad/stl-serializer` will cut a polygon into (its `generalize` →
 * `triangulatePolygons`): a triangle as it is, a quad along its first diagonal, anything larger
 * as a fan around its centroid.
 *
 * @param {Vec3[]} points
 * @returns {Vec3[][]}
 */
function serializerTriangles(points) {
  if (points.length === 3) return [points]
  if (points.length === 4) return [[points[0], points[1], points[2]], [points[0], points[2], points[3]]]
  /** @type {Vec3} */
  const middle = [0, 0, 0]
  for (const point of points) for (let axis = 0; axis < 3; axis += 1) middle[axis] += point[axis] / points.length
  return points.map((point, at) => [middle, point, points[(at + 1) % points.length]])
}

/**
 * The signed volume of the cone from `origin` over a polygon, cut into the triangles the
 * serializer will write ({@link serializerTriangles}). Summed over a closed surface it is the
 * volume enclosed, wherever `origin` is; summed over the polygons one move changes, before and
 * after, it is how much that move changes it.
 *
 * @param {Vec3[]} points @param {Vec3} origin
 * @returns {number} In mm³.
 */
function coneVolume(points, origin) {
  let volume = 0
  for (const [a, b, c] of serializerTriangles(points)) {
    const ax = a[0] - origin[0]
    const ay = a[1] - origin[1]
    const az = a[2] - origin[2]
    const bx = b[0] - origin[0]
    const by = b[1] - origin[1]
    const bz = b[2] - origin[2]
    const cx = c[0] - origin[0]
    const cy = c[1] - origin[1]
    const cz = c[2] - origin[2]
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return volume
}

/**
 * A polygon's Newell vector: its normal, twice its area long.
 *
 * @param {Vec3[]} vertices @returns {Vec3}
 */
function newell(vertices) {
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

/** @param {Vec3[]} vertices @returns {number} Unsigned area. */
function polygonArea(vertices) {
  const [x, y, z] = newell(vertices)
  return Math.hypot(x, y, z) / 2
}

/**
 * A polygon's area as seen along `normal`: negative when it is wound the other way. Summed over
 * a face, a fold cancels the strip it lies on, exactly as its sides cancel in the outline.
 *
 * @param {Vec3[]} vertices @param {Vec3} normal @returns {number}
 */
function signedArea(vertices, normal) {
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
  return (x * normal[0] + y * normal[1] + z * normal[2]) / 2
}

/**
 * Whether `point` lies within `tolerance` of the segment `from`–`to`, strictly between its ends.
 *
 * @param {Vec3} point @param {Vec3} from @param {Vec3} to @param {number} tolerance
 */
function straight(point, from, to, tolerance) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  if (!(lengthSquared > 0)) return false
  const along = ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy + (point[2] - from[2]) * dz) / lengthSquared
  if (!(along > 0 && along < 1)) return false
  const ox = from[0] + dx * along - point[0]
  const oy = from[1] + dy * along - point[1]
  const oz = from[2] + dz * along - point[2]
  return ox * ox + oy * oy + oz * oz <= tolerance * tolerance
}

/**
 * Whether `loop` walks `before → id → after` consecutively.
 *
 * @param {number[]} loop @param {number} id @param {number} before @param {number} after
 */
function passesThrough(loop, id, before, after) {
  const at = loop.indexOf(id)
  if (at === -1 || loop.indexOf(id, at + 1) !== -1) return false
  return loop[(at - 1 + loop.length) % loop.length] === before && loop[(at + 1) % loop.length] === after
}

/**
 * Triangulate one flat face from its loops: each hole bridged into the outer loop around it,
 * ear clipping that always cuts the fattest ear left, then Delaunay flips. Every corner of every
 * loop is used and none is added. `null` if it cannot be done cleanly. There can be several
 * outer loops: a face pinched at a corner is two.
 *
 * @param {number[][]} loops Corner ids; outer loops counter-clockwise seen from `normal`, holes clockwise.
 * @param {Vec3[]} coordinates Per corner id.
 * @param {Vec3} normal The face's unit normal.
 * @param {Set<number>} [chords] Corner pairs (`min * count + max`, `count` the length of
 *   `coordinates`) the triangles must not join with a new side.
 * @returns {number[][] | null} Triangles as corner ids, wound like the face. They add up to the
 *   loops' area and are each wound the face's way, or the result is `null`.
 */
export function triangulateFace(loops, coordinates, normal, chords = new Set()) {
  // Project onto the plane's dominant axis, mirrored so the face stays counter-clockwise.
  const axis = Math.abs(normal[0]) >= Math.abs(normal[1]) && Math.abs(normal[0]) >= Math.abs(normal[2]) ? 0 : Math.abs(normal[1]) >= Math.abs(normal[2]) ? 1 : 2
  const uAxis = (axis + 1) % 3
  const vAxis = (axis + 2) % 3
  const flip = normal[axis] < 0
  const origin = coordinates[loops[0][0]]
  /** @type {number[]} */
  const pointIds = []
  /** @type {number[]} */
  const us = []
  /** @type {number[]} */
  const vs = []
  const rings = loops.map((loop) =>
    loop.map((id) => {
      const point = coordinates[id]
      pointIds.push(id)
      us.push(point[uAxis] - origin[uAxis])
      vs.push(flip ? -(point[vAxis] - origin[vAxis]) : point[vAxis] - origin[vAxis])
      return pointIds.length - 1
    })
  )
  const count = coordinates.length
  /** Whether a new side between two points would lie on a forbidden chord. @param {number} a @param {number} b */
  const forbidden = (a, b) => chords.size > 0 && chords.has(Math.min(pointIds[a], pointIds[b]) * count + Math.max(pointIds[a], pointIds[b]))
  // How much a projected area is worth in the plane.
  const scale = 1 / Math.abs(normal[axis])
  const signed = rings.map((ring) => ringArea(ring, us, vs))
  const expected = signed.reduce((sum, value) => sum + value, 0) * scale
  const outers = rings.filter((_, at) => signed[at] > 0)
  if (outers.length === 0) return null
  /** @type {number[][][]} Per outer loop, the holes inside it. */
  const holesOf = outers.map(() => [])
  for (let at = 0; at < rings.length; at += 1) {
    if (!(signed[at] < 0)) continue
    const hole = rings[at]
    // The smallest outer loop that holds a corner of the hole no outer loop shares.
    let home = -1
    let homeArea = Infinity
    for (let which = 0; which < outers.length; which += 1) {
      const outer = outers[which]
      const ids = new Set(outer.map((point) => pointIds[point]))
      const probe = hole.find((point) => !ids.has(pointIds[point]))
      if (probe === undefined || !insideRing(probe, outer, us, vs)) continue
      const area = ringArea(outer, us, vs)
      if (area < homeArea) {
        home = which
        homeArea = area
      }
    }
    if (home === -1) return null
    holesOf[home].push(hole)
  }
  /** @type {number[][]} */
  const triangles = []
  for (let which = 0; which < outers.length; which += 1) {
    const ring = bridgeHoles(outers[which], holesOf[which], us, vs, forbidden)
    if (ring === null) return null
    const part = clipEars(ring, us, vs, forbidden)
    if (part === null) return null
    triangles.push(...part)
  }
  flipToDelaunay(triangles, us, vs, forbidden)

  let total = 0
  for (const [a, b, c] of triangles) {
    const doubled = (us[b] - us[a]) * (vs[c] - vs[a]) - (vs[b] - vs[a]) * (us[c] - us[a])
    if (!(doubled > 0)) return null
    if (pointIds[a] === pointIds[b] || pointIds[b] === pointIds[c] || pointIds[c] === pointIds[a]) return null
    total += (doubled / 2) * scale
  }
  if (Math.abs(total - expected) > AREA_SLACK * Math.max(1, Math.abs(expected))) return null
  return triangles.map((triangle) => triangle.map((point) => pointIds[point]))
}

/**
 * Even-odd point in polygon.
 *
 * @param {number} point @param {number[]} ring @param {number[]} us @param {number[]} vs
 */
function insideRing(point, ring, us, vs) {
  const u = us[point]
  const v = vs[point]
  let inside = false
  for (let at = 0, before = ring.length - 1; at < ring.length; before = at, at += 1) {
    const a = ring[at]
    const b = ring[before]
    if (vs[a] > v !== vs[b] > v && u < ((us[b] - us[a]) * (v - vs[a])) / (vs[b] - vs[a]) + us[a]) inside = !inside
  }
  return inside
}

/** @param {number[]} ring @param {number[]} us @param {number[]} vs @returns {number} */
function ringArea(ring, us, vs) {
  let sum = 0
  for (let at = 0; at < ring.length; at += 1) {
    const a = ring[at]
    const b = ring[(at + 1) % ring.length]
    sum += us[a] * vs[b] - us[b] * vs[a]
  }
  return sum / 2
}

/** @param {number} a @param {number} b @param {number} c @param {number[]} us @param {number[]} vs */
function orient(a, b, c, us, vs) {
  return (us[b] - us[a]) * (vs[c] - vs[a]) - (vs[b] - vs[a]) * (us[c] - us[a])
}

/**
 * Whether segments `ab` and `cd` touch anywhere (collinear overlap included).
 *
 * @param {number} a @param {number} b @param {number} c @param {number} d
 * @param {number[]} us @param {number[]} vs
 */
function segmentsTouch(a, b, c, d, us, vs) {
  const d1 = orient(c, d, a, us, vs)
  const d2 = orient(c, d, b, us, vs)
  const d3 = orient(a, b, c, us, vs)
  const d4 = orient(a, b, d, us, vs)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
  /** @param {number} p @param {number} q @param {number} r */
  const onSegment = (p, q, r) =>
    Math.min(us[p], us[q]) <= us[r] && us[r] <= Math.max(us[p], us[q]) && Math.min(vs[p], vs[q]) <= vs[r] && vs[r] <= Math.max(vs[p], vs[q])
  return (d1 === 0 && onSegment(c, d, a)) || (d2 === 0 && onSegment(c, d, b)) || (d3 === 0 && onSegment(a, b, c)) || (d4 === 0 && onSegment(a, b, d))
}

/**
 * Join every hole to the outer loop with a two-way cut, earcut style: the hole's rightmost
 * corner to the nearest outer corner it can see.
 *
 * A hole that already shares a corner with the ring (the outer loop, or a hole joined before it)
 * is joined there instead, with no cut (`TODO/FIND-core-094`). {@link cleanFlatFaces}'s pinch makes
 * such holes: a neck in one hole, two corners of it within the sliver radius, splits it into two
 * loops through one corner. Measured on a planetary set cut by a 2 mm hole: one 2,514-corner hole in
 * a cap pinched into it and six 33-corner ones, each touching it at one corner. A cut from a small
 * hole's rightmost corner went to that shared corner, its nearest visible one, straight across the
 * small hole; the ring crossed itself, ear clipping found no ear, and the whole cap kept its sweep
 * strips (a 0.19 micrometre strip there the serializer's snap then dropped, leaving 4 open sides).
 *
 * @param {number[]} outer @param {number[][]} holes @param {number[]} us @param {number[]} vs
 * @param {(a: number, b: number) => boolean} forbidden
 * @returns {number[] | null}
 */
function bridgeHoles(outer, holes, us, vs, forbidden) {
  let ring = outer.slice()
  const pending = holes.map((hole) => {
    let best = 0
    for (let at = 1; at < hole.length; at += 1) if (us[hole[at]] > us[hole[best]]) best = at
    return { hole, at: best }
  })
  pending.sort((left, right) => us[right.hole[right.at]] - us[left.hole[left.at]])
  for (let which = 0; which < pending.length; which += 1) {
    const { hole, at } = pending[which]
    const touching = spliceAtSharedCorner(ring, hole, us, vs)
    if (touching !== null) {
      ring = touching
      continue
    }
    const m = hole[at]
    const order = ring.map((_, index) => index)
    order.sort((left, right) => Math.hypot(us[ring[left]] - us[m], vs[ring[left]] - vs[m]) - Math.hypot(us[ring[right]] - us[m], vs[ring[right]] - vs[m]))
    let chosen = -1
    for (const index of order) {
      const p = ring[index]
      if (forbidden(p, m)) continue
      if (!insideWedge(ring[(index - 1 + ring.length) % ring.length], p, ring[(index + 1) % ring.length], m, us, vs)) continue
      if (!clearOf(p, m, ring, us, vs)) continue
      let blocked = false
      for (let other = which; other < pending.length && !blocked; other += 1) blocked = !clearOf(p, m, pending[other].hole, us, vs)
      if (blocked) continue
      chosen = index
      break
    }
    if (chosen === -1) return null
    const walk = [...hole.slice(at), ...hole.slice(0, at), m]
    ring = [...ring.slice(0, chosen + 1), ...walk, ring[chosen], ...ring.slice(chosen + 1)]
  }
  return ring
}

/**
 * `ring` with `hole` walked in at a corner the two share, or `null` if they share none where the
 * hole fits: at the ring's copy `p` of that corner, between its sides `a → p → b`, both of the
 * hole's sides at the corner must leave `p` into the face. The ring then walks `a → p`, all the way
 * round the hole back to `p`, then `p → b`, so it visits `p` twice and adds no side; ear clipping
 * already takes a corner visited twice (a cut's two ends).
 *
 * @param {number[]} ring @param {number[]} hole Point indices; the hole clockwise.
 * @param {number[]} us @param {number[]} vs
 * @returns {number[] | null}
 */
function spliceAtSharedCorner(ring, hole, us, vs) {
  for (let at = 0; at < hole.length; at += 1) {
    const corner = hole[at]
    const before = hole[(at - 1 + hole.length) % hole.length]
    const after = hole[(at + 1) % hole.length]
    for (let index = 0; index < ring.length; index += 1) {
      const p = ring[index]
      if (p !== corner && !samePoint(p, corner, us, vs)) continue
      const a = ring[(index - 1 + ring.length) % ring.length]
      const b = ring[(index + 1) % ring.length]
      if (!insideWedge(a, p, b, after, us, vs) || !insideWedge(a, p, b, before, us, vs)) continue
      return [...ring.slice(0, index + 1), ...hole.slice(at + 1), ...hole.slice(0, at + 1), ...ring.slice(index + 1)]
    }
  }
  return null
}

/**
 * Whether direction `p → m` leaves `p` into the polygon, between its sides `a → p → b`.
 *
 * @param {number} a @param {number} p @param {number} b @param {number} m @param {number[]} us @param {number[]} vs
 */
function insideWedge(a, p, b, m, us, vs) {
  if (orient(a, p, b, us, vs) > 0) return orient(a, p, m, us, vs) > 0 && orient(p, b, m, us, vs) > 0
  return orient(a, p, m, us, vs) > 0 || orient(p, b, m, us, vs) > 0
}

/**
 * Whether segment `p`–`m` crosses or touches no side of `ring` except at `p` or `m` themselves.
 *
 * @param {number} p @param {number} m @param {number[]} ring @param {number[]} us @param {number[]} vs
 */
function clearOf(p, m, ring, us, vs) {
  for (let at = 0; at < ring.length; at += 1) {
    const a = ring[at]
    const b = ring[(at + 1) % ring.length]
    if (a === p || b === p || a === m || b === m) continue
    if (samePoint(a, p, us, vs) || samePoint(b, p, us, vs) || samePoint(a, m, us, vs) || samePoint(b, m, us, vs)) continue
    if (segmentsTouch(p, m, a, b, us, vs)) return false
  }
  return true
}

/** @param {number} a @param {number} b @param {number[]} us @param {number[]} vs */
function samePoint(a, b, us, vs) {
  return us[a] === us[b] && vs[a] === vs[b]
}

/**
 * Ear clipping over a counter-clockwise ring (bridges allowed: a point may appear twice),
 * always cutting the ear whose narrowest height is greatest.
 *
 * @param {number[]} ring Point indices.
 * @param {number[]} us @param {number[]} vs
 * @param {(a: number, b: number) => boolean} forbidden A closing side the ear must not have.
 * @returns {number[][] | null} Triangles as point indices.
 */
function clipEars(ring, us, vs, forbidden) {
  const size = ring.length
  const point = Int32Array.from(ring)
  const prev = new Int32Array(size)
  const next = new Int32Array(size)
  for (let node = 0; node < size; node += 1) {
    prev[node] = (node - 1 + size) % size
    next[node] = (node + 1) % size
  }
  const removed = new Uint8Array(size)
  const version = new Int32Array(size)
  let remaining = size
  /** @type {number[][]} */
  const triangles = []
  const heap = new EarHeap()

  /** @param {number} node @returns {number} The ear's narrowest height, or -1 if it is no ear. */
  const earQuality = (node) => {
    const a = point[prev[node]]
    const b = point[node]
    const c = point[next[node]]
    const doubled = orient(a, b, c, us, vs)
    if (!(doubled > 0)) return -1
    // The last triangle closes nothing new; any other ear adds the side a–c.
    if (remaining > 3 && forbidden(a, c)) return -1
    for (let other = next[next[node]]; other !== prev[node]; other = next[other]) {
      const p = point[other]
      if (p === a || p === b || p === c || samePoint(p, a, us, vs) || samePoint(p, b, us, vs) || samePoint(p, c, us, vs)) continue
      if (orient(point[prev[other]], p, point[next[other]], us, vs) > 0) continue
      if (orient(a, b, p, us, vs) >= 0 && orient(b, c, p, us, vs) >= 0 && orient(c, a, p, us, vs) >= 0) return -1
    }
    const longest = Math.max(Math.hypot(us[b] - us[a], vs[b] - vs[a]), Math.hypot(us[c] - us[b], vs[c] - vs[b]), Math.hypot(us[a] - us[c], vs[a] - vs[c]))
    return doubled / longest
  }
  const consider = (/** @type {number} */ node) => {
    version[node] += 1
    const quality = earQuality(node)
    if (quality >= 0) heap.push(quality, node, version[node])
  }
  for (let node = 0; node < size; node += 1) consider(node)

  while (remaining > 3) {
    const entry = heap.pop()
    if (entry === undefined) {
      // Clipping can turn a non-ear into an ear without touching it; look again once.
      let found = false
      for (let node = 0; node < size; node += 1) {
        if (removed[node]) continue
        consider(node)
        found = true
      }
      if (!found || heap.size === 0) return null
      continue
    }
    const [, node, stamp] = entry
    if (removed[node] || stamp !== version[node]) continue
    triangles.push([point[prev[node]], point[node], point[next[node]]])
    removed[node] = 1
    next[prev[node]] = next[node]
    prev[next[node]] = prev[node]
    remaining -= 1
    consider(prev[node])
    consider(next[node])
  }
  let last = 0
  while (removed[last]) last += 1
  triangles.push([point[prev[last]], point[last], point[next[last]]])
  return triangles
}

/**
 * Lawson flips: while two triangles that share a side have the far corner of one inside the
 * other's circumcircle, swap that side for the other diagonal. The outline's sides are walked by
 * one triangle only and never move. What comes out is the constrained Delaunay triangulation of
 * the face's corners, the one with the largest smallest angle — ear clipping alone still cuts a
 * slim ear where three outline corners are nearly in line (0.56 micrometres high, measured on
 * the 32,320-triangle cut). Mutates `triangles` (point indices, counter-clockwise).
 *
 * @param {number[][]} triangles @param {number[]} us @param {number[]} vs
 * @param {(a: number, b: number) => boolean} forbidden A side a flip must not create.
 */
function flipToDelaunay(triangles, us, vs, forbidden) {
  /** @type {Map<string, number>} directed side `a,b` → the triangle walking it */
  const owner = new Map()
  const key = (/** @type {number} */ a, /** @type {number} */ b) => `${a},${b}`
  const own = (/** @type {number} */ index) => {
    const [a, b, c] = triangles[index]
    owner.set(key(a, b), index)
    owner.set(key(b, c), index)
    owner.set(key(c, a), index)
  }
  for (let index = 0; index < triangles.length; index += 1) own(index)
  /** @type {[number, number][]} */
  const queue = []
  for (const triangle of triangles) for (let at = 0; at < 3; at += 1) queue.push([triangle[at], triangle[(at + 1) % 3]])
  let budget = 20 * triangles.length + 100
  while (queue.length > 0 && budget > 0) {
    const [a, b] = /** @type {[number, number]} */ (queue.pop())
    const first = owner.get(key(a, b))
    const second = owner.get(key(b, a))
    if (first === undefined || second === undefined) continue
    const c = /** @type {number} */ (triangles[first].find((point) => point !== a && point !== b))
    const d = /** @type {number} */ (triangles[second].find((point) => point !== a && point !== b))
    if (c === d) continue
    // Only a convex quad can flip, and only when it is clearly better: d inside the circle.
    if (!(orient(c, a, d, us, vs) > 0 && orient(d, b, c, us, vs) > 0)) continue
    if (forbidden(c, d) || !inCircle(a, b, c, d, us, vs)) continue
    budget -= 1
    for (const side of [key(a, b), key(b, a), key(b, c), key(c, a), key(a, d), key(d, b)]) owner.delete(side)
    triangles[first] = [c, a, d]
    triangles[second] = [d, b, c]
    own(first)
    own(second)
    queue.push([c, a], [a, d], [d, b], [b, c])
  }
}

/**
 * Whether `d` lies clearly inside the circle through the counter-clockwise triangle `a, b, c`,
 * with a relative margin so that four corners on one circle never flip back and forth.
 *
 * @param {number} a @param {number} b @param {number} c @param {number} d
 * @param {number[]} us @param {number[]} vs
 */
function inCircle(a, b, c, d, us, vs) {
  const ax = us[a] - us[d]
  const ay = vs[a] - vs[d]
  const bx = us[b] - us[d]
  const by = vs[b] - vs[d]
  const cx = us[c] - us[d]
  const cy = vs[c] - vs[d]
  const a2 = ax * ax + ay * ay
  const b2 = bx * bx + by * by
  const c2 = cx * cx + cy * cy
  const determinant = ax * (by * c2 - b2 * cy) - ay * (bx * c2 - b2 * cx) + a2 * (bx * cy - by * cx)
  const scale = Math.max(a2, b2, c2)
  return determinant > 1e-12 * scale * scale
}

/** A max-heap of `[quality, node, version]` for {@link clipEars}. */
class EarHeap {
  constructor() {
    /** @type {[number, number, number][]} */
    this.items = []
  }

  get size() {
    return this.items.length
  }

  /** @param {number} quality @param {number} node @param {number} stamp */
  push(quality, node, stamp) {
    const { items } = this
    items.push([quality, node, stamp])
    let at = items.length - 1
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (items[parent][0] > items[at][0] || (items[parent][0] === items[at][0] && items[parent][1] <= items[at][1])) break
      ;[items[parent], items[at]] = [items[at], items[parent]]
      at = parent
    }
  }

  /** @returns {[number, number, number] | undefined} */
  pop() {
    const { items } = this
    if (items.length === 0) return undefined
    const top = items[0]
    const last = /** @type {[number, number, number]} */ (items.pop())
    if (items.length > 0) {
      items[0] = last
      let at = 0
      for (;;) {
        const left = 2 * at + 1
        const right = left + 1
        let best = at
        if (left < items.length && better(items[left], items[best])) best = left
        if (right < items.length && better(items[right], items[best])) best = right
        if (best === at) break
        ;[items[best], items[at]] = [items[at], items[best]]
        at = best
      }
    }
    return top
  }
}

/** @param {[number, number, number]} a @param {[number, number, number]} b */
function better(a, b) {
  return a[0] > b[0] || (a[0] === b[0] && a[1] < b[1])
}

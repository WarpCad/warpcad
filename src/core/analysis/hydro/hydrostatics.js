// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a hull floats (`TODO/done/core-147`): for a hull body, a list of masses and a water
 * density, the waterline at rest (draught, heel, trim), the displaced volume, the centre of
 * buoyancy and the metacentric heights GM = KB + BM − KG with BM = I_waterplane / ∇
 * (`docs/decisions/3d-print-analysis.md`, Physics and Worked examples, 3).
 *
 * ## The body and its frame
 *
 * The hull is the closed shells the export writes (`closedShellsOf`, `core-135`), so an open
 * or non-manifold body is refused with that module's sentence, and an inside-out or empty one
 * with `massPropertiesOf`'s. Document millimetres, Z up: the hull is modelled upright with its
 * keel down. Its **length axis** is the longer of x and y (or the one asked for); the other is
 * its **transverse axis**. Heel is the tilt about the length axis, positive when the +transverse
 * side goes down; trim is the tilt about the transverse axis, positive when the +length end goes
 * down. Both are read from the water's normal in the body frame.
 *
 * ## How the immersed part is measured
 *
 * The waterplane is `n · p = offset`, n the water's upward normal in the body frame. Each
 * triangle of the welded shells is clipped to the side below it, and the divergence theorem
 * sums the clipped triangles with the origin **on the plane**: the cap that would close the
 * immersed part lies in the plane, so it adds nothing to the volume or the first moments, and
 * the waterplane's area and second moments come from the same triangles projected (∮ g·n_z dA
 * = 0 for any g(x, y)). Clipping is exact for planar faces; a crossing point is keyed by the
 * welded edge it lies on, so neighbouring triangles share it bit for bit.
 *
 * **The outer shell floats.** The clipped triangles are grouped into connected pieces, and
 * only pieces enclosing a positive volume with the plane are kept. The inside surface of a
 * hull open at the deck, once the deck edge is above water, is a piece of its own whose volume
 * reads negative (it bounds air), and so is a sealed cavity: both are dropped, so the air they
 * hold counts as displacement, the waterplane has no hole, and the wetted area is the outside.
 * When the deck edge goes under, inside and outside join through it and the hull counts only
 * its material: it fills, and that is what a hull open at the deck does. A centreboard trunk
 * or other opening below the waterline joins the outside the same way and is counted as
 * flooded. Two separate hulls (a catamaran) are two positive pieces.
 *
 * ## Finding the rest position
 *
 * For a given normal the offset is solved so the immersed volume is m / ρ (Newton with the
 * waterplane area as the derivative, inside a bisection bracket). The normal is then turned by
 * Newton on the lever, the centre of buoyancy's offset from the centre of gravity across the
 * water normal: for a small tilt (α, β) toward the waterplane axes (u, v), that lever changes
 * by −J·(α, β) with J = I_waterplane / ∇ − BG·𝟙, the metacentric-height tensor. When J is not
 * positive definite the position is unstable: the search stops there and reports it capsizes,
 * rather than chasing a capsized position. An iteration limit stops it otherwise.
 *
 * ## Freeboard
 *
 * The deck edge is read as the highest corners (body z) in each of 32 stations along the
 * length, on each side of the centreline; freeboard is the lowest of their heights above the
 * water. A cabin or mast modelled as part of the hull is read as deck edge there.
 *
 * Units: millimetres, mm², mm³, mm⁴ for geometry; kilograms; water density in kg/m³ with the
 * conversion to kg/mm³ named. Framework-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/hydro/hydrostatics
 */

import modeling from "@jscad/modeling";

import { CornerIdentity } from "../../kernel/watertight.js";
import { closedShellsOf, massPropertiesOf } from "../massProperties.js";

const { geometries, measurements } = modeling;

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../../kernel/group.js').Group} Group */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {import('../massProperties.js').Refusal} Refusal */

/** Fresh water, kg/m³. */
export const FRESH_WATER_DENSITY_KG_M3 = 1000;
/** Sea water, kg/m³. */
export const SEA_WATER_DENSITY_KG_M3 = 1025;
/** kg/m³ to kg/mm³. */
const KG_PER_M3_TO_KG_PER_MM3 = 1e-9;
/** Stations along the length for the deck edge, per side. */
const FREEBOARD_STATIONS = 32;
const DEFAULT_MAX_ITERATIONS = 50;
/** The largest turn of the water normal in one Newton step, radians. */
const MAX_STEP_RAD = 0.25;

/**
 * Past this trim a hull is standing on end, which keel-down hydrostatics does not describe: the
 * water's frame is built along the hull's length and is lost when the two line up (`TODO/ai-087`).
 */
const MAX_TRIM_SINE = Math.sin((80 * Math.PI) / 180);
/** Samples of the immersed volume when looking for the most a hull can displace. */
const VOLUME_SCAN_SAMPLES = 64;

/**
 * @typedef {object} PointMass
 * @property {number} massKg kg, zero or more.
 * @property {Readonly<Vec3Mm>} positionMm Body frame, mm.
 */

/**
 * @typedef {object} CentreOfMass
 * @property {true} ok
 * @property {number} massKg
 * @property {Vec3Mm} centreMm
 */

/**
 * The total mass and its centre.
 *
 * @param {readonly PointMass[]} masses
 * @returns {CentreOfMass | Refusal}
 */
export function centreOfMassOf(masses) {
  if (!Array.isArray(masses) || masses.length === 0) {
    return {
      ok: false,
      reason:
        "Give the boat a mass: with nothing aboard there is no weight to float.",
    };
  }
  let total = 0;
  const moment = [0, 0, 0];
  for (const entry of masses) {
    const position = entry?.positionMm;
    if (
      !(Number.isFinite(entry?.massKg) && entry.massKg >= 0) ||
      !Array.isArray(position) ||
      position.length !== 3 ||
      !position.every(Number.isFinite)
    ) {
      return {
        ok: false,
        reason:
          "Each mass needs a weight of zero or more kilograms and a finite position in millimetres.",
      };
    }
    total += entry.massKg;
    for (let axis = 0; axis < 3; axis += 1)
      moment[axis] += entry.massKg * position[axis];
  }
  if (!(total > 0)) {
    return {
      ok: false,
      reason:
        "The masses add up to zero: give the boat a mass, in kilograms, to float.",
    };
  }
  return {
    ok: true,
    massKg: total,
    centreMm: [moment[0] / total, moment[1] / total, moment[2] / total],
  };
}

/**
 * A hull welded for clipping. Plain typed arrays: never made reactive.
 *
 * @typedef {object} Hull
 * @property {Float64Array} corners `3 × cornerCount`, mm, body frame.
 * @property {number} cornerCount
 * @property {Int32Array} triangles `3 × triangleCount` corner ids, wound outward.
 * @property {number} triangleCount
 * @property {Vec3Mm} boxMinMm
 * @property {Vec3Mm} boxMaxMm
 * @property {Vec3Mm} centreMm The box centre.
 * @property {number} scaleMm The box diagonal.
 * @property {0 | 1} lengthAxis Body axis index the length runs along.
 * @property {0 | 1} transverseAxis
 * @property {Int32Array} deckEdge Corner ids read as the deck edge (see the module comment).
 */

/** @type {WeakMap<object, Map<string, { ok: true, hull: Hull } | Refusal>>} */
const hullCache = new WeakMap();

/**
 * Weld a body's closed shells for {@link immersionAt}. Memoised by geometry object and axis.
 *
 * @param {Geom3 | Group} geometry Document millimetres, Z up, keel down.
 * @param {{ lengthAxis?: 'x' | 'y' }} [options] Default: the longer of x and y.
 * @returns {{ ok: true, hull: Hull } | Refusal}
 */
export function hullOf(geometry, options = {}) {
  const key = options.lengthAxis ?? "auto";
  let byAxis = hullCache.get(geometry);
  if (byAxis === undefined) {
    byAxis = new Map();
    hullCache.set(geometry, byAxis);
  }
  const known = byAxis.get(key);
  if (known !== undefined) return known;
  const result = weldHull(geometry, options.lengthAxis);
  byAxis.set(key, result);
  return result;
}

/**
 * @param {Geom3 | Group} geometry
 * @param {'x' | 'y' | undefined} lengthAxisName
 * @returns {{ ok: true, hull: Hull } | Refusal}
 */
function weldHull(geometry, lengthAxisName) {
  const mass = massPropertiesOf(geometry);
  if (!mass.ok) return mass;
  const closed = closedShellsOf(geometry);
  if (!closed.ok) return closed;

  let tolerance = 1e-9;
  for (const shell of closed.shells)
    tolerance = Math.max(tolerance, measurements.measureEpsilon(shell));
  const identity = new CornerIdentity(tolerance);
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const triangles = [];
  for (const shell of closed.shells) {
    for (const polygon of geometries.geom3.toPolygons(shell)) {
      const ids = polygon.vertices.map((vertex) => {
        const id = identity.idOf(vertex);
        if (id * 3 === positions.length)
          positions.push(vertex[0], vertex[1], vertex[2]);
        return id;
      });
      for (let corner = 1; corner + 1 < ids.length; corner += 1) {
        const a = ids[0];
        const b = ids[corner];
        const c = ids[corner + 1];
        if (a !== b && b !== c && c !== a) triangles.push(a, b, c);
      }
    }
  }
  const corners = Float64Array.from(positions);
  const cornerCount = identity.size;
  /** @type {Vec3Mm} */
  const boxMinMm = [Infinity, Infinity, Infinity];
  /** @type {Vec3Mm} */
  const boxMaxMm = [-Infinity, -Infinity, -Infinity];
  for (let id = 0; id < cornerCount; id += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = corners[id * 3 + axis];
      if (value < boxMinMm[axis]) boxMinMm[axis] = value;
      if (value > boxMaxMm[axis]) boxMaxMm[axis] = value;
    }
  }
  /** @type {Vec3Mm} */
  const centreMm = [
    (boxMinMm[0] + boxMaxMm[0]) / 2,
    (boxMinMm[1] + boxMaxMm[1]) / 2,
    (boxMinMm[2] + boxMaxMm[2]) / 2,
  ];
  const scaleMm = Math.hypot(
    boxMaxMm[0] - boxMinMm[0],
    boxMaxMm[1] - boxMinMm[1],
    boxMaxMm[2] - boxMinMm[2],
  );
  /** @type {0 | 1} */
  const lengthAxis =
    lengthAxisName === "x"
      ? 0
      : lengthAxisName === "y"
        ? 1
        : boxMaxMm[0] - boxMinMm[0] >= boxMaxMm[1] - boxMinMm[1]
          ? 0
          : 1;
  /** @type {0 | 1} */
  const transverseAxis = lengthAxis === 0 ? 1 : 0;

  // The deck edge: per station and side, the corners within a hair of that bin's highest z.
  const span = boxMaxMm[lengthAxis] - boxMinMm[lengthAxis];
  const bins = FREEBOARD_STATIONS * 2;
  const binOf = new Int32Array(cornerCount);
  const top = new Float64Array(bins).fill(-Infinity);
  for (let id = 0; id < cornerCount; id += 1) {
    const along =
      span > 0
        ? (corners[id * 3 + lengthAxis] - boxMinMm[lengthAxis]) / span
        : 0;
    const station = Math.min(
      FREEBOARD_STATIONS - 1,
      Math.max(0, Math.floor(along * FREEBOARD_STATIONS)),
    );
    const side =
      corners[id * 3 + transverseAxis] >= centreMm[transverseAxis] ? 1 : 0;
    const bin = station * 2 + side;
    binOf[id] = bin;
    if (corners[id * 3 + 2] > top[bin]) top[bin] = corners[id * 3 + 2];
  }
  /** @type {number[]} */
  const deckEdge = [];
  const hair = 1e-6 * scaleMm;
  for (let id = 0; id < cornerCount; id += 1) {
    if (corners[id * 3 + 2] >= top[binOf[id]] - hair) deckEdge.push(id);
  }

  return {
    ok: true,
    hull: {
      corners,
      cornerCount,
      triangles: Int32Array.from(triangles),
      triangleCount: triangles.length / 3,
      boxMinMm,
      boxMaxMm,
      centreMm,
      scaleMm,
      lengthAxis,
      transverseAxis,
      deckEdge: Int32Array.from(deckEdge),
    },
  };
}

/**
 * The waterplane's frame: origin on the plane, u along the length axis's projection, v = n × u.
 *
 * @typedef {object} WaterFrame
 * @property {Vec3Mm} originMm Body frame.
 * @property {Vec3Mm} uAxis Unit, along the length.
 * @property {Vec3Mm} vAxis Unit, across.
 * @property {Vec3Mm} normal Unit, up out of the water.
 */

/**
 * @typedef {object} Waterplane
 * @property {Vec3Mm} normal Unit, body frame, up out of the water.
 * @property {Vec3Mm} pointMm The waterplane's centroid (centre of flotation), body frame; on the plane.
 * @property {number} areaMm2
 * @property {number} lengthMm Waterline length along u.
 * @property {number} beamMm Waterline beam along v.
 * @property {number} inertiaTransverseMm4 ∫(v − v̄)² dA: about the fore-and-aft axis, for roll.
 * @property {number} inertiaLongitudinalMm4 ∫(u − ū)² dA: about the athwartships axis, for pitch.
 * @property {number} inertiaProductMm4 ∫(u − ū)(v − v̄) dA.
 */

/**
 * @typedef {object} Immersion
 * @property {number} offsetMm The plane's offset, n · p.
 * @property {WaterFrame} frame
 * @property {number} volumeMm3 Displaced by the outer shell.
 * @property {Vec3Mm} centreOfBuoyancyMm Body frame (the plane's origin when nothing is immersed).
 * @property {Vec3Mm} centreOfBuoyancyFrameMm In the water frame (u, v, height above the water).
 * @property {Waterplane} waterplane
 * @property {Vec3Mm} waterplaneCentroidFrameMm
 * @property {number} wettedAreaMm2
 * @property {number} draughtMm Depth of the hull's lowest point below the water (0 when clear).
 * @property {number} keelHeightMm The lowest point's height in the water frame (−draught).
 * @property {number} freeboardMm Lowest height of the deck edge above the water; negative when under.
 */

/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 * @returns {number}
 */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * @param {readonly number[]} a
 * @returns {Vec3Mm}
 */
function unit(a) {
  const size = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / size, a[1] / size, a[2] / size];
}

/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 * @returns {Vec3Mm}
 */
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The water frame for a normal: u is the length axis with its normal part removed.
 *
 * @param {Hull} hull
 * @param {Readonly<Vec3Mm>} normal Any length.
 * @param {number} offsetMm
 * @returns {WaterFrame}
 * @throws {RangeError} For a zero or non-finite normal, or one along the length axis.
 */
export function waterFrameOf(hull, normal, offsetMm) {
  if (!(
    normal.every(Number.isFinite) &&
    Math.hypot(...normal) > 0 &&
    Number.isFinite(offsetMm)
  )) {
    throw new RangeError(
      "A waterplane needs a finite, non-zero normal and a finite offset.",
    );
  }
  const n = unit(normal);
  /** @type {Vec3Mm} */
  const along = [0, 0, 0];
  along[hull.lengthAxis] = 1;
  const k = dot(along, n);
  const u = [along[0] - k * n[0], along[1] - k * n[1], along[2] - k * n[2]];
  if (!(Math.hypot(u[0], u[1], u[2]) > 1e-9))
    throw new RangeError("The water normal must not run along the hull.");
  const uAxis = unit(u);
  const vAxis = cross(n, uAxis);
  const c = hull.centreMm;
  const shift = offsetMm - dot(n, c);
  return {
    originMm: [c[0] + shift * n[0], c[1] + shift * n[1], c[2] + shift * n[2]],
    uAxis,
    vAxis,
    normal: n,
  };
}

/**
 * @param {Int32Array} parent
 * @param {number} node
 * @returns {number}
 */
function find(parent, node) {
  let root = node;
  while (parent[root] !== root) root = parent[root];
  while (parent[node] !== root) {
    const next = parent[node];
    parent[node] = root;
    node = next;
  }
  return root;
}

// Per-piece running sums, in this order.
const SUM_VOLUME6 = 0;
const SUM_MOMENT_X = 1;
const SUM_MOMENT_Y = 2;
const SUM_MOMENT_Z = 3;
const SUM_WETTED2 = 4;
const SUM_AREA2 = 5;
const SUM_AX = 6;
const SUM_AY = 7;
const SUM_AXX = 8;
const SUM_AYY = 9;
const SUM_AXY = 10;
const SUM_FIELDS = 11;

/**
 * The outer shell's immersed part below the plane `normal · p = offsetMm` (see the module comment).
 *
 * @param {Hull} hull From {@link hullOf}.
 * @param {Readonly<Vec3Mm>} normal Water's upward normal, body frame; normalised here.
 * @param {number} offsetMm
 * @returns {Immersion}
 */
export function immersionAt(hull, normal, offsetMm) {
  const frame = waterFrameOf(hull, normal, offsetMm);
  const { originMm: o, uAxis: u, vAxis: v, normal: n } = frame;
  const { corners, cornerCount, triangles, triangleCount } = hull;

  const x = new Float64Array(cornerCount);
  const y = new Float64Array(cornerCount);
  const z = new Float64Array(cornerCount);
  let lowest = Infinity;
  for (let id = 0; id < cornerCount; id += 1) {
    const px = corners[id * 3] - o[0];
    const py = corners[id * 3 + 1] - o[1];
    const pz = corners[id * 3 + 2] - o[2];
    x[id] = px * u[0] + py * u[1] + pz * u[2];
    y[id] = px * v[0] + py * v[1] + pz * v[2];
    z[id] = px * n[0] + py * n[1] + pz * n[2];
    if (z[id] < lowest) lowest = z[id];
  }

  // Nodes: corners, then crossing points keyed by welded edge.
  const capacity = cornerCount + triangleCount * 3;
  const parent = new Int32Array(capacity);
  for (let node = 0; node < capacity; node += 1) parent[node] = node;
  const nodeX = new Float64Array(capacity);
  const nodeY = new Float64Array(capacity);
  const nodeZ = new Float64Array(capacity);
  nodeX.set(x);
  nodeY.set(y);
  nodeZ.set(z);
  /** @type {Map<number, number>} */
  const crossingOf = new Map();
  let nodeCount = cornerCount;

  /**
   * @param {number} p
   * @param {number} q
   * @returns {number}
   */
  const crossing = (p, q) => {
    const lo = p < q ? p : q;
    const hi = p < q ? q : p;
    const key = lo * cornerCount + hi;
    const known = crossingOf.get(key);
    if (known !== undefined) return known;
    const t = z[lo] / (z[lo] - z[hi]);
    const node = nodeCount;
    nodeCount += 1;
    nodeX[node] = x[lo] + t * (x[hi] - x[lo]);
    nodeY[node] = y[lo] + t * (y[hi] - y[lo]);
    nodeZ[node] = 0;
    crossingOf.set(key, node);
    return node;
  };

  // Pass 1: clip each triangle to the side below (a corner on the plane counts as above) and
  // join the nodes each clipped polygon touches.
  const clipped = new Int32Array(triangleCount * 4);
  const clippedSize = new Uint8Array(triangleCount);
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const a = triangles[triangle * 3];
    const b = triangles[triangle * 3 + 1];
    const c = triangles[triangle * 3 + 2];
    const belowA = z[a] < 0;
    const belowB = z[b] < 0;
    const belowC = z[c] < 0;
    if (!belowA && !belowB && !belowC) continue;
    let size = 0;
    const base = triangle * 4;
    for (const [
      p,
      q,
      belowP,
      belowQ,
    ] of /** @type {[number, number, boolean, boolean][]} */ ([
      [a, b, belowA, belowB],
      [b, c, belowB, belowC],
      [c, a, belowC, belowA],
    ])) {
      if (belowP) clipped[base + size++] = p;
      if (belowP !== belowQ) clipped[base + size++] = crossing(p, q);
    }
    clippedSize[triangle] = size;
    const first = find(parent, clipped[base]);
    for (let index = 1; index < size; index += 1) {
      const other = find(parent, clipped[base + index]);
      if (other !== first) parent[other] = first;
    }
  }

  // Pass 2: the divergence-theorem sums per connected piece, origin on the plane.
  /** @type {Map<number, number>} */
  const pieceOf = new Map();
  /** @type {number[]} */
  const sums = [];
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const size = clippedSize[triangle];
    if (size < 3) continue;
    const base = triangle * 4;
    const root = find(parent, clipped[base]);
    let piece = pieceOf.get(root);
    if (piece === undefined) {
      piece = sums.length / SUM_FIELDS;
      pieceOf.set(root, piece);
      for (let field = 0; field < SUM_FIELDS; field += 1) sums.push(0);
    }
    const s = piece * SUM_FIELDS;
    const n0 = clipped[base];
    const ax = nodeX[n0];
    const ay = nodeY[n0];
    const az = nodeZ[n0];
    for (let corner = 1; corner + 1 < size; corner += 1) {
      const n1 = clipped[base + corner];
      const n2 = clipped[base + corner + 1];
      const bx = nodeX[n1];
      const by = nodeY[n1];
      const bz = nodeZ[n1];
      const cx = nodeX[n2];
      const cy = nodeY[n2];
      const cz = nodeZ[n2];
      const det =
        ax * (by * cz - bz * cy) -
        ay * (bx * cz - bz * cx) +
        az * (bx * cy - by * cx);
      sums[s + SUM_VOLUME6] += det;
      sums[s + SUM_MOMENT_X] += det * (ax + bx + cx);
      sums[s + SUM_MOMENT_Y] += det * (ay + by + cy);
      sums[s + SUM_MOMENT_Z] += det * (az + bz + cz);
      const e1x = bx - ax;
      const e1y = by - ay;
      const e1z = bz - az;
      const e2x = cx - ax;
      const e2y = cy - ay;
      const e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      sums[s + SUM_WETTED2] += Math.sqrt(nx * nx + ny * ny + nz * nz);
      // Projected onto the waterplane, signed by the outward normal's up component.
      const sx = ax + bx + cx;
      const sy = ay + by + cy;
      sums[s + SUM_AREA2] += nz;
      sums[s + SUM_AX] += nz * sx;
      sums[s + SUM_AY] += nz * sy;
      sums[s + SUM_AXX] +=
        nz * (ax * ax + bx * bx + cx * cx + ax * bx + ax * cx + bx * cx);
      sums[s + SUM_AYY] +=
        nz * (ay * ay + by * by + cy * cy + ay * by + ay * cy + by * cy);
      sums[s + SUM_AXY] += nz * (sx * sy + ax * ay + bx * by + cx * cy);
    }
  }

  // Keep the pieces that enclose water-displacing volume with the plane.
  const keepBelow = 1e-9 * hull.scaleMm ** 3 * 6;
  const pieces = sums.length / SUM_FIELDS;
  const total = new Float64Array(SUM_FIELDS);
  const kept = new Uint8Array(pieces);
  for (let piece = 0; piece < pieces; piece += 1) {
    if (!(sums[piece * SUM_FIELDS + SUM_VOLUME6] > keepBelow)) continue;
    kept[piece] = 1;
    for (let field = 0; field < SUM_FIELDS; field += 1)
      total[field] += sums[piece * SUM_FIELDS + field];
  }
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (let node = cornerCount; node < nodeCount; node += 1) {
    const piece = pieceOf.get(find(parent, node));
    if (piece === undefined || !kept[piece]) continue;
    if (nodeX[node] < uMin) uMin = nodeX[node];
    if (nodeX[node] > uMax) uMax = nodeX[node];
    if (nodeY[node] < vMin) vMin = nodeY[node];
    if (nodeY[node] > vMax) vMax = nodeY[node];
  }

  const volumeMm3 = total[SUM_VOLUME6] / 6;
  /** @type {Vec3Mm} */
  const buoyancy =
    volumeMm3 > 0
      ? [
          total[SUM_MOMENT_X] / (24 * volumeMm3),
          total[SUM_MOMENT_Y] / (24 * volumeMm3),
          total[SUM_MOMENT_Z] / (24 * volumeMm3),
        ]
      : [0, 0, 0];
  // The cap's integrals are minus the clipped surface's (its outward normal is +n).
  const areaMm2 = -total[SUM_AREA2] / 2;
  const firstU = -total[SUM_AX] / 6;
  const firstV = -total[SUM_AY] / 6;
  const secondUU = -total[SUM_AXX] / 12;
  const secondVV = -total[SUM_AYY] / 12;
  const secondUV = -total[SUM_AXY] / 24;
  const uBar = areaMm2 > 0 ? firstU / areaMm2 : 0;
  const vBar = areaMm2 > 0 ? firstV / areaMm2 : 0;

  /**
   * @param {Readonly<Vec3Mm>} frameMm
   * @returns {Vec3Mm}
   */
  const toBody = (frameMm) => {
    const [a, b, c] = frameMm;
    return [
      o[0] + a * u[0] + b * v[0] + c * n[0],
      o[1] + a * u[1] + b * v[1] + c * n[1],
      o[2] + a * u[2] + b * v[2] + c * n[2],
    ];
  };

  let freeboardMm = Infinity;
  for (const id of hull.deckEdge) if (z[id] < freeboardMm) freeboardMm = z[id];

  return {
    offsetMm,
    frame,
    volumeMm3,
    centreOfBuoyancyMm: toBody(buoyancy),
    centreOfBuoyancyFrameMm: buoyancy,
    waterplane: {
      normal: n,
      pointMm: toBody([uBar, vBar, 0]),
      areaMm2,
      lengthMm: uMax > uMin ? uMax - uMin : 0,
      beamMm: vMax > vMin ? vMax - vMin : 0,
      inertiaTransverseMm4: secondVV - areaMm2 * vBar * vBar,
      inertiaLongitudinalMm4: secondUU - areaMm2 * uBar * uBar,
      inertiaProductMm4: secondUV - areaMm2 * uBar * vBar,
    },
    waterplaneCentroidFrameMm: [uBar, vBar, 0],
    wettedAreaMm2: total[SUM_WETTED2] / 2,
    draughtMm: lowest < 0 ? -lowest : 0,
    keelHeightMm: lowest,
    freeboardMm,
  };
}

/** @typedef {Refusal & { sinks: true, maxDisplacementKg: number }} SinksRefusal */

/**
 * @typedef {object} Sinks
 * @property {false} ok
 * @property {true} sinks
 * @property {string} reason
 * @property {number} maxVolumeMm3 The most the hull displaces at this attitude before it fills.
 */

/**
 * The plane offset at which the immersed volume is `volumeMm3`, for a given normal: Newton on
 * the waterplane area inside a bisection bracket. When even the whole hull cannot displace it,
 * the volume is sampled for its largest value (a hull open at the deck fills once its edge is
 * under, so that need not be at the top) and the result says it sinks.
 *
 * @param {Hull} hull
 * @param {Readonly<Vec3Mm>} normal
 * @param {number} volumeMm3 Above zero.
 * @param {number} [guessMm] A starting offset, e.g. the last one.
 * @returns {{ ok: true, offsetMm: number, immersion: Immersion } | Sinks}
 */
export function offsetForVolume(hull, normal, volumeMm3, guessMm) {
  const n = unit(normal);
  let low = Infinity;
  let high = -Infinity;
  for (let id = 0; id < hull.cornerCount; id += 1) {
    const h =
      hull.corners[id * 3] * n[0] +
      hull.corners[id * 3 + 1] * n[1] +
      hull.corners[id * 3 + 2] * n[2];
    if (h < low) low = h;
    if (h > high) high = h;
  }
  let top = immersionAt(hull, n, high);
  if (top.volumeMm3 < volumeMm3) {
    let best = top;
    for (let sample = 1; sample < VOLUME_SCAN_SAMPLES; sample += 1) {
      const at = immersionAt(
        hull,
        n,
        low + ((high - low) * sample) / VOLUME_SCAN_SAMPLES,
      );
      if (at.volumeMm3 > best.volumeMm3) best = at;
    }
    if (best.volumeMm3 < volumeMm3) {
      return {
        ok: false,
        sinks: true,
        reason: "It sinks.",
        maxVolumeMm3: best.volumeMm3,
      };
    }
    top = best;
    high = best.offsetMm;
  }

  const closeEnough = 1e-12 * volumeMm3;
  const narrowEnough = 1e-12 * hull.scaleMm;
  let lo = low;
  let hi = high;
  let h =
    guessMm !== undefined && guessMm > lo && guessMm < hi
      ? guessMm
      : (lo + hi) / 2;
  let at = immersionAt(hull, n, h);
  for (let step = 0; step < 200; step += 1) {
    const error = at.volumeMm3 - volumeMm3;
    if (Math.abs(error) <= closeEnough) break;
    if (error < 0) lo = h;
    else hi = h;
    if (hi - lo <= narrowEnough) break;
    const area = at.waterplane.areaMm2;
    const newton = area > 0 ? h - error / area : Number.NaN;
    h = newton > lo && newton < hi ? newton : (lo + hi) / 2;
    at = immersionAt(hull, n, h);
  }
  return { ok: true, offsetMm: h, immersion: at };
}

/**
 * @typedef {object} FloatingPosition
 * @property {true} ok
 * @property {boolean} settled The lever reached zero within the iteration limit.
 * @property {number} iterations Newton steps on the normal.
 * @property {number} displacementKg
 * @property {number} displacedVolumeMm3
 * @property {number} waterDensityKgM3
 * @property {Vec3Mm} centreOfGravityMm Body frame.
 * @property {Vec3Mm} centreOfBuoyancyMm Body frame.
 * @property {Waterplane} waterplane
 * @property {'x' | 'y'} lengthAxis
 * @property {number} heelDeg About the length axis; positive when the +transverse side is down.
 * @property {number} trimDeg About the transverse axis; positive when the +length end is down.
 * @property {number} draughtMm Depth of the lowest point (sinkage).
 * @property {number} freeboardMm Lowest deck-edge height above the water; negative when under.
 * @property {number} wettedAreaMm2
 * @property {number} kbMm Centre of buoyancy above the lowest point, along the water normal.
 * @property {number} kgMm Centre of gravity above the lowest point, along the water normal.
 * @property {number} bmTransverseMm I_T / ∇.
 * @property {number} bmLongitudinalMm I_L / ∇.
 * @property {number} gmTransverseMm KB + BM_T − KG.
 * @property {number} gmLongitudinalMm KB + BM_L − KG.
 * @property {boolean} stable Both metacentric heights positive (the GM tensor positive definite).
 * @property {'stable' | 'capsizes'} verdict
 * @property {string[]} warnings Sentences.
 */

/**
 * @typedef {object} FloatingOptions
 * @property {number} [waterDensityKgM3] Default {@link FRESH_WATER_DENSITY_KG_M3}.
 * @property {'x' | 'y'} [lengthAxis] Default: the longer of x and y.
 * @property {number} [maxIterations] Newton steps on the normal; default 50.
 */

/**
 * The rest position of a hull carrying `masses` (see the module comment). The masses are all
 * the weight there is: include the hull's own.
 *
 * @param {Geom3 | Group} geometry Document millimetres, Z up, keel down.
 * @param {readonly PointMass[]} masses Body frame.
 * @param {FloatingOptions} [options]
 * @returns {FloatingPosition | Refusal | SinksRefusal}
 */
export function floatingPosition(geometry, masses, options = {}) {
  const density = options.waterDensityKgM3 ?? FRESH_WATER_DENSITY_KG_M3;
  if (!(Number.isFinite(density) && density > 0)) {
    return {
      ok: false,
      reason:
        "The water density must be above zero, in kg/m³ (1000 fresh, 1025 sea).",
    };
  }
  const maxIterations = options.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const centre = centreOfMassOf(masses);
  if (!centre.ok) return centre;
  const welded = hullOf(
    geometry,
    options.lengthAxis ? { lengthAxis: options.lengthAxis } : {},
  );
  if (!welded.ok) return welded;
  const { hull } = welded;
  const g = centre.centreMm;
  const slack = 1e-9 * hull.scaleMm;
  for (const axis of [0, 1]) {
    if (
      g[axis] < hull.boxMinMm[axis] - slack ||
      g[axis] > hull.boxMaxMm[axis] + slack
    ) {
      return {
        ok: false,
        reason:
          `The masses' centre, at (${round(g[0])}, ${round(g[1])}) mm in plan, is outside the hull, so no ` +
          "floating position balances it; move the weight inboard.",
      };
    }
  }

  const kgPerMm3 = density * KG_PER_M3_TO_KG_PER_MM3;
  const volumeMm3 = centre.massKg / kgPerMm3;
  /** @type {Vec3Mm} */
  let normal = [0, 0, 1];
  let solved = offsetForVolume(hull, normal, volumeMm3);
  if (!solved.ok)
    return sinksRefusal(centre.massKg, solved.maxVolumeMm3, kgPerMm3);

  const tolerance = 1e-10 * hull.scaleMm;
  let iterations = 0;
  let settled = false;
  for (;;) {
    const { immersion } = solved;
    const { lever, tensor } = leverAndTensor(immersion, g);
    if (Math.hypot(lever[0], lever[1]) <= tolerance) {
      settled = true;
      break;
    }
    const [[a, b], [, d]] = tensor;
    const det = a * d - b * b;
    if (!(a > 0 && det > 0)) break; // Unstable here: report, do not chase a capsized position.
    if (iterations >= maxIterations) break;
    let alpha = (d * lever[0] - b * lever[1]) / det;
    let beta = (a * lever[1] - b * lever[0]) / det;
    const size = Math.hypot(alpha, beta);
    if (size > MAX_STEP_RAD) {
      alpha *= MAX_STEP_RAD / size;
      beta *= MAX_STEP_RAD / size;
    }
    const { uAxis: u, vAxis: v, normal: n } = immersion.frame;
    normal = unit([
      n[0] + alpha * u[0] + beta * v[0],
      n[1] + alpha * u[1] + beta * v[1],
      n[2] + alpha * u[2] + beta * v[2],
    ]);
    iterations += 1;
    if (Math.abs(normal[hull.lengthAxis]) > MAX_TRIM_SINE) {
      return {
        ok: false,
        reason:
          "The weight is so far toward one end that the hull stands on end, so there is no floating " +
          "position with its keel down; move the weight toward the middle.",
      };
    }
    solved = offsetForVolume(hull, normal, volumeMm3, immersion.offsetMm);
    if (!solved.ok)
      return sinksRefusal(centre.massKg, solved.maxVolumeMm3, kgPerMm3, true);
  }

  const { immersion } = solved;
  const figures = metacentricFigures(immersion, g);
  const { tensor } = leverAndTensor(immersion, g);
  const stable =
    tensor[0][0] > 0 && tensor[0][0] * tensor[1][1] - tensor[0][1] ** 2 > 0;
  const n = immersion.frame.normal;
  const lengthAxis = hull.lengthAxis;
  const transverseAxis = hull.transverseAxis;
  /** @type {string[]} */
  const warnings = [];
  if (!stable) {
    warnings.push(
      `It capsizes: GM is ${round(figures.gmTransverseMm)} mm across and ${round(figures.gmLongitudinalMm)} mm ` +
        "along, so the metacentre is below the centre of gravity; lower the weight or widen the hull.",
    );
  } else if (!settled) {
    warnings.push(
      `It did not settle within ${maxIterations} steps; the figures are from the last position tried.`,
    );
  }
  if (immersion.freeboardMm < 0) {
    warnings.push(
      `The deck edge is ${round(-immersion.freeboardMm)} mm under water: a hull open at the deck fills ` +
        "and sinks; lighten it, move the weight, or raise the sides.",
    );
  }
  return {
    ok: true,
    settled,
    iterations,
    displacementKg: immersion.volumeMm3 * kgPerMm3,
    displacedVolumeMm3: immersion.volumeMm3,
    waterDensityKgM3: density,
    centreOfGravityMm: [g[0], g[1], g[2]],
    centreOfBuoyancyMm: immersion.centreOfBuoyancyMm,
    waterplane: immersion.waterplane,
    lengthAxis: lengthAxis === 0 ? "x" : "y",
    heelDeg: degrees(Math.atan2(-n[transverseAxis], n[2])),
    trimDeg: degrees(Math.atan2(-n[lengthAxis], n[2])),
    draughtMm: immersion.draughtMm,
    freeboardMm: immersion.freeboardMm,
    wettedAreaMm2: immersion.wettedAreaMm2,
    ...figures,
    stable,
    verdict: stable ? "stable" : "capsizes",
    warnings,
  };
}

/**
 * KB, KG, BM and GM both ways at an immersion, K being the hull's lowest point.
 *
 * @param {Immersion} immersion
 * @param {Readonly<Vec3Mm>} gravityMm Body frame.
 * @returns {{ kbMm: number, kgMm: number, bmTransverseMm: number, bmLongitudinalMm: number, gmTransverseMm: number, gmLongitudinalMm: number }}
 */
export function metacentricFigures(immersion, gravityMm) {
  const { frame, volumeMm3, waterplane, keelHeightMm } = immersion;
  const gHeight = dot(
    frame.normal,
    [0, 1, 2].map((axis) => gravityMm[axis] - frame.originMm[axis]),
  );
  const kbMm = immersion.centreOfBuoyancyFrameMm[2] - keelHeightMm;
  const kgMm = gHeight - keelHeightMm;
  const bmTransverseMm =
    volumeMm3 > 0 ? waterplane.inertiaTransverseMm4 / volumeMm3 : 0;
  const bmLongitudinalMm =
    volumeMm3 > 0 ? waterplane.inertiaLongitudinalMm4 / volumeMm3 : 0;
  return {
    kbMm,
    kgMm,
    bmTransverseMm,
    bmLongitudinalMm,
    gmTransverseMm: kbMm + bmTransverseMm - kgMm,
    gmLongitudinalMm: kbMm + bmLongitudinalMm - kgMm,
  };
}

/**
 * The lever (centre of buoyancy minus centre of gravity, across the water normal, in (u, v))
 * and the metacentric-height tensor J = I_waterplane / ∇ − BG·𝟙 in the same axes.
 *
 * @param {Immersion} immersion
 * @param {Readonly<Vec3Mm>} gravityMm
 * @returns {{ lever: [number, number], tensor: [[number, number], [number, number]] }}
 */
function leverAndTensor(immersion, gravityMm) {
  const {
    frame,
    volumeMm3,
    waterplane,
    centreOfBuoyancyFrameMm: b,
  } = immersion;
  const rel = [0, 1, 2].map((axis) => gravityMm[axis] - frame.originMm[axis]);
  const gu = dot(frame.uAxis, rel);
  const gv = dot(frame.vAxis, rel);
  const gn = dot(frame.normal, rel);
  const bg = gn - b[2];
  return {
    lever: [b[0] - gu, b[1] - gv],
    tensor: [
      [
        waterplane.inertiaLongitudinalMm4 / volumeMm3 - bg,
        waterplane.inertiaProductMm4 / volumeMm3,
      ],
      [
        waterplane.inertiaProductMm4 / volumeMm3,
        waterplane.inertiaTransverseMm4 / volumeMm3 - bg,
      ],
    ],
  };
}

/**
 * @param {number} massKg
 * @param {number} maxVolumeMm3
 * @param {number} kgPerMm3
 * @param {boolean} [heeled] It floated upright but fills on the way to its rest position.
 * @returns {SinksRefusal}
 */
function sinksRefusal(massKg, maxVolumeMm3, kgPerMm3, heeled = false) {
  const maxDisplacementKg = maxVolumeMm3 * kgPerMm3;
  return {
    ok: false,
    sinks: true,
    maxDisplacementKg,
    reason: heeled
      ? `It sinks: at ${round(massKg)} kg it heels until water comes over the deck edge, where the hull ` +
        `displaces at most ${round(maxDisplacementKg)} kg.`
      : `It sinks: ${round(massKg)} kg needs ${round(massKg / kgPerMm3)} mm³ of water, but the hull displaces at ` +
        `most ${round(maxVolumeMm3)} mm³ (${round(maxDisplacementKg)} kg) before water comes over the deck edge.`,
  };
}

/**
 * @param {number} radians
 * @returns {number}
 */
function degrees(radians) {
  return (radians * 180) / Math.PI + 0;
}

/**
 * @param {number} value
 * @returns {string}
 */
function round(value) {
  return (Math.round(value * 100) / 100 + 0).toString();
}

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Will it tip over (`TODO/done/core-147`): the righting-arm (GZ) curve of a floating hull, the
 * lever between the centre of buoyancy and the centre of gravity as it is heeled at constant
 * displacement, with its peak, the angle where it vanishes, and the angle at which the deck edge
 * goes under (`docs/decisions/3d-print-analysis.md`, Worked examples, 3).
 *
 * Each heel is imposed about the hull's length axis from its rest trim, with its centreline
 * upright (heel 0 is upright even when an off-centre weight lists it at rest), and the sinkage
 * is solved so the displaced volume stays the rest volume (`offsetForVolume`). Trim is held at
 * the rest trim, not re-solved per heel: right for a hull symmetric fore and aft, an
 * approximation for one that trims as it heels. GZ is positive when it pushes the hull back
 * upright. Past 90° the hull is on its side or inverted, and GZ keeps the same sign rule.
 *
 * Units: millimetres and degrees. Framework-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/hydro/stability
 */

import {
  floatingPosition,
  hullOf,
  immersionAt,
  metacentricFigures,
  offsetForVolume,
} from "./hydrostatics.js";

/** @typedef {import('./hydrostatics.js').Vec3Mm} Vec3Mm */
/** @typedef {import('./hydrostatics.js').PointMass} PointMass */
/** @typedef {import('../massProperties.js').Refusal} Refusal */

/** Every 5° from upright to upside down. */
const DEFAULT_HEELS_DEG = Array.from({ length: 37 }, (_, index) => index * 5);

/**
 * A metacentric height read as a verdict: above zero it rights itself, otherwise it capsizes.
 *
 * @param {number} gmMm
 * @returns {'stable' | 'capsizes'}
 */
export function stabilityVerdictOf(gmMm) {
  return gmMm > 0 ? "stable" : "capsizes";
}

/**
 * @typedef {object} RightingPoint
 * @property {number} heelDeg
 * @property {number | null} gzMm Positive rights the hull; null where it has filled.
 * @property {number | null} freeboardMm Lowest deck-edge height above the water.
 * @property {boolean} deckEdgeUnder
 * @property {boolean} flooded A hull open at the deck has filled at this heel.
 */

/**
 * @typedef {object} RightingArmCurve
 * @property {true} ok
 * @property {RightingPoint[]} points In the order asked.
 * @property {number} gmTransverseMm Upright, at the rest trim.
 * @property {number} maxGzMm
 * @property {number} heelAtMaxGzDeg
 * @property {number | null} vanishingHeelDeg Where GZ first falls to zero past its positive range, interpolated; null if it never does in the heels asked.
 * @property {number | null} deckEdgeHeelDeg Where the deck edge first goes under, interpolated.
 * @property {'stable' | 'capsizes'} verdict From the upright GM.
 * @property {string[]} warnings
 */

/**
 * The GZ curve of a hull carrying `masses`.
 *
 * @param {import('./hydrostatics.js').Geom3 | import('./hydrostatics.js').Group} geometry Document millimetres, Z up.
 * @param {readonly PointMass[]} masses Body frame; include the hull's own weight.
 * @param {import('./hydrostatics.js').FloatingOptions & { heelsDeg?: readonly number[] }} [options]
 *   `heelsDeg` default 0, 5, …, 180.
 * @returns {RightingArmCurve | Refusal}
 */
export function rightingArmCurve(geometry, masses, options = {}) {
  const heelsDeg = options.heelsDeg ?? DEFAULT_HEELS_DEG;
  if (heelsDeg.length === 0 || !heelsDeg.every(Number.isFinite)) {
    return {
      ok: false,
      reason:
        "A righting-arm curve needs at least one heel angle, in finite degrees.",
    };
  }
  const rest = floatingPosition(geometry, masses, options);
  if (!rest.ok) return rest;
  const welded = hullOf(
    geometry,
    options.lengthAxis ? { lengthAxis: options.lengthAxis } : {},
  );
  if (!welded.ok) return welded;
  const { hull } = welded;

  // Upright at the rest trim: the rest normal with its transverse part taken out.
  const restNormal = rest.waterplane.normal;
  /** @type {Vec3Mm} */
  const upright = [restNormal[0], restNormal[1], restNormal[2]];
  upright[hull.transverseAxis] = 0;
  const size = Math.hypot(upright[0], upright[1], upright[2]);
  for (let axis = 0; axis < 3; axis += 1) upright[axis] /= size;
  const volumeMm3 = rest.displacedVolumeMm3;
  const gravity = rest.centreOfGravityMm;

  const uprightSolved = offsetForVolume(hull, upright, volumeMm3, undefined);
  if (!uprightSolved.ok) return { ok: false, reason: uprightSolved.reason };
  const { vAxis } = uprightSolved.immersion.frame;
  const gmTransverseMm = metacentricFigures(
    uprightSolved.immersion,
    gravity,
  ).gmTransverseMm;

  /** @type {RightingPoint[]} */
  const points = [];
  let guess = uprightSolved.offsetMm;
  for (const heelDeg of heelsDeg) {
    const phi = (heelDeg * Math.PI) / 180;
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    /** @type {Vec3Mm} */
    const normal = [
      upright[0] * c - vAxis[0] * s,
      upright[1] * c - vAxis[1] * s,
      upright[2] * c - vAxis[2] * s,
    ];
    const solved = offsetForVolume(hull, normal, volumeMm3, guess);
    if (!solved.ok) {
      points.push({
        heelDeg,
        gzMm: null,
        freeboardMm: null,
        deckEdgeUnder: true,
        flooded: true,
      });
      continue;
    }
    guess = solved.offsetMm;
    const { immersion } = solved;
    // The frame's u is the same length direction at every heel, so v turns with the heel.
    const across = immersion.frame.vAxis;
    const b = immersion.centreOfBuoyancyMm;
    const gzMm =
      (b[0] - gravity[0]) * across[0] +
      (b[1] - gravity[1]) * across[1] +
      (b[2] - gravity[2]) * across[2];
    points.push({
      heelDeg,
      gzMm,
      freeboardMm: immersion.freeboardMm,
      deckEdgeUnder: immersion.freeboardMm < 0,
      flooded: false,
    });
  }

  const ordered = [...points].sort((p, q) => p.heelDeg - q.heelDeg);
  let maxGzMm = -Infinity;
  let heelAtMaxGzDeg = ordered[0].heelDeg;
  for (const point of ordered) {
    if (point.gzMm !== null && point.gzMm > maxGzMm) {
      maxGzMm = point.gzMm;
      heelAtMaxGzDeg = point.heelDeg;
    }
  }
  const vanishingHeelDeg = firstFall(
    ordered,
    (point) => point.gzMm,
    (value) => value > 0,
  );
  const deckEdgeHeelDeg = firstFall(
    ordered,
    (point) => point.freeboardMm,
    (value) => value >= 0,
  );

  const verdict = stabilityVerdictOf(gmTransverseMm);
  /** @type {string[]} */
  const warnings = [];
  if (verdict === "capsizes") {
    warnings.push(
      `It capsizes: GM upright is ${round(gmTransverseMm)} mm, so heeling it does not bring it back; ` +
        "lower the weight or widen the hull.",
    );
  }
  if (deckEdgeHeelDeg !== null) {
    warnings.push(
      `The deck edge goes under at about ${round(deckEdgeHeelDeg)}° of heel; a hull open at the deck fills from there.`,
    );
  }
  const flooded = ordered.find((point) => point.flooded);
  if (flooded)
    warnings.push(
      `From ${flooded.heelDeg}° it has filled over the deck edge, so no GZ is given there.`,
    );
  for (const warning of rest.warnings)
    if (!warnings.includes(warning) && !/capsizes/.test(warning))
      warnings.push(warning);

  return {
    ok: true,
    points,
    gmTransverseMm,
    maxGzMm: Number.isFinite(maxGzMm) ? maxGzMm : 0,
    heelAtMaxGzDeg,
    vanishingHeelDeg,
    deckEdgeHeelDeg,
    verdict,
    warnings,
  };
}

/**
 * The heel at which a quantity first leaves the range `holds` after having been in it,
 * interpolated linearly between the two points either side; null if it never does.
 *
 * @param {RightingPoint[]} ordered By heel.
 * @param {(point: RightingPoint) => number | null} read
 * @param {(value: number) => boolean} holds
 * @returns {number | null}
 */
function firstFall(ordered, read, holds) {
  /** @type {RightingPoint | null} */
  let last = null;
  for (const point of ordered) {
    const value = read(point);
    if (value === null) {
      if (last !== null) return point.heelDeg;
      continue;
    }
    if (holds(value)) {
      last = point;
      continue;
    }
    if (last !== null) {
      const before = /** @type {number} */ (read(last));
      return (
        last.heelDeg +
        ((point.heelDeg - last.heelDeg) * before) / (before - value)
      );
    }
  }
  return null;
}

/**
 * @param {number} value
 * @returns {string}
 */
function round(value) {
  return (Math.round(value * 100) / 100 + 0).toString();
}

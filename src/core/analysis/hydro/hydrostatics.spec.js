// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import modeling from "@jscad/modeling";

import { massPropertiesOf } from "../massProperties.js";
import { sectionOf } from "../sectionProperties.js";
import {
  FRESH_WATER_DENSITY_KG_M3,
  SEA_WATER_DENSITY_KG_M3,
  centreOfMassOf,
  floatingPosition,
  hullOf,
  immersionAt,
} from "./hydrostatics.js";

const { booleans, geometries, primitives, transforms } = modeling;

/**
 * Where a hull floats (`TODO/done/core-147`): the waterline for a mass list, the displaced
 * volume, the centre of buoyancy and the metacentric heights, checked against closed forms.
 *
 * Tolerances: relative 1e-6 for a box (planar faces, so the clip is exact and only the root
 * solve rounds); 0.5 % for a cylinder tessellated into 64 sides, whose cross-section is a
 * 64-gon, not a circle (area short by about (2π/64)²/6 ≈ 0.16 %).
 */

const EXACT = 1e-6;

/**
 * @param {number} actual
 * @param {number} expected
 * @param {number} tolerance Relative, with an absolute floor of `tolerance` for a zero target.
 */
function expectRelative(actual, expected, tolerance) {
  const scale = Math.max(Math.abs(expected), 1);
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(tolerance);
}

/**
 * @template {{ ok: boolean }} T
 * @param {T} result
 * @returns {T & { ok: true }}
 */
function ok(result) {
  if (!result.ok)
    throw new Error(
      `expected a result, got a refusal: ${/** @type {any} */ (result).reason}`,
    );
  return /** @type {T & { ok: true }} */ (result);
}

/** A 600 × 200 × 150 mm box barge, length along x, keel at z = 0, centred on x and y. */
const LENGTH = 600;
const BEAM = 200;
const DEPTH = 150;
const barge = primitives.cuboid({
  size: [LENGTH, BEAM, DEPTH],
  center: [0, 0, DEPTH / 2],
});

/**
 * The closed forms for a box barge floating level: draught T = ∇ / (L·B), KB = T / 2,
 * BM_T = B² / (12·T), BM_L = L² / (12·T).
 *
 * @param {number} massKg
 * @param {number} kgMm Height of the centre of gravity above the keel.
 * @param {number} [beam]
 */
function bargeClosedForm(massKg, kgMm, beam = BEAM) {
  const volumeMm3 = massKg / (FRESH_WATER_DENSITY_KG_M3 * 1e-9);
  const draughtMm = volumeMm3 / (LENGTH * beam);
  const kbMm = draughtMm / 2;
  const bmTransverseMm = beam ** 2 / (12 * draughtMm);
  const bmLongitudinalMm = LENGTH ** 2 / (12 * draughtMm);
  return {
    volumeMm3,
    draughtMm,
    kbMm,
    bmTransverseMm,
    bmLongitudinalMm,
    gmTransverseMm: kbMm + bmTransverseMm - kgMm,
    gmLongitudinalMm: kbMm + bmLongitudinalMm - kgMm,
  };
}

/**
 * The root of the wall-sided heel equation tan φ · (GM + ½·BM·tan² φ) = e by bisection: the
 * exact rest heel of a box with an off-centre weight while neither the deck edge goes under
 * nor the bilge comes out.
 *
 * @param {number} gmMm
 * @param {number} bmMm
 * @param {number} offsetMm
 * @returns {number} tan φ
 */
function wallSidedTan(gmMm, bmMm, offsetMm) {
  let lo = 0;
  let hi = 2;
  for (let step = 0; step < 200; step += 1) {
    const mid = (lo + hi) / 2;
    if (mid * (gmMm + 0.5 * bmMm * mid * mid) < offsetMm) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

describe("centreOfMassOf", () => {
  it("sums the masses and takes their weighted centre", () => {
    const result = ok(
      centreOfMassOf([
        { massKg: 1, positionMm: [0, 0, 0] },
        { massKg: 3, positionMm: [40, -8, 20] },
      ]),
    );
    expectRelative(result.massKg, 4, EXACT);
    expectRelative(result.centreMm[0], 30, EXACT);
    expectRelative(result.centreMm[1], -6, EXACT);
    expectRelative(result.centreMm[2], 15, EXACT);
  });

  it("refuses no mass, a zero total and a negative or non-finite entry", () => {
    expect(centreOfMassOf([]).ok).toBe(false);
    expect(centreOfMassOf([{ massKg: 0, positionMm: [0, 0, 0] }]).ok).toBe(
      false,
    );
    expect(centreOfMassOf([{ massKg: -1, positionMm: [0, 0, 0] }]).ok).toBe(
      false,
    );
    expect(
      centreOfMassOf([{ massKg: 1, positionMm: [0, Number.NaN, 0] }]).ok,
    ).toBe(false);
  });
});

describe("floatingPosition: a box barge against its closed forms", () => {
  const massKg = 6;
  const kgMm = 60;
  const expected = bargeClosedForm(massKg, kgMm);
  const result = ok(
    floatingPosition(barge, [{ massKg, positionMm: [0, 0, kgMm] }]),
  );

  it("floats level at the draught ∇ / (L·B)", () => {
    expect(result.settled).toBe(true);
    expectRelative(result.displacedVolumeMm3, expected.volumeMm3, EXACT);
    expectRelative(result.displacementKg, massKg, EXACT);
    expectRelative(result.draughtMm, expected.draughtMm, EXACT);
    expectRelative(result.heelDeg, 0, EXACT);
    expectRelative(result.trimDeg, 0, EXACT);
    expectRelative(result.freeboardMm, DEPTH - expected.draughtMm, EXACT);
  });

  it("puts the centre of buoyancy at half the draught, on the centreline", () => {
    expectRelative(result.kbMm, expected.kbMm, EXACT);
    expectRelative(result.centreOfBuoyancyMm[0], 0, EXACT);
    expectRelative(result.centreOfBuoyancyMm[1], 0, EXACT);
    expectRelative(result.centreOfBuoyancyMm[2], expected.kbMm, EXACT);
    expectRelative(result.kgMm, kgMm, EXACT);
  });

  it("reads BM = I_waterplane / ∇ and GM = KB + BM − KG both ways", () => {
    expectRelative(result.bmTransverseMm, expected.bmTransverseMm, EXACT);
    expectRelative(result.bmLongitudinalMm, expected.bmLongitudinalMm, EXACT);
    expectRelative(result.gmTransverseMm, expected.gmTransverseMm, EXACT);
    expectRelative(result.gmLongitudinalMm, expected.gmLongitudinalMm, EXACT);
    expect(result.stable).toBe(true);
    expect(result.verdict).toBe("stable");
  });

  it("measures the waterplane, waterline length and beam, and wetted area", () => {
    expectRelative(result.waterplane.areaMm2, LENGTH * BEAM, EXACT);
    expectRelative(result.waterplane.lengthMm, LENGTH, EXACT);
    expectRelative(result.waterplane.beamMm, BEAM, EXACT);
    expectRelative(result.waterplane.pointMm[2], expected.draughtMm, EXACT);
    expectRelative(result.waterplane.normal[2], 1, EXACT);
    const wetted = LENGTH * BEAM + 2 * (LENGTH + BEAM) * expected.draughtMm;
    expectRelative(result.wettedAreaMm2, wetted, EXACT);
    expect(result.lengthAxis).toBe("x");
  });

  it("agrees with core-135 sectionOf on the waterplane area", () => {
    const cut = sectionOf(barge, {
      pointMm: result.waterplane.pointMm,
      normal: result.waterplane.normal,
    });
    if (!cut.ok) throw new Error(cut.reason);
    expectRelative(result.waterplane.areaMm2, cut.areaMm2, EXACT);
  });
});

describe("floatingPosition: mass and water density", () => {
  it("a 1.5 kg boat displaces 1.5 × 10⁶ mm³ of fresh water", () => {
    const result = ok(
      floatingPosition(barge, [{ massKg: 1.5, positionMm: [0, 0, 40] }]),
    );
    expectRelative(result.displacedVolumeMm3, 1.5e6, EXACT);
    expectRelative(result.draughtMm, 1.5e6 / (LENGTH * BEAM), EXACT);
  });

  it("floats higher in sea water, by the density ratio", () => {
    const result = ok(
      floatingPosition(barge, [{ massKg: 1.5, positionMm: [0, 0, 40] }], {
        waterDensityKgM3: SEA_WATER_DENSITY_KG_M3,
      }),
    );
    expectRelative(result.displacedVolumeMm3, 1.5e6 * (1000 / 1025), EXACT);
    expect(result.waterDensityKgM3).toBe(1025);
  });

  it("splits a mass list into one centre of gravity", () => {
    const result = ok(
      floatingPosition(barge, [
        { massKg: 2, positionMm: [-100, 0, 30] },
        { massKg: 2, positionMm: [100, 0, 90] },
      ]),
    );
    expectRelative(result.kgMm, 60, EXACT);
    expectRelative(result.trimDeg, 0, EXACT);
  });

  it("refuses a non-positive or non-finite water density", () => {
    expect(
      floatingPosition(barge, [{ massKg: 1, positionMm: [0, 0, 40] }], {
        waterDensityKgM3: 0,
      }).ok,
    ).toBe(false);
    expect(
      floatingPosition(barge, [{ massKg: 1, positionMm: [0, 0, 40] }], {
        waterDensityKgM3: Number.NaN,
      }).ok,
    ).toBe(false);
  });
});

describe("floatingPosition: heel and trim from an off-centre weight", () => {
  const massKg = 6;
  const kgMm = 60;
  const expected = bargeClosedForm(massKg, kgMm);

  it("heels toward the weight by the wall-sided formula", () => {
    const offsetMm = 10;
    const result = ok(
      floatingPosition(barge, [{ massKg, positionMm: [0, offsetMm, kgMm] }]),
    );
    const tan = wallSidedTan(
      expected.gmTransverseMm,
      expected.bmTransverseMm,
      offsetMm,
    );
    expect(result.settled).toBe(true);
    expect(result.heelDeg).toBeGreaterThan(0);
    expectRelative(Math.tan((result.heelDeg * Math.PI) / 180), tan, EXACT);
    expectRelative(result.trimDeg, 0, EXACT);
    expectRelative(result.displacedVolumeMm3, expected.volumeMm3, EXACT);
    // The buoyancy sits straight below the weight: no lever left.
    const n = result.waterplane.normal;
    const bg = result.centreOfGravityMm.map(
      (g, axis) => g - result.centreOfBuoyancyMm[axis],
    );
    const along = bg[0] * n[0] + bg[1] * n[1] + bg[2] * n[2];
    const across = Math.hypot(
      bg[0] - along * n[0],
      bg[1] - along * n[1],
      bg[2] - along * n[2],
    );
    expect(across).toBeLessThan(1e-6);
  });

  it("heels the other way for a weight on the other side", () => {
    const result = ok(
      floatingPosition(barge, [{ massKg, positionMm: [0, -10, kgMm] }]),
    );
    expect(result.heelDeg).toBeLessThan(0);
  });

  it("trims by the end the weight is toward, by the wall-sided formula lengthwise", () => {
    const offsetMm = 30;
    const result = ok(
      floatingPosition(barge, [{ massKg, positionMm: [offsetMm, 0, kgMm] }]),
    );
    const tan = wallSidedTan(
      expected.gmLongitudinalMm,
      expected.bmLongitudinalMm,
      offsetMm,
    );
    expect(result.trimDeg).toBeGreaterThan(0);
    expectRelative(Math.tan((result.trimDeg * Math.PI) / 180), tan, EXACT);
    expectRelative(result.heelDeg, 0, EXACT);
  });

  it("warns when the deck edge goes under", () => {
    // 15 kg: T = 125 mm, 25 mm freeboard; 10 mm off the centreline heels it past tan φ = 0.25.
    const result = ok(
      floatingPosition(barge, [{ massKg: 15, positionMm: [0, 10, 60] }]),
    );
    expect(result.freeboardMm).toBeLessThan(0);
    expect(result.warnings.join(" ")).toMatch(/deck edge/i);
  });

  it("takes the length axis as y when the hull is longer that way", () => {
    const turned = primitives.cuboid({
      size: [BEAM, LENGTH, DEPTH],
      center: [0, 0, DEPTH / 2],
    });
    const result = ok(
      floatingPosition(turned, [{ massKg, positionMm: [0, 0, kgMm] }]),
    );
    expect(result.lengthAxis).toBe("y");
    expectRelative(result.bmTransverseMm, expected.bmTransverseMm, EXACT);
    expectRelative(result.waterplane.lengthMm, LENGTH, EXACT);
  });
});

describe("floatingPosition: a cylinder floating on its side", () => {
  const radius = 50;
  const cylinder = transforms.translate(
    [0, 0, radius],
    transforms.rotateY(
      Math.PI / 2,
      primitives.cylinder({ radius, height: 400, segments: 64 }),
    ),
  );
  const volume = ok(massPropertiesOf(cylinder)).volumeMm3;
  const massKg = (volume / 2) * FRESH_WATER_DENSITY_KG_M3 * 1e-9;
  const kgMm = 30;
  const result = ok(
    floatingPosition(cylinder, [{ massKg, positionMm: [0, 0, kgMm] }]),
  );

  it("half its own volume of water puts the waterline through the axis", () => {
    expectRelative(result.draughtMm, radius, EXACT);
    expectRelative(result.displacedVolumeMm3, volume / 2, EXACT);
    expectRelative(result.heelDeg, 0, EXACT);
  });

  it("has its metacentre on the axis: KB + BM = R, KB = R − 4R/(3π)", () => {
    expectRelative(result.kbMm + result.bmTransverseMm, radius, 0.005);
    expectRelative(result.kbMm, radius - (4 * radius) / (3 * Math.PI), 0.005);
    expect(Math.abs(result.gmTransverseMm - (radius - kgMm))).toBeLessThan(
      0.25,
    );
  });
});

describe("floatingPosition: hulls with air inside", () => {
  it("counts the air in a hull open at the deck as displacement (the outer shell floats)", () => {
    // 10 mm walls and floor, open top. Its plastic alone is 3.38 × 10⁶ mm³, less than the
    // 6 × 10⁶ it must displace, so a model counting only the material would sink it.
    const inner = primitives.cuboid({
      size: [LENGTH - 20, BEAM - 20, DEPTH],
      center: [0, 0, 10 + DEPTH / 2],
    });
    const openHull = booleans.subtract(barge, inner);
    const expected = bargeClosedForm(6, 60);
    const result = ok(
      floatingPosition(openHull, [{ massKg: 6, positionMm: [0, 0, 60] }]),
    );
    expectRelative(result.draughtMm, expected.draughtMm, EXACT);
    expectRelative(result.gmTransverseMm, expected.gmTransverseMm, EXACT);
    expectRelative(result.freeboardMm, DEPTH - expected.draughtMm, EXACT);
    expectRelative(
      result.wettedAreaMm2,
      LENGTH * BEAM + 2 * (LENGTH + BEAM) * expected.draughtMm,
      EXACT,
    );
  });

  it("says an open hull loaded past its deck edge fills and sinks", () => {
    const inner = primitives.cuboid({
      size: [LENGTH - 20, BEAM - 20, DEPTH],
      center: [0, 0, 10 + DEPTH / 2],
    });
    const openHull = booleans.subtract(barge, inner);
    const result = floatingPosition(openHull, [
      { massKg: 18.5, positionMm: [0, 0, 60] },
    ]);
    expect(result.ok).toBe(false);
    const sank = /** @type {import('./hydrostatics.js').SinksRefusal} */ (
      result
    );
    expect(sank.sinks).toBe(true);
    expect(sank.reason).toMatch(/sinks/);
    expectRelative(sank.maxDisplacementKg, 18, EXACT);
  });

  it("counts a sealed cavity as displacement", () => {
    const cavity = primitives.cuboid({
      size: [LENGTH - 40, BEAM - 40, DEPTH - 50],
      center: [0, 0, DEPTH / 2],
    });
    const sealed = booleans.subtract(barge, cavity);
    const expected = bargeClosedForm(6, 60);
    const result = ok(
      floatingPosition(sealed, [{ massKg: 6, positionMm: [0, 0, 60] }]),
    );
    expectRelative(result.draughtMm, expected.draughtMm, EXACT);
    expectRelative(result.bmTransverseMm, expected.bmTransverseMm, EXACT);
  });

  it("takes two separate hulls as a catamaran, the waterplane inertia by parallel axes", () => {
    const hullBeam = 100;
    const spacing = 200;
    const catamaran = booleans.union(
      primitives.cuboid({
        size: [LENGTH, hullBeam, DEPTH],
        center: [0, spacing, DEPTH / 2],
      }),
      primitives.cuboid({
        size: [LENGTH, hullBeam, DEPTH],
        center: [0, -spacing, DEPTH / 2],
      }),
    );
    const result = ok(
      floatingPosition(catamaran, [{ massKg: 6, positionMm: [0, 0, 60] }]),
    );
    const volume = 6e6;
    const draught = volume / (2 * LENGTH * hullBeam);
    const inertia =
      2 * ((LENGTH * hullBeam ** 3) / 12 + LENGTH * hullBeam * spacing ** 2);
    expectRelative(result.draughtMm, draught, EXACT);
    expectRelative(result.bmTransverseMm, inertia / volume, EXACT);
  });
});

describe("floatingPosition: degenerate inputs", () => {
  it("says a boat heavier than its own enclosed volume of water sinks", () => {
    // The barge encloses 18 × 10⁶ mm³: 18 kg of fresh water at most.
    const result = floatingPosition(barge, [
      { massKg: 20, positionMm: [0, 0, 60] },
    ]);
    expect(result.ok).toBe(false);
    const sank = /** @type {import('./hydrostatics.js').SinksRefusal} */ (
      result
    );
    expect(sank.sinks).toBe(true);
    expect(sank.reason).toMatch(/sinks/);
    expectRelative(sank.maxDisplacementKg, 18, EXACT);
  });

  it("refuses zero mass", () => {
    const result = floatingPosition(barge, [
      { massKg: 0, positionMm: [0, 0, 60] },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/mass/);
    expect(floatingPosition(barge, []).ok).toBe(false);
  });

  it("refuses a mass list whose centre is outside the hull", () => {
    const result = floatingPosition(barge, [
      { massKg: 6, positionMm: [1000, 0, 60] },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/outside the hull/);
  });

  it("reports a hull with negative GM as capsizing, without iterating forever", () => {
    // 100 mm beam, 3 kg: T = 50, KB = 25, BM = 16.7; KG = 100 puts M 58.3 mm below G.
    const narrow = primitives.cuboid({
      size: [LENGTH, 100, DEPTH],
      center: [0, 0, DEPTH / 2],
    });
    const expected = bargeClosedForm(3, 100, 100);
    expect(expected.gmTransverseMm).toBeLessThan(0);
    const result = ok(
      floatingPosition(narrow, [{ massKg: 3, positionMm: [0, 0, 100] }]),
    );
    expectRelative(result.gmTransverseMm, expected.gmTransverseMm, EXACT);
    expect(result.stable).toBe(false);
    expect(result.verdict).toBe("capsizes");
    expect(result.warnings.join(" ")).toMatch(/capsize/i);
    expect(result.iterations).toBeLessThanOrEqual(50);
  });

  it("stops at once and reports capsizing when the weight is off-centre too", () => {
    const narrow = primitives.cuboid({
      size: [LENGTH, 100, DEPTH],
      center: [0, 0, DEPTH / 2],
    });
    const result = ok(
      floatingPosition(narrow, [{ massKg: 3, positionMm: [0, 2, 100] }]),
    );
    expect(result.stable).toBe(false);
    expect(result.verdict).toBe("capsizes");
    expect(result.iterations).toBeLessThanOrEqual(50);
  });

  it("says so when it does not settle within the iteration limit", () => {
    const result = ok(
      floatingPosition(barge, [{ massKg: 6, positionMm: [0, 10, 60] }], {
        maxIterations: 1,
      }),
    );
    expect(result.settled).toBe(false);
    expect(result.warnings.join(" ")).toMatch(/did not settle/);
  });

  it("refuses a body that is not a closed shell, with core-135 sentence", () => {
    const polygons = geometries.geom3.toPolygons(barge);
    const open = geometries.geom3.create(polygons.slice(1));
    const result = floatingPosition(open, [
      { massKg: 1, positionMm: [0, 0, 40] },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight/);
    expect(hullOf(open).ok).toBe(false);
  });
});

describe("immersionAt", () => {
  it("is empty below the keel and the whole envelope above the deck", () => {
    const hull = hullOf(barge);
    if (!hull.ok) throw new Error(hull.reason);
    expect(immersionAt(hull.hull, [0, 0, 1], -1).volumeMm3).toBe(0);
    expectRelative(
      immersionAt(hull.hull, [0, 0, 1], DEPTH + 1).volumeMm3,
      LENGTH * BEAM * DEPTH,
      EXACT,
    );
  });

  it("clips a heeled plane exactly: a 45° cut through a cube corner region", () => {
    const cube = primitives.cuboid({
      size: [100, 100, 100],
      center: [0, 0, 50],
    });
    const hull = hullOf(cube);
    if (!hull.ok) throw new Error(hull.reason);
    // Plane through the centre, tilted 45° about x: half the cube lies below it by symmetry.
    const s = Math.SQRT1_2;
    const normal = /** @type {[number, number, number]} */ ([0, -s, s]);
    const offset = normal[2] * 50;
    const immersion = immersionAt(hull.hull, normal, offset);
    expectRelative(immersion.volumeMm3, 5e5, EXACT);
  });
});

// `TODO/ai-087`, found driving acceptance scenario 39: a weight far toward one end, still inside the
// hull in plan, trimmed the hull until it stood on end and threw a RangeError.
describe("floatingPosition: a weight so far to one end that the hull stands on end", () => {
  const hull = primitives.cuboid({ size: [400, 120, 60], center: [0, 0, 30] });

  it.each([-1, 1])("refuses with a sentence, at the %i end, and does not throw", (end) => {
    const result = floatingPosition(hull, [
      { massKg: 1.2, positionMm: [0, 0, 30] },
      { massKg: 0.3, positionMm: [end * 900, 0, 30] },
    ]);
    expect(result.ok).toBe(false);
    expect("reason" in result && result.reason).toMatch(/stands on end.*toward the middle/);
    expect("sinks" in result).toBe(false);
  });
});

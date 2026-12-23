// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import modeling from "@jscad/modeling";

import { massPropertiesOf } from "../massProperties.js";
import { rightingArmCurve, stabilityVerdictOf } from "./stability.js";

const { primitives, transforms } = modeling;

/**
 * The righting-arm (GZ) curve of a floating hull (`TODO/done/core-147`): GZ at a range of
 * heel angles at constant displacement, its peak, the angle where it vanishes, and the angle
 * the deck edge goes under.
 *
 * A box barge follows the wall-sided formula GZ = sin φ · (GM + ½·BM·tan² φ) exactly until
 * its bilge comes out of the water; a circular cylinder has its metacentre on its axis at
 * every angle, so GZ = (R − KG)·sin φ (64 sides: within 0.1 mm here).
 */

const EXACT = 1e-6;

/**
 * @param {number} actual
 * @param {number} expected
 * @param {number} tolerance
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

const LENGTH = 600;
const BEAM = 200;
const DEPTH = 150;
const barge = primitives.cuboid({
  size: [LENGTH, BEAM, DEPTH],
  center: [0, 0, DEPTH / 2],
});

describe("rightingArmCurve: a box barge", () => {
  // 6 kg: T = 50, KB = 25, BM = 66.67, KG = 60, GM = 31.67. The bilge comes out at
  // tan φ = T / (B/2) = 0.5 (26.57°); the wall-sided formula holds up to there.
  const draught = 50;
  const gm = 25 + BEAM ** 2 / (12 * draught) - 60;
  const bm = BEAM ** 2 / (12 * draught);
  const heelsDeg = [
    0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 120, 150, 180,
  ];
  const curve = ok(
    rightingArmCurve(barge, [{ massKg: 6, positionMm: [0, 0, 60] }], {
      heelsDeg,
    }),
  );

  it("follows the wall-sided formula while the bilge is under", () => {
    for (const point of curve.points.filter((p) => p.heelDeg <= 25)) {
      const phi = (point.heelDeg * Math.PI) / 180;
      const expected = Math.sin(phi) * (gm + 0.5 * bm * Math.tan(phi) ** 2);
      expectRelative(/** @type {number} */ (point.gzMm), expected, EXACT);
    }
  });

  it("reports GM from the upright position and a stable verdict", () => {
    expectRelative(curve.gmTransverseMm, gm, EXACT);
    expect(curve.verdict).toBe("stable");
    expect(curve.points[0].gzMm).toBeCloseTo(0, 9);
  });

  it("finds the deck edge going under where the triangular section reaches the deck (48.37°)", () => {
    // Past the bilge the section is a right triangle of area ∇/L = 10⁴ mm² with legs a and
    // a·tan φ; the deck corner goes under when the vertical leg reaches 150 mm.
    const a = (2 * 1e4) / DEPTH;
    const expectedDeg = (Math.atan(DEPTH / a) * 180) / Math.PI;
    expect(curve.deckEdgeHeelDeg).not.toBeNull();
    expect(
      Math.abs(/** @type {number} */ (curve.deckEdgeHeelDeg) - expectedDeg),
    ).toBeLessThan(0.5);
    const under = curve.points
      .filter((p) => p.deckEdgeUnder)
      .map((p) => p.heelDeg);
    expect(under[0]).toBe(50);
  });

  it("peaks, then vanishes before it turns over, and is zero upside down", () => {
    expect(curve.maxGzMm).toBeGreaterThan(0);
    expect(curve.heelAtMaxGzDeg).toBeGreaterThan(0);
    expect(curve.vanishingHeelDeg).not.toBeNull();
    const vanishing = /** @type {number} */ (curve.vanishingHeelDeg);
    expect(vanishing).toBeGreaterThan(90);
    expect(vanishing).toBeLessThan(180);
    for (const point of curve.points) {
      if (point.heelDeg > vanishing && point.heelDeg < 180)
        expect(point.gzMm).toBeLessThan(0);
    }
    expect(
      Math.abs(/** @type {number} */ (curve.points.at(-1)?.gzMm)),
    ).toBeLessThan(1e-6);
  });
});

describe("rightingArmCurve: a cylinder on its side", () => {
  const radius = 50;
  const cylinder = transforms.translate(
    [0, 0, radius],
    transforms.rotateY(
      Math.PI / 2,
      primitives.cylinder({ radius, height: 400, segments: 64 }),
    ),
  );
  const volume = ok(massPropertiesOf(cylinder)).volumeMm3;
  const massKg = (volume / 2) * 1e-6;
  const kgMm = 30;

  it("has GZ = (R − KG)·sin φ at every angle", () => {
    const curve = ok(
      rightingArmCurve(cylinder, [{ massKg, positionMm: [0, 0, kgMm] }]),
    );
    for (const point of curve.points.filter((p) => p.heelDeg <= 90)) {
      const expected =
        (radius - kgMm) * Math.sin((point.heelDeg * Math.PI) / 180);
      expect(
        Math.abs(/** @type {number} */ (point.gzMm) - expected),
      ).toBeLessThan(0.1);
    }
  });
});

describe("rightingArmCurve: negative GM and refusals", () => {
  it("starts negative and says it capsizes", () => {
    const narrow = primitives.cuboid({
      size: [LENGTH, 100, DEPTH],
      center: [0, 0, DEPTH / 2],
    });
    const curve = ok(
      rightingArmCurve(narrow, [{ massKg: 3, positionMm: [0, 0, 100] }], {
        heelsDeg: [0, 5, 10],
      }),
    );
    expect(curve.gmTransverseMm).toBeLessThan(0);
    expect(curve.points[1].gzMm).toBeLessThan(0);
    expect(curve.verdict).toBe("capsizes");
    expect(curve.warnings.join(" ")).toMatch(/capsize/i);
  });

  it("passes on the refusals of floatingPosition", () => {
    expect(
      rightingArmCurve(barge, [{ massKg: 20, positionMm: [0, 0, 60] }]).ok,
    ).toBe(false);
    expect(rightingArmCurve(barge, []).ok).toBe(false);
  });

  it("refuses a heel list that is empty or holds a non-finite angle", () => {
    expect(
      rightingArmCurve(barge, [{ massKg: 6, positionMm: [0, 0, 60] }], {
        heelsDeg: [],
      }).ok,
    ).toBe(false);
    expect(
      rightingArmCurve(barge, [{ massKg: 6, positionMm: [0, 0, 60] }], {
        heelsDeg: [Number.NaN],
      }).ok,
    ).toBe(false);
  });
});

describe("stabilityVerdictOf", () => {
  it("reads GM: positive is stable, zero or less capsizes", () => {
    expect(stabilityVerdictOf(10)).toBe("stable");
    expect(stabilityVerdictOf(0)).toBe("capsizes");
    expect(stabilityVerdictOf(-1)).toBe("capsizes");
  });
});

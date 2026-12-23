// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";

import {
  HULL_SPEED_KNOTS_PER_ROOT_METRE,
  METRES_PER_SECOND_PER_KNOT,
  WAVE_RESISTANCE_AT_HULL_SPEED,
  hullSpeedOf,
  ittc1957FrictionCoefficient,
  resistanceAt,
  resistanceCurve,
} from "./resistance.js";

/**
 * Hull speed and a resistance estimate (`TODO/done/core-147`). Hull speed is the decision
 * record's v ≈ 2.43·√(LWL in metres) knots (`docs/decisions/3d-print-analysis.md`, Physics);
 * friction is the ITTC 1957 line on the wetted area; wave-making rises as the sixth power of
 * speed over hull speed. Every figure here is a hand calculation from those formulas.
 */

const EXACT = 1e-9;

/**
 * @param {number} actual
 * @param {number} expected
 * @param {number} tolerance
 */
function expectRelative(actual, expected, tolerance) {
  const scale = Math.max(Math.abs(expected), 1e-12);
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

describe("hullSpeedOf", () => {
  it("gives 1.88 knots for a 0.6 m waterline (2.43 × √0.6)", () => {
    const speed = ok(hullSpeedOf(600));
    expectRelative(speed.knots, 2.43 * Math.sqrt(0.6), EXACT);
    expect(speed.knots).toBeCloseTo(1.88, 2);
    expectRelative(
      speed.metresPerSecond,
      2.43 * Math.sqrt(0.6) * (1852 / 3600),
      EXACT,
    );
    // About 1 m/s, and a Froude number of about 0.4.
    expect(speed.metresPerSecond).toBeCloseTo(0.968, 3);
    expect(speed.froude).toBeCloseTo(0.399, 3);
  });

  it("names its constants", () => {
    expect(HULL_SPEED_KNOTS_PER_ROOT_METRE).toBe(2.43);
    expect(METRES_PER_SECOND_PER_KNOT).toBe(1852 / 3600);
  });

  it("refuses a zero, negative or non-finite length", () => {
    expect(hullSpeedOf(0).ok).toBe(false);
    expect(hullSpeedOf(-1).ok).toBe(false);
    expect(hullSpeedOf(Number.POSITIVE_INFINITY).ok).toBe(false);
  });
});

describe("ittc1957FrictionCoefficient", () => {
  it("is 0.075 / (log10 Re − 2)²", () => {
    expectRelative(ittc1957FrictionCoefficient(1e6), 0.075 / 16, EXACT);
    expectRelative(ittc1957FrictionCoefficient(1e9), 0.075 / 49, EXACT);
  });

  it("throws below Re = 1000, where the line means nothing", () => {
    expect(() => ittc1957FrictionCoefficient(100)).toThrow(RangeError);
    expect(() => ittc1957FrictionCoefficient(Number.NaN)).toThrow(RangeError);
  });
});

describe("resistanceAt", () => {
  const plate = {
    lengthWaterlineMm: 1000,
    wettedAreaMm2: 1e6,
    displacementKg: 10,
    waterDensityKgM3: 1000,
    kinematicViscosityM2s: 1e-6,
  };

  it("reads friction ½·ρ·v²·S·C_F at Re = v·L / ν", () => {
    const at = resistanceAt({ ...plate, speedMs: 1 });
    expectRelative(at.reynolds, 1e6, EXACT);
    expectRelative(at.frictionCoefficient, 0.075 / 16, EXACT);
    expectRelative(at.frictionN, 0.5 * 1000 * 1 * 1 * (0.075 / 16), EXACT);
  });

  it("adds a wave-making term of 1.5 % of the weight at hull speed, rising as (v / v_hull)⁶", () => {
    const hull = ok(hullSpeedOf(plate.lengthWaterlineMm));
    const weightN = plate.displacementKg * 9.80665;
    const atHull = resistanceAt({ ...plate, speedMs: hull.metresPerSecond });
    expectRelative(
      atHull.waveN,
      WAVE_RESISTANCE_AT_HULL_SPEED * weightN,
      EXACT,
    );
    expect(WAVE_RESISTANCE_AT_HULL_SPEED).toBe(0.015);
    const atHalf = resistanceAt({
      ...plate,
      speedMs: hull.metresPerSecond / 2,
    });
    expectRelative(
      atHalf.waveN,
      (WAVE_RESISTANCE_AT_HULL_SPEED * weightN) / 64,
      EXACT,
    );
    expectRelative(atHull.totalN, atHull.frictionN + atHull.waveN, EXACT);
    expectRelative(
      atHull.effectivePowerW,
      atHull.totalN * hull.metresPerSecond,
      EXACT,
    );
    expectRelative(atHull.speedOverHullSpeed, 1, EXACT);
  });

  it("is zero at rest", () => {
    const at = resistanceAt({ ...plate, speedMs: 0 });
    expect(at.totalN).toBe(0);
    expect(at.effectivePowerW).toBe(0);
  });

  it("throws for a negative or non-finite speed", () => {
    expect(() => resistanceAt({ ...plate, speedMs: -1 })).toThrow(RangeError);
    expect(() => resistanceAt({ ...plate, speedMs: Number.NaN })).toThrow(
      RangeError,
    );
  });
});

describe("resistanceCurve", () => {
  // A 0.6 m model with about 0.1 m² wetted and 1.5 kg.
  const model = {
    lengthWaterlineMm: 600,
    wettedAreaMm2: 1e5,
    displacementKg: 1.5,
  };

  it("runs from rest to 1.5 × hull speed by default, rising throughout", () => {
    const curve = ok(resistanceCurve(model));
    expect(curve.points[0].speedMs).toBe(0);
    expectRelative(
      curve.points.at(-1)?.speedMs ?? 0,
      1.5 * curve.hullSpeed.metresPerSecond,
      EXACT,
    );
    for (let index = 1; index < curve.points.length; index += 1) {
      expect(curve.points[index].totalN).toBeGreaterThan(
        curve.points[index - 1].totalN,
      );
    }
    expect(
      curve.points.every(
        (point) => point.speedKnots === point.speedMs / (1852 / 3600),
      ),
    ).toBe(true);
  });

  it("states that model scale sits at low Reynolds number, where the friction line is rough", () => {
    const curve = ok(resistanceCurve(model));
    expect(curve.warnings.join(" ")).toMatch(/Reynolds/);
  });

  it("warns past hull speed, where a displacement hull mostly makes waves", () => {
    const curve = ok(resistanceCurve(model));
    expect(curve.warnings.join(" ")).toMatch(/hull speed/);
  });

  it("takes the speeds asked for", () => {
    const curve = ok(resistanceCurve(model, { speedsMs: [0.2, 0.4] }));
    expect(curve.points.map((point) => point.speedMs)).toEqual([0.2, 0.4]);
  });

  it("refuses a zero length, area or displacement, or a negative speed", () => {
    expect(resistanceCurve({ ...model, lengthWaterlineMm: 0 }).ok).toBe(false);
    expect(resistanceCurve({ ...model, wettedAreaMm2: 0 }).ok).toBe(false);
    expect(resistanceCurve({ ...model, displacementKg: 0 }).ok).toBe(false);
    expect(resistanceCurve(model, { speedsMs: [-1] }).ok).toBe(false);
  });
});

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Hull speed and a resistance estimate for a displacement hull (`TODO/done/core-147`), the
 * "how fast does it go, and what does it take" half of the boat example in
 * `docs/decisions/3d-print-analysis.md` (Worked examples, 3).
 *
 * ## Hull speed
 *
 * The record's v ≈ 2.43·√(LWL in metres) knots (Physics table). It is the familiar
 * 1.34·√(LWL in feet) knots in metric units (1.34·√3.2808 = 2.427), and a Froude number
 * v / √(g·L) of about 0.40: the speed at which the bow wave's length equals the waterline, so
 * the hull sits in its own trough. A resistance wall, not a limit.
 *
 * ## Resistance
 *
 * - **Friction:** the ITTC 1957 model–ship correlation line, C_F = 0.075 / (log₁₀ Re − 2)², on
 *   the wetted area: R_F = ½·ρ·v²·S·C_F, with Re = v·L / ν on the waterline length.
 * - **Wave-making:** R_W = 0.015 · W · (v / v_hull)⁶, W the weight. A rough fit, unsourced, see
 *   Q287 (`TODO/OWNER.md`): the 1.5 % of weight at hull speed and the sixth-power rise are
 *   from memory, not taken from a published series, and Q287 asks whether to keep them. Past
 *   about 1.2 × hull speed a displacement hull is in a regime this does not describe.
 *
 * **Model scale is rough.** The ITTC line is for turbulent flow; a 0.6 m model at 1 m/s sits
 * near Re = 5 × 10⁵, where flow over the forebody can stay laminar and friction reads lower
 * than the line. Every curve says so.
 *
 * Units: millimetres for geometry in (the document's), SI inside and out (m/s, N, W, kg/m³,
 * m²/s); every conversion is named. Framework-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/hydro/resistance
 */

/** Knots per √metre of waterline: `docs/decisions/3d-print-analysis.md`, Physics. */
export const HULL_SPEED_KNOTS_PER_ROOT_METRE = 2.43;
/** One knot is a nautical mile (1852 m) an hour. */
export const METRES_PER_SECOND_PER_KNOT = 1852 / 3600;
/** Wave-making resistance at hull speed as a fraction of the weight (see the module comment). */
export const WAVE_RESISTANCE_AT_HULL_SPEED = 0.015;
/** The exponent the wave term rises with, in speed over hull speed. */
export const WAVE_RESISTANCE_EXPONENT = 6;
/** Standard gravity, m/s². */
export const GRAVITY_M_S2 = 9.80665;
/** Fresh water at 15 °C, the ITTC reference temperature, m²/s (about). */
export const FRESH_WATER_VISCOSITY_M2_S = 1.14e-6;
/** Below this Reynolds number the ITTC line is undefined in practice (its log term nears 2). */
const MIN_REYNOLDS = 1e3;
/** Turbulent friction lines are trustworthy only above about this Reynolds number. */
const ROUGH_BELOW_REYNOLDS = 5e6;
/** Above this ratio of speed to hull speed the wave term is extrapolated. */
const WAVE_MODEL_LIMIT = 1.2;

const MM_TO_M = 1e-3;
const MM2_TO_M2 = 1e-6;

/**
 * @typedef {object} Refusal
 * @property {false} ok
 * @property {string} reason One sentence a person can act on.
 */

/**
 * @typedef {object} HullSpeed
 * @property {true} ok
 * @property {number} knots
 * @property {number} metresPerSecond
 * @property {number} froude v / √(g·L), dimensionless.
 * @property {number} lengthWaterlineMm The waterline length it was read from.
 */

/**
 * Hull speed from the waterline length: 2.43·√(LWL m) knots.
 *
 * @param {number} lengthWaterlineMm Waterline length, mm.
 * @returns {HullSpeed | Refusal}
 */
export function hullSpeedOf(lengthWaterlineMm) {
  if (!(Number.isFinite(lengthWaterlineMm) && lengthWaterlineMm > 0)) {
    return {
      ok: false,
      reason: "Hull speed needs a waterline length above zero, in millimetres.",
    };
  }
  const lengthM = lengthWaterlineMm * MM_TO_M;
  const knots = HULL_SPEED_KNOTS_PER_ROOT_METRE * Math.sqrt(lengthM);
  const metresPerSecond = knots * METRES_PER_SECOND_PER_KNOT;
  return {
    ok: true,
    knots,
    metresPerSecond,
    froude: metresPerSecond / Math.sqrt(GRAVITY_M_S2 * lengthM),
    lengthWaterlineMm,
  };
}

/**
 * The ITTC 1957 friction line, C_F = 0.075 / (log₁₀ Re − 2)².
 *
 * @param {number} reynolds Dimensionless.
 * @returns {number}
 * @throws {RangeError} Below Re = 1000 or for a non-finite value.
 */
export function ittc1957FrictionCoefficient(reynolds) {
  if (!(Number.isFinite(reynolds) && reynolds >= MIN_REYNOLDS)) {
    throw new RangeError(
      `The ITTC 1957 line needs a Reynolds number of at least ${MIN_REYNOLDS}.`,
    );
  }
  return 0.075 / (Math.log10(reynolds) - 2) ** 2;
}

/**
 * @typedef {object} HullFigures
 * @property {number} lengthWaterlineMm mm.
 * @property {number} wettedAreaMm2 mm².
 * @property {number} displacementKg kg.
 * @property {number} [waterDensityKgM3] Default 1000 (fresh).
 * @property {number} [kinematicViscosityM2s] Default {@link FRESH_WATER_VISCOSITY_M2_S}.
 */

/**
 * @typedef {object} ResistancePoint
 * @property {number} speedMs m/s.
 * @property {number} speedKnots
 * @property {number} speedOverHullSpeed
 * @property {number} froude
 * @property {number} reynolds On the waterline length.
 * @property {number} frictionCoefficient C_F (0 at rest).
 * @property {number} frictionN
 * @property {number} waveN
 * @property {number} totalN
 * @property {number} effectivePowerW R·v: the power the propeller must deliver into the water.
 */

/**
 * Resistance at one speed. Low Reynolds numbers (below 1000, a crawl) take C_F at Re = 1000.
 *
 * @param {HullFigures & { speedMs: number }} input
 * @returns {ResistancePoint}
 * @throws {RangeError} For a negative or non-finite speed, or figures {@link resistanceCurve} would refuse.
 */
export function resistanceAt(input) {
  const { speedMs } = input;
  if (!(Number.isFinite(speedMs) && speedMs >= 0))
    throw new RangeError("A speed must be zero or more, in m/s.");
  const problem = figuresProblem(input);
  if (problem) throw new RangeError(problem);
  const rho = input.waterDensityKgM3 ?? 1000;
  const nu = input.kinematicViscosityM2s ?? FRESH_WATER_VISCOSITY_M2_S;
  const lengthM = input.lengthWaterlineMm * MM_TO_M;
  const areaM2 = input.wettedAreaMm2 * MM2_TO_M2;
  const hull = /** @type {HullSpeed} */ (hullSpeedOf(input.lengthWaterlineMm));
  const reynolds = (speedMs * lengthM) / nu;
  const ratio = speedMs / hull.metresPerSecond;
  const frictionCoefficient =
    speedMs > 0
      ? ittc1957FrictionCoefficient(Math.max(reynolds, MIN_REYNOLDS))
      : 0;
  const frictionN =
    0.5 * rho * speedMs * speedMs * areaM2 * frictionCoefficient;
  const weightN = input.displacementKg * GRAVITY_M_S2;
  const waveN =
    WAVE_RESISTANCE_AT_HULL_SPEED * weightN * ratio ** WAVE_RESISTANCE_EXPONENT;
  const totalN = frictionN + waveN;
  return {
    speedMs,
    speedKnots: speedMs / METRES_PER_SECOND_PER_KNOT,
    speedOverHullSpeed: ratio,
    froude: speedMs / Math.sqrt(GRAVITY_M_S2 * lengthM),
    reynolds,
    frictionCoefficient,
    frictionN,
    waveN,
    totalN,
    effectivePowerW: totalN * speedMs,
  };
}

/**
 * @param {HullFigures} figures
 * @returns {string | null} The sentence a refusal carries, or null when the figures are usable.
 */
function figuresProblem(figures) {
  const positive = (/** @type {unknown} */ value) =>
    typeof value === "number" && Number.isFinite(value) && value > 0;
  if (!positive(figures.lengthWaterlineMm))
    return "Resistance needs a waterline length above zero, in millimetres.";
  if (!positive(figures.wettedAreaMm2))
    return "Resistance needs a wetted area above zero, in square millimetres.";
  if (!positive(figures.displacementKg))
    return "Resistance needs a displacement above zero, in kilograms.";
  if (
    figures.waterDensityKgM3 !== undefined &&
    !positive(figures.waterDensityKgM3)
  ) {
    return "The water density must be above zero, in kg/m³.";
  }
  if (
    figures.kinematicViscosityM2s !== undefined &&
    !positive(figures.kinematicViscosityM2s)
  ) {
    return "The kinematic viscosity must be above zero, in m²/s.";
  }
  return null;
}

/**
 * @typedef {object} ResistanceCurve
 * @property {true} ok
 * @property {HullSpeed} hullSpeed
 * @property {ResistancePoint[]} points In the order asked.
 * @property {string[]} warnings Sentences: low Reynolds number, past hull speed.
 */

/**
 * Resistance and effective power against speed. Without `speedsMs`, 31 speeds from rest to
 * 1.5 × hull speed.
 *
 * @param {HullFigures} figures From `floatingPosition` (`./hydrostatics.js`): its waterplane
 *   length, wetted area and displacement.
 * @param {{ speedsMs?: readonly number[] }} [options]
 * @returns {ResistanceCurve | Refusal}
 */
export function resistanceCurve(figures, options = {}) {
  const problem = figuresProblem(figures);
  if (problem) return { ok: false, reason: problem };
  const hullSpeed = /** @type {HullSpeed} */ (
    hullSpeedOf(figures.lengthWaterlineMm)
  );
  const speeds =
    options.speedsMs ??
    Array.from(
      { length: 31 },
      (_, index) => (index / 20) * hullSpeed.metresPerSecond,
    );
  if (
    speeds.length === 0 ||
    !speeds.every((speed) => Number.isFinite(speed) && speed >= 0)
  ) {
    return {
      ok: false,
      reason:
        "Speeds must be zero or more, in m/s, and at least one is needed.",
    };
  }
  const points = speeds.map((speedMs) => resistanceAt({ ...figures, speedMs }));
  /** @type {string[]} */
  const warnings = [];
  const fastest = points.reduce(
    (best, point) => (point.speedMs > best.speedMs ? point : best),
    points[0],
  );
  if (fastest.speedMs > 0 && fastest.reynolds < ROUGH_BELOW_REYNOLDS) {
    warnings.push(
      `Model scale: the Reynolds number stays below ${ROUGH_BELOW_REYNOLDS.toExponential(0)} ` +
        `(${fastest.reynolds.toExponential(1)} at the fastest speed), where flow can stay laminar and the ITTC 1957 ` +
        "friction line is rough; real friction may read lower.",
    );
  }
  if (fastest.speedOverHullSpeed > 1) {
    warnings.push(
      `Past hull speed (${hullSpeed.knots.toFixed(2)} knots) a displacement hull mostly makes waves; ` +
        (fastest.speedOverHullSpeed > WAVE_MODEL_LIMIT
          ? `above ${WAVE_MODEL_LIMIT} × hull speed the wave figure is an extrapolation, and a planing hull is a different regime.`
          : "the wave figure is a rough fit."),
    );
  }
  return { ok: true, hullSpeed, points, warnings };
}

// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cited material table for FDM parts (`TODO/FIND-core-136`), read by `./materials.js`.
 * Every figure is a {@link Figure}: a value, a range, and the source it came from, with the URL
 * and the date it was retrieved. None is from memory. The full sourcing, the rule for each value
 * and what was left out are in `docs/decisions/3d-print-analysis.md`, "Material figures".
 *
 * ## How each figure was made
 *
 * - **Datasheet figures** (strength, modulus, elongation, heat deflection, density): printed
 *   specimens from three manufacturers' technical datasheets. The value is the median of the
 *   sheets' means; the range runs from the lowest (mean − standard deviation) to the highest
 *   (mean + standard deviation) across the sheets (a sheet that gives no deviation contributes its mean). The sheets use different
 *   standards and print settings, and each says its figures are not design values; the spread is
 *   the point.
 * - **Across-layer factors**: the across-layer (Z, upright) figure over the in-plane one, from
 *   published papers and datasheets that print a true Z specimen. Value: the median of the cited
 *   ratios; range: the lowest and highest. An in-house "interlayer adhesion" test (Prusament) and
 *   on-edge ("Vertical xz") bars are not across-layer tensile results and are left out.
 * - **Not yet measured on our printer.** The across-layer ranges below are literature only. `TODO/FIND-testing-076`
 *   made printable coupons and a break procedure (`bench/fixtures/analysis-coupons.md`) and the script that turns break
 *   loads into strengths (`bench/coupon-strength.mjs`); the owner's measurements are pending, so the ranges are unchanged.
 * - **Creep and fatigue knock-downs**: a fraction of the short-term strength, from papers. Where
 *   a figure is extrapolated, or borrowed from another plastic for want of data, its `source` says so.
 *
 * Only data is cited, never copied wholesale: each row takes a handful of numbers from each source.
 * Materials with no sourced creep or fatigue figure (ABS, ASA, TPU, PA) are not in the table.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/materialData
 */

/**
 * A figure with its range and source.
 *
 * @typedef {object} Figure
 * @property {number} value
 * @property {number} min
 * @property {number} max
 * @property {string} source Where it came from: document, URL, retrieval date, and how it was derived.
 */

/**
 * One material.
 *
 * @typedef {object} MaterialRow
 * @property {string} id Lower case, the key in {@link MATERIALS}.
 * @property {string} name As a person writes it.
 * @property {Figure} tensileStrengthMpa In the layer plane (along the beads), printed, solid, MPa.
 * @property {Figure} modulusMpa Tensile (Young's) modulus in the layer plane, printed, MPa.
 * @property {Figure} acrossLayerStrengthFactor Across-layer strength over in-plane, in (0, 1].
 * @property {Figure} acrossLayerModulusFactor Across-layer modulus over in-plane, in (0, 1].
 * @property {Figure} elongationAtBreakPct In the layer plane, %.
 * @property {Figure} heatDeflectionC Heat-deflection temperature at 0.45 MPa (ISO 75 B), °C: the softening point used here.
 * @property {Figure} densityGPerCm3 g/cm³.
 * @property {Figure} creepFactor Fraction of the short-term strength a load held for months may reach.
 * @property {Figure} fatigueFactor Fraction of the short-term strength a cyclic peak stress may reach for ~10⁶–10⁷ cycles.
 * @property {CreepData} [creep] Creep rupture points, where the record cites them (PLA only).
 * @property {FatigueData} [fatigue] S-N data, where the record cites it.
 * @property {string} source Every document the row cites.
 */

/**
 * Tensile creep rupture points of one material at one temperature (`TODO/FIND-core-144`), read by
 * `./life/creep.js`. The record cites no creep strain against time, so there is no sag data.
 *
 * @typedef {object} CreepData
 * @property {number} temperatureC The temperature of the tests, °C.
 * @property {ReadonlyArray<Readonly<{ stressMpa: number, hours: number }>>} rupture Stress held and the time to rupture, MPa and hours.
 * @property {string} source
 */

/**
 * S-N data of one material (`TODO/FIND-core-144`), read by `./life/fatigue.js`. Every point is a
 * peak stress as a fraction of the short-term tensile strength at a cycle count, for a stress
 * ratio R = minimum / maximum stress.
 *
 * @typedef {object} FatigueData
 * @property {number} stressRatio The R the points were measured at (assumed 0 where the source does not state it).
 * @property {ReadonlyArray<Readonly<{ cycles: number, fractionOfStrength: number, kind: string }>>} points
 * @property {Readonly<{ fractionOfStrength: number, cyclesMin: number, cyclesMax: number }>} [scatter] Measured spread of life at one stress.
 * @property {number} [measuredUpToCycles] The longest life measured; beyond it a life is extrapolated.
 * @property {string} source
 */

const RETRIEVED = 'retrieved 2026-12-22'

// Manufacturer datasheets (printed specimens).
const PRUSAMENT_PLA =
  `Prusament PLA technical datasheet v1.1 (27-07-2022), Prusa Polymers, https://www.prusa3d.com/file/808277/prusament-pla-technical-data-sheet.pdf, ${RETRIEVED}`
const POLYLITE_PLA = `Polymaker PolyLite PLA TDS V5.4, https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_PLA_TDS_EN_V5.4.pdf, ${RETRIEVED}`
const ULTIMAKER_PLA = `UltiMaker PLA TDS v2.00 (2022-04-20), https://um-support-files.ultimaker.com/materials/2.85mm/tds/PLA/Ultimaker-PLA-TDS-v5.00.pdf, ${RETRIEVED}`
const BAMBU_PLA = `Bambu Lab PLA Basic TDS V2.0 (annealed specimens), https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PLA_Basic_Technical_Data_Sheet.pdf, ${RETRIEVED}`
const PRUSAMENT_PETG =
  `Prusament PETG technical datasheet v1.1 (16-02-2022), Prusa Polymers, https://prusament.com/wp-content/uploads/2022/10/PETG_Prusament_TDS_2021_10_EN.pdf, ${RETRIEVED}`
const POLYLITE_PETG = `Polymaker PolyLite PETG TDS V5.4, https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_PETG_TDS_EN_V5.4.pdf, ${RETRIEVED}`
const ULTIMAKER_PETG = `UltiMaker PETG TDS v1.00 (2022-04-29), https://um-support-files.ultimaker.com/materials/2.85mm/tds/PETG/Ultimaker-PETG-TDS-v1.00.pdf, ${RETRIEVED}`
const BAMBU_PETG = `Bambu Lab PETG Basic TDS V2.0, https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PETG_Basic_Technical_Data_Sheet.pdf, ${RETRIEVED}`
const BAMBU_PETG_HF = `Bambu Lab PETG HF TDS V1.0, https://cdn.shopify.com/s/files/1/0584/7236/6216/files/Bambu_PETG_HF_Technical_Data_Sheet.pdf, ${RETRIEVED}`

// Papers.
const LAURETO_2018 =
  `Laureto & Pearce 2018, Polymer Testing 68:294–301, doi:10.1016/j.polymertesting.2018.04.029 (vertical Type IV UTS "47.9% less" than horizontal, ~47 printers), https://acris.aalto.fi/ws/portalfiles/portal/21399702/ELEC_Laureto_et_al_Anisotropic_Mechanical_Polymer_testing.pdf, ${RETRIEVED}`
const HANON_2021 =
  `Hanon, Marczis & Zsidai 2021, Period. Polytech. Mech. Eng. 65(1):38–46, doi:10.3311/PPme.13683 (PLA X 56.5, Z 35.6 MPa), https://pp.bme.hu/me/article/download/13683/8951, ${RETRIEVED}`
const SCHULZE_2026 =
  `Schulze, Goutier & Vietor 2026, Polymers 18(23):2949, doi:10.3390/polym18232949 (PLA 90° 51.49, Z 44.51 MPa; PETG 0° 48.70, Z 24.40 MPa), https://pmc.ncbi.nlm.nih.gov/articles/PMC13861602, ${RETRIEVED}`
const MOLINA_2018 =
  `Molina, Pender, Moro & Piovan 2018, Matéria (Rio J.) 23(2) e-12076, doi:10.1590/S1517-707620180002.0412, Table 1: PLA tensile creep rupture at 303 K, 10 MPa 723.16 h, 20 MPa 52.84 h, 30 MPa 1.11 h, https://www.scielo.br/j/rmat/a/k7YbRX5pcCNTvLYVJyPnMFt/, ${RETRIEVED}`
const STANKEVICS_2025 =
  `Stankevics et al. 2025, Polymers 17(15):2075, doi:10.3390/polym17152075 (printed PETG creep, ≤ 20 h; below 50 % of strength ≤ 1 % added strain in 5 h), https://pmc.ncbi.nlm.nih.gov/articles/PMC12349189, ${RETRIEVED}`
const EZEH_2018 =
  `Ezeh & Susmel 2018, Procedia Struct. Integr. 9:29–36, doi:10.1016/j.prostr.2018.06.007 (σMAX,99% = 0.09·UTS at 2·10⁶), https://eprints.whiterose.ac.uk/133457/1/1-s2.0-S2452321618300076-main.pdf, ${RETRIEVED}`
const EZEH_2019 =
  `Ezeh & Susmel 2019, Int. J. Fatigue 126:319–326, doi:10.1016/j.ijfatigue.2019.05.014 (design curve σMAX = 0.1·σUTS at 2·10⁶; Table 1 median at 0° raster, R = 0: σA 6.1 MPa, UTS 42.6 MPa), https://eprints.whiterose.ac.uk/146276/1/3D-printed%20PLA_plain%20Fatigue_IJFatigue.pdf, ${RETRIEVED}`
const MARTINS_2024 =
  `Martins et al. 2024, Polymers 16(13):1868, doi:10.3390/polym16131868 (PETG S-N at R = 0.2, Table 2: 30 % UTS 79,271–193,323 cycles), https://pmc.ncbi.nlm.nih.gov/articles/PMC11243948/, ${RETRIEVED}`

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @param {string} source
 * @returns {Readonly<Figure>}
 */
function f(value, min, max, source) {
  return Object.freeze({ value, min, max, source })
}

/**
 * @param {MaterialRow} row
 * @returns {Readonly<MaterialRow>}
 */
function row(row) {
  return Object.freeze(row)
}

/** @type {Readonly<Record<string, Readonly<MaterialRow>>>} */
export const MATERIALS = Object.freeze({
  pla: row({
    id: 'pla',
    name: 'PLA',
    tensileStrengthMpa: f(
      52.3,
      48,
      54,
      `In-plane printed tensile strength: Prusament 51 ± 3 (yield, horizontal), PolyLite 52.3 ± 0.3 (X-Y), UltiMaker 52.5 ± 0.9 (yield, XY); median of means, min = 51 − 3, max = 51 + 3. ${PRUSAMENT_PLA}; ${POLYLITE_PLA}; ${ULTIMAKER_PLA}`,
    ),
    modulusMpa: f(
      3250,
      2200,
      3491.7,
      `In-plane printed tensile modulus: Prusament 2300 ± 100, PolyLite 3426.9 ± 64.8, UltiMaker 3250 ± 119; median of means, min = 2300 − 100, max = 3426.9 + 64.8. ${PRUSAMENT_PLA}; ${POLYLITE_PLA}; ${ULTIMAKER_PLA}`,
    ),
    acrossLayerStrengthFactor: f(
      0.7,
      0.52,
      0.9,
      `Z over in-plane strength: Laureto 0.52, Hanon 0.630, UltiMaker 33.1/52.5 = 0.630, PolyLite 40.5/52.3 = 0.774, Schulze 44.51/51.49 = 0.864, Bambu 35/39 = 0.897; median 0.70 (rounded), range lowest–highest (0.90 rounded). Not yet checked against printed coupons (TODO/testing-076, owner measurements pending). Not yet checked against printed coupons (TODO/testing-076, owner measurements pending). ${LAURETO_2018}; ${HANON_2021}; ${SCHULZE_2026}; ${ULTIMAKER_PLA}; ${POLYLITE_PLA}; ${BAMBU_PLA}`,
    ),
    acrossLayerModulusFactor: f(
      0.894,
      0.806,
      0.945,
      `Z over in-plane modulus: PolyLite 3064.9/3426.9 = 0.894, UltiMaker 3071/3250 = 0.945, Bambu 2160/2680 = 0.806; median, range lowest–highest. ${POLYLITE_PLA}; ${ULTIMAKER_PLA}; ${BAMBU_PLA}`,
    ),
    elongationAtBreakPct: f(
      7.05,
      5.7,
      9,
      `In-plane elongation at break: PolyLite 6.3 ± 0.6 (X-Y), UltiMaker 7.8 ± 1.2 (XY); Prusament gives only elongation at yield. ${POLYLITE_PLA}; ${ULTIMAKER_PLA}`,
    ),
    heatDeflectionC: f(
      58.8,
      55,
      60,
      `HDT at 0.45 MPa (ISO 75): Prusament 55, PolyLite 60, UltiMaker 58.8 ± 0.4 (0.455 MPa, printed); median, range lowest–highest. ${PRUSAMENT_PLA}; ${POLYLITE_PLA}; ${ULTIMAKER_PLA}`,
    ),
    densityGPerCm3: f(
      1.24,
      1.17,
      1.24,
      `Density: Prusament 1.24, PolyLite 1.17, UltiMaker 1.24 (specific gravity). ${PRUSAMENT_PLA}; ${POLYLITE_PLA}; ${ULTIMAKER_PLA}`,
    ),
    creepFactor: f(
      0.143,
      0.119,
      0.191,
      `Creep rupture of printed PLA at 30 °C: 10 MPa survived 723.16 h (≈ 1 month), so max = 10/52.3 = 0.191. Rupture time ∝ σ^−3.77 fitted here to the 10 and 20 MPa points and extrapolated: 7.46 MPa for 3 months (value, 0.143), 6.21 MPa for 6 months (min, 0.119). Ratios to this table's 52.3 MPa; the paper reports no strength of its own. ${MOLINA_2018}`,
    ),
    fatigueFactor: f(
      0.1,
      0.09,
      0.29,
      `Peak cyclic stress over UTS at 2·10⁶ cycles, flat printed PLA: design curve 0.1 (survival > 90 %), 0.09 at 99 % survival (min), 0.29 the highest median (0° raster, R = 0: 2 × 6.1 / 42.6) (max). ${EZEH_2019}; ${EZEH_2018}`,
    ),
    creep: Object.freeze({
      temperatureC: 30,
      rupture: Object.freeze([
        Object.freeze({ stressMpa: 30, hours: 1.11 }),
        Object.freeze({ stressMpa: 20, hours: 52.84 }),
        Object.freeze({ stressMpa: 10, hours: 723.16 }),
      ]),
      source: MOLINA_2018,
    }),
    fatigue: Object.freeze({
      // Ezeh & Susmel: the design curve gives no stress ratio; the 0.29 median is R = 0, so R = 0 is assumed for all three.
      stressRatio: 0,
      points: Object.freeze([
        Object.freeze({ cycles: 2e6, fractionOfStrength: 0.09, kind: '99 % survival' }),
        Object.freeze({ cycles: 2e6, fractionOfStrength: 0.1, kind: 'design curve, survival > 90 %' }),
        Object.freeze({ cycles: 2e6, fractionOfStrength: 0.29, kind: 'highest median, 0° raster, R = 0' }),
      ]),
      source: `${EZEH_2018}; ${EZEH_2019}`,
    }),
    source: [PRUSAMENT_PLA, POLYLITE_PLA, ULTIMAKER_PLA, BAMBU_PLA, LAURETO_2018, HANON_2021, SCHULZE_2026, MOLINA_2018, EZEH_2018, EZEH_2019].join('; '),
  }),
  petg: row({
    id: 'petg',
    name: 'PETG',
    tensileStrengthMpa: f(
      47,
      45,
      51.7,
      `In-plane printed tensile strength: Prusament 47 ± 2 (yield, horizontal), PolyLite 50.8 ± 0.9 (X-Y), UltiMaker 46.2 ± 0.8 (yield, XY); median of means, min = 47 − 2, max = 50.8 + 0.9. ${PRUSAMENT_PETG}; ${POLYLITE_PETG}; ${ULTIMAKER_PETG}`,
    ),
    modulusMpa: f(
      1939,
      1400,
      2184.9,
      `In-plane printed tensile modulus: Prusament 1500 ± 100, PolyLite 2116.8 ± 68.1, UltiMaker 1939 ± 28; median of means, min = 1500 − 100, max = 2116.8 + 68.1. ${PRUSAMENT_PETG}; ${POLYLITE_PETG}; ${ULTIMAKER_PETG}`,
    ),
    acrossLayerStrengthFactor: f(
      0.676,
      0.411,
      0.843,
      `Z over in-plane strength: UltiMaker 19.0/46.2 = 0.411 (Z scatter ± 6.4 MPa), Schulze 24.40/48.70 = 0.501, Bambu PETG HF 23/34 = 0.676, Bambu PETG Basic 39/48 = 0.813, PolyLite 42.8/50.8 = 0.843; median, range lowest–highest. Not yet checked against printed coupons (TODO/testing-076, owner measurements pending). ${SCHULZE_2026}; ${ULTIMAKER_PETG}; ${POLYLITE_PETG}; ${BAMBU_PETG}; ${BAMBU_PETG_HF}`,
    ),
    acrossLayerModulusFactor: f(
      0.867,
      0.767,
      0.897,
      `Z over in-plane modulus: Bambu Basic 1120/1460 = 0.767, Bambu HF 1540/1810 = 0.851, UltiMaker 1711/1939 = 0.882, PolyLite 1898.7/2116.8 = 0.897; median (0.867 rounded), range lowest–highest. ${POLYLITE_PETG}; ${ULTIMAKER_PETG}; ${BAMBU_PETG}; ${BAMBU_PETG_HF}`,
    ),
    elongationAtBreakPct: f(
      8,
      6.7,
      10.1,
      `In-plane elongation at break: PolyLite 8.4 ± 1.7 (X-Y), UltiMaker 7.6 ± 0.2 (XY); Prusament gives only elongation at yield. ${POLYLITE_PETG}; ${ULTIMAKER_PETG}`,
    ),
    heatDeflectionC: f(
      76.2,
      68,
      78,
      `HDT at 0.45 MPa (ISO 75): Prusament 68, PolyLite 78, UltiMaker 76.2 ± 0.8 (0.455 MPa, printed); median, range lowest–highest. ${PRUSAMENT_PETG}; ${POLYLITE_PETG}; ${ULTIMAKER_PETG}`,
    ),
    densityGPerCm3: f(
      1.27,
      1.25,
      1.27,
      `Density: Prusament 1.27, PolyLite 1.25, UltiMaker 1.27 (specific gravity). ${PRUSAMENT_PETG}; ${POLYLITE_PETG}; ${ULTIMAKER_PETG}`,
    ),
    creepFactor: f(
      0.143,
      0.119,
      0.5,
      `No tensile creep test of printed PETG longer than 20 h was found. Max 0.5: below 50 % of strength creep stayed small over 5–20 h (short-term only). Value and min are PLA's month-scale figures (Molina 2018, see the PLA row), applied in the absence of PETG data: an engineering assumption, not a PETG measurement. ${STANKEVICS_2025}; ${MOLINA_2018}`,
    ),
    fatigueFactor: f(
      0.1,
      0.09,
      0.17,
      `No printed-PETG fatigue data past ~2·10⁵ cycles was found. A Basquin fit to the R = 0.2 S-N data, extrapolated beyond it: 0.17 of UTS at 10⁶ (max), 0.09 at 10⁷ (min); value 0.1, matching PLA's design curve (Ezeh & Susmel 2019). Extrapolated, not measured. ${MARTINS_2024}; ${EZEH_2019}`,
    ),
    fatigue: Object.freeze({
      stressRatio: 0.2,
      // The Basquin fit the record quotes: 0.17 of strength at 10⁶, 0.09 at 10⁷. Extrapolated past about 2·10⁵.
      points: Object.freeze([
        Object.freeze({ cycles: 1e6, fractionOfStrength: 0.17, kind: 'Basquin fit, extrapolated' }),
        Object.freeze({ cycles: 1e7, fractionOfStrength: 0.09, kind: 'Basquin fit, extrapolated' }),
      ]),
      scatter: Object.freeze({ fractionOfStrength: 0.3, cyclesMin: 79271, cyclesMax: 193323 }),
      measuredUpToCycles: 2e5,
      source: MARTINS_2024,
    }),
    source: [PRUSAMENT_PETG, POLYLITE_PETG, ULTIMAKER_PETG, BAMBU_PETG, BAMBU_PETG_HF, SCHULZE_2026, STANKEVICS_2025, MOLINA_2018, MARTINS_2024, EZEH_2019].join('; '),
  }),
})

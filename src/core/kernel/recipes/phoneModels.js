// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The handset and case tables behind `kit.phone` (`TODO/core-057`). Pure data — no
 * imports — so a spec can assert that every row carries a source, a retrieval date and a
 * `verified | estimate` status, and so the numbers can be read without reading a recipe.
 *
 * ## What "verified" means here
 *
 * - A handset's **outer size** is `verified` when the manufacturer's own spec page
 *   publishes it (Apple's compare page, retrieved 2026-10-15). It is `estimate` when it
 *   came from a third-party database, or from a manufacturer page that could not be read
 *   on the retrieval date.
 * - A **plateau** (camera island) width, length, position and corner radius are **always**
 *   `estimate`: the drawings read here dimension no plateau width or length. They are the
 *   author's reading of product photography and must be calipered before a printed pocket is
 *   trusted.
 * - A plateau's **height** carries its own `heightStatus`. Apple's dimensional drawings
 *   (developer.apple.com, read 2026-12-13) give camera heights for every iPhone row but the
 *   SE, which has no drawing there. Every iPhone row with a drawing takes its height from it
 *   (`TODO/core-110`, `TODO/core-120`) as the distance from the back to the rear camera glass,
 *   so a pocket cut from the stand-in clears the lenses. The SE, the Android rows and the
 *   TechWeave case keep an `estimate`.
 * - A **case** margin is `estimate` except Rugged, which is the one manufacturer-published
 *   case size found (OtterBox Defender Pro for iPhone 17 Pro).
 *
 * Axes: X is the handset's width, Y its height (length), Z its depth; the plateau sits on
 * the back and protrudes toward -Z at the +Y end, exactly as the phone lies screen-up.
 *
 * @module core/kernel/recipes/phoneModels
 */

const APPLE_SOURCE = 'apple.com/iphone/compare (outer size, mm)'
const ESTIMATE_PLATEAU = 'estimate: read from product photos, not from a manufacturer drawing'
// Sheet 1 labels the 1.88 span "back plate to rear camera glass" but draws it from the plateau
// face; the 17 Pro Max sheet labels the same span "camera plateau to rear camera glass".
const APPLE_17_PRO_HEIGHT =
  'Apple iPhone 17 Pro dimensional drawing, sheet 1 (2025-09-09), read 2026-12-13: ' +
  '2.55 mm back plate to plateau face + 1.88 mm to the rear camera glass'
// The other sheets (read 2026-12-17, sheet 1) draw the camera-glass figure from the back glass,
// checked on each sheet's extension lines. The 16 Pro Max and 16 Plus sheets carry the 16 Pro's
// and 16's figures; the 16e sheet has one camera and no plateau figure, only back glass to camera glass.
/**
 * @param {string} sheet
 * @param {string} date
 * @param {string} span
 * @returns {string}
 */
const appleHeight = (sheet, date, span) =>
  `Apple ${sheet} dimensional drawing, sheet 1 (${date}), read 2026-12-17: ${span}`
const APPLE_17_PRO_MAX_HEIGHT = appleHeight(
  'iPhone 17 Pro Max',
  '2025-09-09',
  '2.55 mm back plate to plateau face + 1.88 mm camera plateau to the rear camera glass',
)
const APPLE_17_HEIGHT = appleHeight('iPhone 17', '2025-09-09', '3.45 mm back glass to camera glass')
const APPLE_AIR_HEIGHT = appleHeight('iPhone Air', '2025-09-09', '5.68 mm back glass to rear camera glass')
const APPLE_16_PRO_HEIGHT = appleHeight('iPhone 16 Pro', '2024-09-19', '4.28 mm back glass to rear camera glass')
const APPLE_16_PRO_MAX_HEIGHT = appleHeight(
  'iPhone 16 Pro Max',
  '2024-09-19',
  '4.28 mm back glass to rear camera glass (the sheet carries the 16 Pro figure)',
)
const APPLE_16_HEIGHT = appleHeight('iPhone 16', '2024-09-19', '3.48 mm back glass to camera glass')
const APPLE_16_PLUS_HEIGHT = appleHeight(
  'iPhone 16 Plus',
  '2024-09-19',
  '3.48 mm back glass to camera glass (the sheet carries the 16 figure)',
)
const APPLE_16E_HEIGHT = appleHeight(
  'iPhone 16e',
  '2025-03-17',
  '1.68 mm back glass to camera glass (single camera, no plateau figure)',
)
const RETRIEVED = '2026-10-15'

/**
 * One raised feature on the back of a handset.
 *
 * @typedef {object} PhonePlateau
 * @property {string} name Part name — `plateau` for the principal one, then `plateau2`, or
 *   what it is where the table knows (`cameraBar`, `lensRing`).
 * @property {number} widthMm X extent.
 * @property {number} lengthMm Y extent.
 * @property {number} heightMm How far it protrudes below the back.
 * @property {number} cornerRadiusMm
 * @property {number} xMm Centre's X offset from the handset's centre line (negative = -X).
 * @property {number} fromTopMm Gap between the +Y edge of the handset and the +Y edge of the plateau.
 * @property {'verified' | 'estimate'} status Status of the width, length, radius and position.
 * @property {string} source
 * @property {'verified' | 'estimate'} heightStatus Status of `heightMm` alone.
 * @property {string} heightSource
 */

/**
 * @typedef {object} PhoneModel
 * @property {string} id Stable key, written to a record's `model` param.
 * @property {string} label Human name for the dropdown and the group name.
 * @property {number} heightMm Y.
 * @property {number} widthMm X.
 * @property {number} depthMm Z, **excluding** the plateau.
 * @property {number} cornerRadiusMm Back corner radius (estimate).
 * @property {'verified' | 'estimate'} status Status of the outer size.
 * @property {string} source Where the outer size came from.
 * @property {string} retrieved ISO date the source was read.
 * @property {readonly PhonePlateau[]} plateaus
 */

/**
 * @param {string} name
 * @param {number} widthMm
 * @param {number} lengthMm
 * @param {number} heightMm
 * @param {number} cornerRadiusMm
 * @param {number} xMm
 * @param {number} fromTopMm
 * @param {string} [drawnHeightSource] Set when `heightMm` comes from a manufacturer drawing.
 * @returns {PhonePlateau}
 */
function plateau(name, widthMm, lengthMm, heightMm, cornerRadiusMm, xMm, fromTopMm, drawnHeightSource) {
  return Object.freeze({
    name,
    widthMm,
    lengthMm,
    heightMm,
    cornerRadiusMm,
    xMm,
    fromTopMm,
    status: /** @type {const} */ ('estimate'),
    source: ESTIMATE_PLATEAU,
    heightStatus: drawnHeightSource ? /** @type {const} */ ('verified') : /** @type {const} */ ('estimate'),
    heightSource: drawnHeightSource ?? ESTIMATE_PLATEAU,
  })
}

/**
 * @param {string} id
 * @param {string} label
 * @param {[number, number, number]} size `[height Y, width X, depth Z]`
 * @param {number} cornerRadiusMm
 * @param {PhonePlateau} principal
 * @param {{ status?: 'verified' | 'estimate', source?: string }} [origin]
 * @returns {PhoneModel}
 */
function apple(id, label, size, cornerRadiusMm, principal, origin = {}) {
  return Object.freeze({
    id,
    label,
    heightMm: size[0],
    widthMm: size[1],
    depthMm: size[2],
    cornerRadiusMm,
    status: origin.status ?? 'verified',
    source: origin.source ?? APPLE_SOURCE,
    retrieved: RETRIEVED,
    plateaus: Object.freeze([principal]),
  })
}

/**
 * Android rows: Samsung's and Google's own spec pages could not be read on the retrieval
 * date (the fetch returned a truncated page), so every figure is third-party and an
 * `estimate`. The Galaxy S25 / S25+ and the Pixel 10 were not found and are left out
 * rather than guessed.
 *
 * @param {string} id
 * @param {string} label
 * @param {[number, number, number]} size
 * @param {number} cornerRadiusMm
 * @param {PhonePlateau} principal
 * @param {string} source
 * @returns {PhoneModel}
 */
function android(id, label, size, cornerRadiusMm, principal, source) {
  return apple(id, label, size, cornerRadiusMm, principal, { status: 'estimate', source })
}

/**
 * The handsets, in dropdown order: the current iPhone line-up, then the SE, then Android.
 *
 * @type {readonly PhoneModel[]}
 */
export const PHONE_MODELS = Object.freeze([
  apple('iphone-17-pro', 'iPhone 17 Pro', [150.0, 71.9, 8.75], 9.45, plateau('plateau', 71.9, 44, 4.43, 10, 0, 0, APPLE_17_PRO_HEIGHT)),
  apple('iphone-17-pro-max', 'iPhone 17 Pro Max', [163.4, 78.0, 8.75], 10, plateau('plateau', 78.0, 47, 4.43, 10, 0, 0, APPLE_17_PRO_MAX_HEIGHT)),
  apple('iphone-17', 'iPhone 17', [149.6, 71.5, 7.95], 9.5, plateau('plateau', 71.5, 24, 3.45, 8, 0, 0, APPLE_17_HEIGHT)),
  apple('iphone-air', 'iPhone Air', [156.2, 74.7, 5.64], 9.5, plateau('plateau', 74.7, 24, 5.68, 8, 0, 0, APPLE_AIR_HEIGHT)),
  apple('iphone-16-pro', 'iPhone 16 Pro', [149.6, 71.5, 8.25], 9.5, plateau('plateau', 37, 37, 4.28, 9, -14.25, 3, APPLE_16_PRO_HEIGHT)),
  apple('iphone-16-pro-max', 'iPhone 16 Pro Max', [163.0, 77.6, 8.25], 10, plateau('plateau', 37, 37, 4.28, 9, -17.3, 3, APPLE_16_PRO_MAX_HEIGHT)),
  apple('iphone-16', 'iPhone 16', [147.6, 71.6, 7.8], 9.5, plateau('plateau', 22, 38, 3.48, 8, -21.8, 3, APPLE_16_HEIGHT)),
  apple('iphone-16-plus', 'iPhone 16 Plus', [160.9, 77.8, 7.8], 10, plateau('plateau', 22, 38, 3.48, 8, -24.9, 3, APPLE_16_PLUS_HEIGHT)),
  apple('iphone-16e', 'iPhone 16e', [146.7, 71.5, 7.8], 9.5, plateau('plateau', 14, 14, 1.68, 5, -25.75, 3, APPLE_16E_HEIGHT)),
  apple('iphone-se-3', 'iPhone SE (3rd gen)', [138.4, 67.3, 7.3], 8, plateau('plateau', 12, 12, 1.5, 4, -24.65, 3)),
  android(
    'galaxy-s25-ultra',
    'Galaxy S25 Ultra',
    [162.8, 77.6, 8.2],
    8,
    plateau('plateau', 20, 55, 1.5, 6, -24.8, 4),
    'gsmarena.com (third party); samsung.com page read but truncated, confirms only 8.2 mm depth'
  ),
  android(
    'pixel-10-pro',
    'Pixel 10 Pro',
    [152.8, 72.0, 8.6],
    9,
    plateau('plateau', 72.0, 28, 3, 8, 0, 30),
    'third-party comparison sites (one lists 8.5 mm depth); store.google.com page not readable'
  ),
  android(
    'pixel-10-pro-xl',
    'Pixel 10 Pro XL',
    [162.8, 76.6, 8.5],
    9,
    plateau('plateau', 76.6, 28, 3, 8, 0, 32),
    'one third-party source; store.google.com page not readable'
  ),
])

/**
 * @typedef {object} PhoneCase
 * @property {string} label
 * @property {number} addWidthMm Total added to X (both sides).
 * @property {number} addLengthMm Total added to Y.
 * @property {number} addDepthMm Added to Z, front to back.
 * @property {'verified' | 'estimate'} status
 * @property {string} source
 * @property {string} retrieved
 */

/**
 * @param {string} label
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {'verified' | 'estimate'} status
 * @param {string} source
 * @returns {PhoneCase}
 */
function caseOf(label, x, y, z, status, source) {
  return Object.freeze({
    label,
    addWidthMm: x,
    addLengthMm: y,
    addDepthMm: z,
    status,
    source,
    retrieved: RETRIEVED,
  })
}

/**
 * Case presets, keyed by the id written to a record's `case` param.
 *
 * @type {Readonly<Record<string, PhoneCase>>}
 */
export const PHONE_CASES = Object.freeze({
  none: caseOf('None', 0, 0, 0, 'verified', 'the bare handset'),
  slim: caseOf('Slim', 3, 3, 1.5, 'estimate', 'estimate: ~1.5 mm per side; typical thin silicone or clear case'),
  protective: caseOf('Protective', 6, 6, 3, 'estimate', 'estimate: ~3 mm per side; typical dual-layer case'),
  rugged: caseOf(
    'Rugged',
    12.75,
    11.75,
    7.98,
    'verified',
    "OtterBox Defender Pro for iPhone 17 Pro, OtterBox's listing: 161.75 x 84.65 x 16.73 mm over 150.0 x 71.9 x 8.75"
  ),
  techweave: caseOf(
    'TechWeave',
    5.1,
    7,
    0.25,
    'estimate',
    'estimate: the original default (77 x 157 x 9 mm over an iPhone 17 Pro), kept at the user\'s request'
  ),
  custom: caseOf('Custom', 0, 0, 0, 'estimate', 'the three enlarge fields only: your own caliper readings'),
})

/** The model a new Library placement starts on, and the one a record with no `model` means. */
export const DEFAULT_PHONE_MODEL = 'iphone-17-pro'

/** The case a new Library placement starts on. */
export const DEFAULT_PHONE_CASE = 'slim'

/**
 * The case a record that names a model but no case behaves as, and the one the pre-core-057
 * Library implied: the original TechWeave estimate.
 */
export const LEGACY_PHONE_CASE = 'techweave'

/**
 * TechWeave's fixed numbers on the iPhone 17 Pro it was measured for — exactly the geometry
 * the first `kit.phone` shipped: corner radius 12, plateau 74 x 46 x 4 mm, radius 10, flush
 * with the +Y edge.
 */
export const TECHWEAVE_IPHONE_17_PRO = Object.freeze({
  cornerRadiusMm: 12,
  plateau: Object.freeze({ widthMm: 74, lengthMm: 46, heightMm: 4, cornerRadiusMm: 10, xMm: 0, fromTopMm: 0 }),
})

/**
 * @param {string} id
 * @param {readonly PhoneModel[]} [models]
 * @returns {PhoneModel | undefined}
 */
export function phoneModelById(id, models = PHONE_MODELS) {
  return models.find((row) => row.id === id)
}

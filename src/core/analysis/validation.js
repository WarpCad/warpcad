// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The validation corpus's runner (`TODO/FIND-testing-075`): which analysis modules have reference
 * cases, what a well-formed case is, and how one is run and judged. The cases themselves are data
 * in `__fixtures__/validation/*.json`; `validation.spec.js` and `bench/analysis-validation.mjs`
 * read them and hand them here. `docs/decisions/3d-print-analysis.md`, Validation.
 *
 * A case names a module and one of its functions, the inputs grouped as `geometry`, `loads`,
 * `material` and `conditions` (each key a parameter name, with its unit in the name), the output
 * to read (a dotted path into the return value), the expected value worked by hand from a closed
 * form or a published figure, a tolerance, and its source. A `geometry.section` (a rectangle or a
 * circle) is resolved through the section helpers into `secondMomentMm4`, `extremeFibreMm` and
 * `areaMm2`, so a case gives the shape rather than numbers derived from it.
 *
 * Framework-free and DOM-free, with no I/O (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/validation
 */

/** The default tolerance, 0.1 % of the expected value; anything looser must say why. */
export const DEFAULT_RELATIVE_TOLERANCE = 0.001

/**
 * @typedef {object} ValidationModule
 * @property {string} id The id a case's `module` names: the entry's path under `src/core/analysis/`, without `.js`.
 * @property {string} entry The entry file, relative to `src/core/analysis/`. The module counts as built when it exists.
 * @property {string} task The TODO that builds it.
 * @property {1 | 2 | 3} phase The decision record's phase.
 * @property {string} notBuilt Why its cases are skipped while the entry does not exist, naming the task.
 */

/**
 * Every analysis module the corpus covers. One that exists must have a case; one that does not
 * is skipped with its reason, so the corpus starts failing the day it lands without one.
 *
 * @type {readonly ValidationModule[]}
 */
export const VALIDATION_MODULES = Object.freeze([
  ...['beam', 'buckling', 'pressure', 'snapFit', 'gearTooth', 'stressConcentration', 'vibration'].map((name) => ({
    id: `formulas/${name}`,
    entry: `formulas/${name}.js`,
    task: 'core-137',
    phase: /** @type {const} */ (1),
    notBuilt: `core-137 (the hand formulas) should provide src/core/analysis/formulas/${name}.js, and it is missing.`,
  })),
  {
    id: 'frame/solve',
    entry: 'frame/solve.js',
    task: 'core-138',
    phase: 1,
    notBuilt:
      'core-138 (the frame solver) is not built: src/core/analysis/frame/solve.js does not exist. Its textbook cases ' +
      '(cantilever, simply supported beam, propped cantilever, two-bar truss, portal frame under side load, 3D tripod) ' +
      'are written with it, in its input shape.',
  },
  {
    id: 'fem/solveStatic',
    entry: 'fem/solveStatic.js',
    task: 'core-141',
    phase: 2,
    notBuilt:
      'core-141 (linear static FEM) is not built: src/core/analysis/fem/solveStatic.js does not exist. Its Phase 2 cases ' +
      '(a cantilever and a plate with a hole against theory, a published linear-elastic benchmark once its terms are ' +
      'checked) are added when it is.',
  },
  {
    id: 'fem/solveThermal',
    entry: 'fem/solveThermal.js',
    task: 'core-145',
    phase: 2,
    notBuilt:
      'core-145 (steady heat conduction) is not built: src/core/analysis/fem/solveThermal.js does not exist. Its Phase 2 cases ' +
      '(a bar between two temperatures and a fin against the closed forms) are added when it is.',
  },
  {
    id: 'fem/solveModal',
    entry: 'fem/solveModal.js',
    task: 'core-142',
    phase: 2,
    notBuilt:
      'core-142 (the modal solver) is not built: src/core/analysis/fem/solveModal.js does not exist. Its Phase 2 cases ' +
      '(a published free-vibration benchmark once its terms are checked) are added when it is.',
  },
  {
    id: 'aero/vlm',
    entry: 'aero/vlm.js',
    task: 'core-146',
    phase: 3,
    notBuilt:
      'core-146 (the vortex-lattice wing solver) is not built: src/core/analysis/aero/vlm.js does not exist. Its cases ' +
      '(flat rectangular wings against Tuck’s lifting-surface solution, an elliptic wing against lifting-line theory) are in aero.json.',
  },
  {
    id: 'aero/loads',
    entry: 'aero/loads.js',
    task: 'core-146',
    phase: 3,
    notBuilt:
      'core-146 (wing loads at a load factor) is not built: src/core/analysis/aero/loads.js does not exist. Its case ' +
      '(the decision record’s 1 kg, 4 g wing spar, about 4.2 N·m at the root) is in aero.json.',
  },
])

/**
 * @typedef {object} Tolerance Exactly one of the two.
 * @property {number} [relative] A fraction of the expected value (0.001 is 0.1 %).
 * @property {number} [absolute] In the output's own unit.
 */

/**
 * @typedef {object} PrintedFigure The figure as the source printed it, checked to the digits printed.
 * @property {number} value
 * @property {number} digits Decimal places, as `toBeCloseTo` counts them (−1 for tens).
 * @property {number} [factor] Multiplies the output into the printed unit (0.001 for N·mm to N·m).
 * @property {string} [unit]
 */

/**
 * @typedef {object} ValidationCase
 * @property {string} id
 * @property {string} module A {@link ValidationModule} id.
 * @property {string} function The exported function to call.
 * @property {string} title
 * @property {Record<string, unknown>} [geometry] May hold `section: { shape: 'rectangle' | 'circle', … }`.
 * @property {Record<string, unknown>} [loads]
 * @property {Record<string, unknown>} [material]
 * @property {Record<string, unknown>} [conditions]
 * @property {string} output A dotted path into the return value, `result.stressMPa`.
 * @property {number | 'refusal'} expected
 * @property {string} [reasonMatches] For a refusal: a pattern (case ignored) its reason must match.
 * @property {string} [reference] The closed form or table the expected value was worked from.
 * @property {PrintedFigure} [printed]
 * @property {Tolerance} [tolerance] Required unless a refusal is expected.
 * @property {string} [toleranceWhy] Required when the tolerance is looser than 0.1 %.
 * @property {string} source
 */

/**
 * @typedef {object} CaseOutcome
 * @property {string} id
 * @property {string[]} problems What is wrong with the case itself; a case with problems never passes.
 * @property {boolean} refused The function returned `ok: false`.
 * @property {string | null} reason The refusal's reason, or why the case could not be judged.
 * @property {number | null} actual
 * @property {number | null} error |actual − expected|.
 * @property {number | null} relativeError error / |expected|, `null` when expected is zero.
 * @property {number | null} allowedError The tolerance as an absolute error.
 * @property {boolean | null} printedPass The printed figure reproduced, `null` when the case has none.
 * @property {boolean} pass
 */

const INPUT_BLOCKS = /** @type {const} */ (['geometry', 'loads', 'material', 'conditions'])

/** @param {unknown} value */
const isPositiveFinite = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0

/**
 * What is wrong with one case, as sentences; empty when it is well formed.
 *
 * @param {ValidationCase} testCase
 * @returns {string[]}
 */
export function caseProblems(testCase) {
  const c = testCase
  /** @type {string[]} */
  const problems = []
  const name = typeof c?.id === 'string' && c.id ? c.id : '(a case with no id)'
  for (const key of /** @type {const} */ (['id', 'module', 'function', 'title', 'output'])) {
    if (typeof c?.[key] !== 'string' || !c[key].trim()) problems.push(`${name} has no ${key}.`)
  }
  if (typeof c?.source !== 'string' || !c.source.trim()) problems.push(`${name} has no source.`)

  /** @type {Map<string, string>} */
  const seen = new Map()
  for (const block of INPUT_BLOCKS) {
    const inputs = c?.[block]
    if (inputs === undefined) continue
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) {
      problems.push(`${name}: ${block} is not an object.`)
      continue
    }
    for (const key of Object.keys(inputs)) {
      const earlier = seen.get(key)
      if (earlier) problems.push(`${name} gives ${key} twice, in ${earlier} and ${block}.`)
      else seen.set(key, block)
    }
  }

  if (c?.expected === 'refusal') {
    if (typeof c.reasonMatches !== 'string' || !c.reasonMatches.trim()) {
      problems.push(`${name} expects a refusal but has no reasonMatches to check its reason against.`)
    }
    return problems
  }
  if (typeof c?.expected !== 'number' || !Number.isFinite(c.expected)) {
    problems.push(`${name}: the expected value must be a finite number or "refusal".`)
    return problems
  }

  const tolerance = c.tolerance
  const hasRelative = tolerance?.relative !== undefined
  const hasAbsolute = tolerance?.absolute !== undefined
  if (!tolerance || hasRelative === hasAbsolute) {
    problems.push(`${name} needs a tolerance: exactly one of relative or absolute.`)
    return problems
  }
  const amount = hasRelative ? tolerance.relative : tolerance.absolute
  if (!isPositiveFinite(amount)) {
    problems.push(`${name}: the tolerance must be a finite number greater than zero; got ${amount}.`)
    return problems
  }
  if (hasRelative && c.expected === 0) {
    problems.push(`${name}: a relative tolerance means nothing on an expected value of zero; give an absolute one.`)
    return problems
  }
  // An absolute tolerance on an expected zero has no relative scale to be loose against.
  const loose = hasRelative
    ? /** @type {number} */ (amount) > DEFAULT_RELATIVE_TOLERANCE
    : c.expected !== 0 && /** @type {number} */ (amount) > DEFAULT_RELATIVE_TOLERANCE * Math.abs(c.expected)
  if (loose && (typeof c.toleranceWhy !== 'string' || !c.toleranceWhy.trim())) {
    problems.push(`${name}: the tolerance is looser than ${DEFAULT_RELATIVE_TOLERANCE * 100} %, so toleranceWhy must say why.`)
  }
  return problems
}

/**
 * What is wrong with the corpus as a whole: every case's problems, a repeated id, a case naming
 * a module the corpus does not know, and a built module with no case.
 *
 * @param {ValidationCase[]} cases
 * @param {Set<string>} builtIds The module ids whose entry exists.
 * @param {string[]} [moduleIds] The known module ids; {@link VALIDATION_MODULES} by default.
 * @returns {string[]}
 */
export function corpusProblems(cases, builtIds, moduleIds = VALIDATION_MODULES.map((m) => m.id)) {
  /** @type {string[]} */
  const problems = []
  /** @type {Set<string>} */
  const ids = new Set()
  const known = new Set(moduleIds)
  for (const c of cases) {
    problems.push(...caseProblems(c))
    if (ids.has(c.id)) problems.push(`The case id ${c.id} is used twice (a duplicate).`)
    ids.add(c.id)
    if (!known.has(c.module)) problems.push(`${c.id} names the module ${c.module}, which the corpus does not know.`)
  }
  for (const id of moduleIds) {
    if (builtIds.has(id) && !cases.some((c) => c.module === id)) {
      problems.push(`${id} is built but has no case in the corpus.`)
    }
  }
  return problems
}

/**
 * @param {unknown} value
 * @param {string} path
 * @returns {unknown}
 */
function readPath(value, path) {
  let here = value
  for (const part of path.split('.')) {
    if (!here || typeof here !== 'object' || !(part in here)) return undefined
    here = /** @type {Record<string, unknown>} */ (here)[part]
  }
  return here
}

/**
 * @param {Partial<CaseOutcome> & { id: string }} parts
 * @returns {CaseOutcome}
 */
function outcome(parts) {
  return {
    problems: [],
    refused: false,
    reason: null,
    actual: null,
    error: null,
    relativeError: null,
    allowedError: null,
    printedPass: null,
    pass: false,
    ...parts,
  }
}

/**
 * Run one case against its module's exports and judge it. A function that answers with a promise
 * (a solver that yields while it works, `fem/solveStatic`) is judged when it settles, so the
 * outcome is then a promise too; `await` it either way.
 *
 * @param {ValidationCase} testCase
 * @param {Record<string, unknown>} moduleExports
 * @param {{ sections: Record<string, (dimensions: any) => any> }} helpers `rectangle` and `circle`
 *   section functions, each returning `{ ok, secondMomentMm4, extremeFibreMm, areaMm2 }` or a reason.
 * @returns {CaseOutcome | Promise<CaseOutcome>}
 */
export function runCase(testCase, moduleExports, { sections }) {
  const c = testCase
  const id = c.id
  const problems = caseProblems(c)
  if (problems.length) return outcome({ id, problems, reason: problems[0] })

  const fn = moduleExports[c.function]
  if (typeof fn !== 'function') return outcome({ id, reason: `${c.module} exports no function ${c.function}.` })

  /** @type {Record<string, unknown>} */
  const input = {}
  const { section, ...geometry } = /** @type {Record<string, unknown>} */ (c.geometry ?? {})
  if (section !== undefined) {
    const { shape, ...dimensions } = /** @type {Record<string, unknown>} */ (section ?? {})
    const make = sections[String(shape)]
    if (typeof make !== 'function') return outcome({ id, reason: `${id}: no section helper for the shape ${String(shape)}.` })
    const s = make(dimensions)
    if (!s?.ok) return outcome({ id, reason: `${id}: the section was refused: ${s?.reason ?? 'no reason given'}` })
    for (const key of ['secondMomentMm4', 'extremeFibreMm', 'areaMm2']) if (s[key] !== undefined) input[key] = s[key]
  }
  Object.assign(input, geometry, c.material, c.loads, c.conditions)

  const answer = fn(input)
  if (answer && typeof answer === 'object' && typeof answer.then === 'function') {
    return Promise.resolve(answer).then((returned) => judge(c, returned))
  }
  return judge(c, answer)
}

/**
 * Judge one case's answer.
 *
 * @param {ValidationCase} c
 * @param {any} returned What the case's function returned.
 * @returns {CaseOutcome}
 */
function judge(c, returned) {
  const id = c.id
  const refused = Boolean(returned && typeof returned === 'object' && returned.ok === false)
  const refusalReason = refused ? String(returned.reason ?? '') : null

  if (c.expected === 'refusal') {
    if (!refused) {
      const actual = readPath(returned, c.output)
      return outcome({ id, actual: typeof actual === 'number' ? actual : null, reason: `${id} expected a refusal, and got an answer.` })
    }
    const matches = new RegExp(/** @type {string} */ (c.reasonMatches), 'i').test(/** @type {string} */ (refusalReason))
    return outcome({ id, refused, reason: refusalReason, pass: matches })
  }
  if (refused) return outcome({ id, refused, reason: refusalReason })

  const actual = readPath(returned, c.output)
  if (typeof actual !== 'number') return outcome({ id, reason: `${id}: the output ${c.output} is not in the result.` })
  if (!Number.isFinite(actual)) return outcome({ id, actual, reason: `${id}: the output ${c.output} is ${actual}.` })

  const expected = c.expected
  const tolerance = /** @type {Tolerance} */ (c.tolerance)
  const error = Math.abs(actual - expected)
  const relativeError = expected === 0 ? null : error / Math.abs(expected)
  const allowedError =
    tolerance.relative !== undefined ? tolerance.relative * Math.abs(expected) : /** @type {number} */ (tolerance.absolute)
  const printedPass = c.printed
    ? Math.abs(actual * (c.printed.factor ?? 1) - c.printed.value) < 10 ** -c.printed.digits / 2
    : null
  return outcome({
    id,
    actual,
    error,
    relativeError,
    allowedError,
    printedPass,
    pass: error <= allowedError && printedPass !== false,
  })
}

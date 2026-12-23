// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_RELATIVE_TOLERANCE, VALIDATION_MODULES, caseProblems, corpusProblems, runCase } from './validation.js'

/**
 * The validation corpus (`TODO/FIND-testing-075`): every reference case in
 * `__fixtures__/validation/*.json` run against whichever analysis module it names. A module not
 * built yet is skipped with its reason; a built module with no case, a case with no `source`, a
 * case with no tolerance, a tolerance looser than 0.1 % with no reason, and a result outside its
 * tolerance all fail. `docs/decisions/3d-print-analysis.md`, Validation.
 *
 * Plain Node: the fixtures are read with `node:fs` here (and in `bench/analysis-validation.mjs`),
 * so `validation.js` itself stays framework-free and has no I/O.
 */

// fem-cantilever-default-mesh solves about 95,000 unknowns: 5 s on an idle laptop, more under a full run.
vi.setConfig({ testTimeout: 60_000 })

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURES = join(HERE, '__fixtures__', 'validation')

/** @typedef {import('./validation.js').ValidationCase} ValidationCase */

/** @returns {{ file: string, cases: ValidationCase[] }[]} */
function readFixtures() {
  return readdirSync(FIXTURES)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((file) => {
      const parsed = JSON.parse(readFileSync(join(FIXTURES, file), 'utf8'))
      return { file, cases: Array.isArray(parsed?.cases) ? parsed.cases : [] }
    })
}

const FILES = readFixtures()
const CASES = FILES.flatMap(({ cases }) => cases)
const BUILT = new Set(VALIDATION_MODULES.filter((m) => existsSync(join(HERE, m.entry))).map((m) => m.id))

/** @param {string} entry */
const load = (entry) => import(pathToFileURL(join(HERE, entry)).href)

/** The section helpers a case's `geometry.section` is resolved through. */
async function sectionHelpers() {
  const beam = await load('formulas/beam.js')
  return { rectangle: beam.rectangularSection, circle: beam.circularSection }
}

describe('the corpus is well formed', () => {
  it('has fixture files, each with cases', () => {
    expect(FILES.length).toBeGreaterThan(0)
    for (const { file, cases } of FILES) expect(cases.length, `${file} has no cases`).toBeGreaterThan(0)
  })

  it('every case has a source, a tolerance (a looser one says why), and names a known module; every built module has a case', () => {
    expect(corpusProblems(CASES, BUILT)).toEqual([])
  })

  it('lists the modules not built yet with a reason that names their task', () => {
    for (const m of VALIDATION_MODULES) {
      expect(m.notBuilt, m.id).toMatch(new RegExp(m.task))
    }
    // Phase 2 is registered now so the corpus fails the day either solver lands without a case.
    expect(VALIDATION_MODULES.map((m) => m.task)).toEqual(expect.arrayContaining(['core-138', 'core-141', 'core-142']))
  })
})

for (const m of VALIDATION_MODULES) {
  describe(`${m.id} (${m.task})`, () => {
    if (!BUILT.has(m.id)) {
      it.skip(`skipped: ${m.notBuilt}`, () => {})
      return
    }
    const cases = CASES.filter((c) => c.module === m.id)

    it('has at least one reference case', () => {
      expect(cases.length).toBeGreaterThan(0)
    })

    for (const c of cases) {
      it(`${c.id}: ${c.title}`, async () => {
        const outcome = await runCase(c, await load(m.entry), { sections: await sectionHelpers() })
        expect(outcome.problems).toEqual([])
        if (c.expected === 'refusal') {
          expect(outcome.refused, `expected a refusal, got ${outcome.actual}`).toBe(true)
          expect(outcome.reason).toMatch(new RegExp(/** @type {string} */ (c.reasonMatches), 'i'))
          return
        }
        expect(outcome.reason).toBeNull()
        expect(Number.isFinite(outcome.actual)).toBe(true)
        // The case's own tolerance, stated in the fixture.
        expect(
          outcome.error,
          `${c.id}: ${outcome.actual} against ${c.expected}, error ${outcome.error} over the allowed ${outcome.allowedError}`,
        ).toBeLessThanOrEqual(/** @type {number} */ (outcome.allowedError))
        // The figure as the source printed it, to the digits it printed.
        if (c.printed) {
          expect(/** @type {number} */ (outcome.actual) * (c.printed.factor ?? 1)).toBeCloseTo(c.printed.value, c.printed.digits)
        }
        expect(outcome.pass).toBe(true)
      })
    }
  })
}

describe('the runner itself', () => {
  /** A stand-in module: one formula with the shared result shape, and one that refuses. */
  const fake = {
    /** @param {{ loadN: number, lengthMm: number, secondMomentMm4?: number }} input */
    moment: ({ loadN, lengthMm, secondMomentMm4 }) =>
      loadN > 0
        ? { ok: true, result: { momentNmm: loadN * lengthMm, inertia: secondMomentMm4 ?? null, nan: Number.NaN } }
        : { ok: false, reason: 'The load must be greater than zero.' },
  }
  /** @type {ValidationCase} */
  const good = {
    id: 'fake-moment',
    module: 'fake',
    function: 'moment',
    title: 'M = F·L',
    loads: { loadN: 10 },
    geometry: { lengthMm: 100 },
    output: 'result.momentNmm',
    expected: 1000,
    reference: 'F·L',
    tolerance: { relative: 0.001 },
    source: 'statics',
  }
  const sections = {
    /** @param {{ widthMm: number, depthMm: number }} s */
    rectangle: ({ widthMm, depthMm }) => ({ ok: true, secondMomentMm4: (widthMm * depthMm ** 3) / 12, extremeFibreMm: depthMm / 2 }),
    circle: () => ({ ok: false, reason: 'no circles here' }),
  }

  it('a value inside its tolerance passes, with the error reported', async () => {
    const o = await runCase(good, fake, { sections })
    expect(o.pass).toBe(true)
    expect(o.actual).toBeCloseTo(1000, 9)
    expect(o.error).toBeCloseTo(0, 12)
    expect(o.allowedError).toBeCloseTo(1, 12)
  })

  it('a value outside its tolerance fails and reports the numbers', async () => {
    const o = await runCase({ ...good, expected: 1002 }, fake, { sections })
    expect(o.pass).toBe(false)
    expect(o.error).toBeCloseTo(2, 9)
    expect(o.relativeError).toBeCloseTo(2 / 1002, 9)
    expect(o.allowedError).toBeCloseTo(1.002, 9)
  })

  it('an absolute tolerance works for an expected value of zero', async () => {
    const o = await runCase({ ...good, loads: { loadN: 10 }, geometry: { lengthMm: 0 }, expected: 0, tolerance: { absolute: 1e-9 } }, fake, {
      sections,
    })
    expect(o.pass).toBe(true)
    expect(o.relativeError).toBeNull()
  })

  it('a section in the geometry is resolved into the call’s inputs', async () => {
    const o = await runCase(
      { ...good, geometry: { lengthMm: 100, section: { shape: 'rectangle', widthMm: 20, depthMm: 10 } }, output: 'result.inertia', expected: (20 * 1000) / 12 },
      fake,
      { sections },
    )
    expect(o.pass).toBe(true)
  })

  it('a section the helper refuses fails with the helper’s reason', async () => {
    const o = await runCase({ ...good, geometry: { lengthMm: 100, section: { shape: 'circle', diameterMm: 0 } } }, fake, { sections })
    expect(o.pass).toBe(false)
    expect(o.reason).toMatch(/no circles/)
  })

  it('a refusal where a value was expected fails with the module’s reason', async () => {
    const o = await runCase({ ...good, loads: { loadN: 0 } }, fake, { sections })
    expect(o.pass).toBe(false)
    expect(o.refused).toBe(true)
    expect(o.reason).toMatch(/greater than zero/)
  })

  it('a value where a refusal was expected fails; a matching refusal passes', async () => {
    const refusalCase = { ...good, expected: /** @type {'refusal'} */ ('refusal'), reasonMatches: 'zero', tolerance: undefined }
    expect((await runCase(refusalCase, fake, { sections })).pass).toBe(false)
    expect((await runCase({ ...refusalCase, loads: { loadN: 0 } }, fake, { sections })).pass).toBe(true)
    expect((await runCase({ ...refusalCase, loads: { loadN: 0 }, reasonMatches: 'banana' }, fake, { sections })).pass).toBe(false)
  })

  it('a non-finite result, a missing output and a missing function fail, never pass silently', async () => {
    expect((await runCase({ ...good, output: 'result.nan' }, fake, { sections })).pass).toBe(false)
    const missing = await runCase({ ...good, output: 'result.nothing' }, fake, { sections })
    expect(missing.pass).toBe(false)
    expect(missing.reason).toMatch(/result\.nothing/)
    const noFn = await runCase({ ...good, function: 'absent' }, fake, { sections })
    expect(noFn.pass).toBe(false)
    expect(noFn.reason).toMatch(/absent/)
  })

  it('a function that answers with a promise is judged when it settles', async () => {
    const asyncFake = { moment: async (/** @type {any} */ input) => fake.moment(input) }
    const o = await runCase(good, asyncFake, { sections })
    expect(o.pass).toBe(true)
    expect(o.actual).toBeCloseTo(1000, 9)
  })

  it('caseProblems: a case with no source, an empty source, or no tolerance', () => {
    const { source: _s, ...noSource } = good
    expect(caseProblems(/** @type {any} */ (noSource)).join(' ')).toMatch(/source/)
    expect(caseProblems({ ...good, source: '  ' }).join(' ')).toMatch(/source/)
    expect(caseProblems({ ...good, tolerance: undefined }).join(' ')).toMatch(/tolerance/)
  })

  it('caseProblems: a zero, negative, non-finite or doubled tolerance', () => {
    expect(caseProblems({ ...good, tolerance: { relative: 0 } }).join(' ')).toMatch(/tolerance/)
    expect(caseProblems({ ...good, tolerance: { relative: -0.001 } }).join(' ')).toMatch(/tolerance/)
    expect(caseProblems({ ...good, tolerance: { relative: Number.NaN } }).join(' ')).toMatch(/tolerance/)
    expect(caseProblems({ ...good, tolerance: { relative: 0.001, absolute: 1 } }).join(' ')).toMatch(/tolerance/)
  })

  it('caseProblems: a relative tolerance on an expected zero, and a non-finite expected value', () => {
    expect(caseProblems({ ...good, expected: 0 }).join(' ')).toMatch(/zero/)
    expect(caseProblems({ ...good, expected: Number.POSITIVE_INFINITY }).join(' ')).toMatch(/expected/)
  })

  it(`caseProblems: a tolerance looser than ${DEFAULT_RELATIVE_TOLERANCE * 100} % must say why`, () => {
    expect(caseProblems({ ...good, tolerance: { relative: 0.01 } }).join(' ')).toMatch(/why/)
    expect(caseProblems({ ...good, tolerance: { absolute: 5 } }).join(' ')).toMatch(/why/)
    expect(caseProblems({ ...good, tolerance: { relative: 0.01 }, toleranceWhy: 'Rayleigh’s method reads high.' })).toEqual([])
    expect(caseProblems({ ...good, tolerance: { absolute: 0.5 } })).toEqual([])
  })

  it('caseProblems: a refusal case must say what its reason matches', () => {
    expect(caseProblems({ ...good, expected: 'refusal', tolerance: undefined }).join(' ')).toMatch(/reasonMatches/)
    expect(caseProblems({ ...good, expected: 'refusal', tolerance: undefined, reasonMatches: 'zero' })).toEqual([])
  })

  it('caseProblems: an input given twice across geometry, loads, material and conditions', () => {
    expect(caseProblems({ ...good, material: { lengthMm: 5 } }).join(' ')).toMatch(/lengthMm/)
  })

  it('corpusProblems: duplicate ids, an unknown module, and a built module with no case', () => {
    const problems = corpusProblems(
      [good, good, { ...good, id: 'other', module: 'nowhere' }],
      new Set(['fake', 'formulas/beam']),
      ['fake', 'formulas/beam'],
    ).join(' ')
    expect(problems).toMatch(/fake-moment.*twice|duplicate/i)
    expect(problems).toMatch(/nowhere/)
    expect(problems).toMatch(/formulas\/beam.*no case/i)
  })
})

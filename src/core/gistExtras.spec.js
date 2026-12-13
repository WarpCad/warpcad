// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/FIND-io-048`: **Include STL files** for a gist publish — the pure half. Which files a
 * person's option adds (one per body, named from the body), the quality levels it offers, the
 * per-project choice as stored, and the refusal before the tap when a level is too fine for the
 * service's limits. The building and measuring is `exportJob.spec.js`'s `runGistStlJob`.
 */
import { describe, expect, it } from 'vitest'

import {
  GIST_STL_QUALITIES,
  SHARE_FILE_LIMITS,
  bodyStlExtras,
  checkGistStlLevel,
  defaultGistStlQuality,
  formatFileSize,
  gistStlEstimateLine,
  gistStlOptionLabel,
  hiddenNoStlWords,
  isStlPartTicked,
  normalizeGistStlChoice,
  stlPartsLeftOut,
} from './gistExtras.js'

describe('the quality levels are the Export popover\'s (core-035)', () => {
  it('offers Draft, Normal, Fine and Print, coarse to fine', () => {
    expect([...GIST_STL_QUALITIES]).toEqual(['draft', 'normal', 'fine', 'print'])
  })

  it('preselects the design resolution, and Normal for a Legacy design or anything unknown', () => {
    expect(defaultGistStlQuality('fine')).toBe('fine')
    expect(defaultGistStlQuality('draft')).toBe('draft')
    expect(defaultGistStlQuality('legacy')).toBe('normal')
    expect(defaultGistStlQuality(undefined)).toBe('normal')
  })
})

describe('normalizeGistStlChoice — the per-project choice as stored', () => {
  it('is off with no level by default, and from anything unreadable', () => {
    for (const value of [undefined, null, 'yes', 7, [], { includeStl: 'true' }]) {
      expect(normalizeGistStlChoice(value)).toEqual({ includeStl: false, stlQuality: null })
    }
  })

  it('keeps a real choice and drops an unknown level', () => {
    expect(normalizeGistStlChoice({ includeStl: true, stlQuality: 'fine' })).toEqual({ includeStl: true, stlQuality: 'fine' })
    expect(normalizeGistStlChoice({ includeStl: true, stlQuality: 'legacy' })).toEqual({ includeStl: true, stlQuality: null })
    expect(normalizeGistStlChoice({ includeStl: true, stlQuality: 'ultra', extra: 1 })).toEqual({ includeStl: true, stlQuality: null })
  })
})

describe('bodyStlExtras — one STL per body, named from the body', () => {
  const box = { id: 'box-1', name: 'Box' }
  const cylinder = { id: 'cyl-1', name: 'Cylinder' }

  it('one entry per body, each naming only that body', () => {
    expect(bodyStlExtras([box, cylinder])).toEqual([
      { kind: 'stl', name: 'box.stl', ids: ['box-1'] },
      { kind: 'stl', name: 'cylinder.stl', ids: ['cyl-1'] },
    ])
  })

  it('io-049: with a project stem every STL sorts after <stem>.md and <stem>.warpcad, in byte order', () => {
    const names = bodyStlExtras([{ id: 'a', name: 'Subtract 1' }, { id: 'b', name: 'Z' }], [], 'toy-tugboat-sonnet').map((entry) => entry.name)
    expect(names).toEqual(['toy-tugboat-sonnet_subtract-1.stl', 'toy-tugboat-sonnet_z.stl'])
    for (const stem of ['a', 'toy-tugboat-sonnet', 'z']) {
      const stls = bodyStlExtras([{ id: 'x', name: 'subtract-1' }, { id: 'y', name: 'A' }], [], stem).map((entry) => entry.name)
      expect([`${stem}.md`, `${stem}.warpcad`, ...stls].sort().slice(0, 2)).toEqual([`${stem}.md`, `${stem}.warpcad`])
    }
  })

  it('io-049: a numbered duplicate keeps the stem prefix', () => {
    const names = bodyStlExtras([{ id: 'a', name: 'Leg' }, { id: 'b', name: 'Leg' }], [], 'p').map((entry) => entry.name)
    expect(names).toEqual(['p_leg.stl', 'p_leg-2.stl'])
  })

  it('no bodies, no entries', () => {
    expect(bodyStlExtras([])).toEqual([])
  })

  it('only visible bodies: one hidden in the view (ui-089) gets no file', () => {
    expect(bodyStlExtras([box, { ...cylinder, viewHidden: true }]).map((entry) => entry.name)).toEqual(['box.stl'])
  })

  it('two bodies with the same name get numbered names, never one file twice', () => {
    const names = bodyStlExtras([{ id: 'a', name: 'Leg' }, { id: 'b', name: 'Leg' }, { id: 'c', name: 'leg' }]).map((entry) => entry.name)
    expect(names).toEqual(['leg.stl', 'leg-2.stl', 'leg-3.stl'])
  })

  it('a name that slugs to nothing falls back to body-<n>, numbered by scene order', () => {
    const names = bodyStlExtras([{ id: 'a', name: '!!!' }, { id: 'b', name: '' }, { id: 'c', name: 'Box' }]).map((entry) => entry.name)
    expect(names).toEqual(['body-1.stl', 'body-2.stl', 'box.stl'])
  })

  it('steps around names already taken — an agent-staged STL, the project file, the README — in any letter case', () => {
    const names = bodyStlExtras([box, cylinder], ['Box.stl', 'phone-stand.warpcad', 'README.md']).map((entry) => entry.name)
    expect(names).toEqual(['box-2.stl', 'cylinder.stl'])
  })

  it('a hostile name is a slug, never a path or a dot file', () => {
    const [entry] = bodyStlExtras([{ id: 'a', name: '../../.ssh/id_rsa' }])
    expect(entry.name).not.toContain('/')
    expect(entry.name.startsWith('.')).toBe(false)
    expect(entry.name.endsWith('.stl')).toBe(true)
  })
})

describe('formatFileSize', () => {
  it('reads as a person would say it', () => {
    expect(formatFileSize(512)).toBe('512 bytes')
    expect(formatFileSize(12_400)).toBe('12 KB')
    expect(formatFileSize(1_250_000)).toBe('1.3 MB')
  })
})

/** Sizes by level for two files, growing with the level. */
const SIZES = {
  draft: { files: [{ name: 'box.stl', bytes: 3_000 }, { name: 'cylinder.stl', bytes: 2_000_000 }], failed: [] },
  normal: { files: [{ name: 'box.stl', bytes: 3_000 }, { name: 'cylinder.stl', bytes: 4_000_000 }], failed: [] },
  fine: { files: [{ name: 'box.stl', bytes: 3_000 }, { name: 'cylinder.stl', bytes: 9_000_000 }], failed: [] },
  print: { files: [{ name: 'box.stl', bytes: 3_000 }, { name: 'cylinder.stl', bytes: 14_000_000 }], failed: [] },
}

describe('checkGistStlLevel — refused before the tap', () => {
  const gist = SHARE_FILE_LIMITS.gist

  it('a level within every limit is fine', () => {
    expect(checkGistStlLevel({ sizes: SIZES, quality: 'fine', limits: gist, otherFiles: 2, stlFiles: 2 })).toEqual({ ok: true })
  })

  it('a level with a file over the gist\'s per-file limit is refused, naming the file, its size, and the level that fits', () => {
    const check = checkGistStlLevel({ sizes: SIZES, quality: 'print', limits: gist, otherFiles: 2, stlFiles: 2 })
    expect(check).toMatchObject({ ok: false, reason: 'too-large', file: 'cylinder.stl', bytes: 14_000_000, fits: 'fine' })
    expect(!check.ok && check.message).toBe(
      "cylinder.stl would be about 14.0 MB at Print, over GitHub's 10.0 MB limit for one file. Fine fits: about 9.0 MB."
    )
  })

  it('when no level fits it says so and points at the checkbox', () => {
    const huge = Object.fromEntries(GIST_STL_QUALITIES.map((level) => [level, { files: [{ name: 'hull.stl', bytes: 20_000_000 }], failed: [] }]))
    const check = checkGistStlLevel({ sizes: huge, quality: 'draft', limits: gist, otherFiles: 2, stlFiles: 1 })
    expect(check).toMatchObject({ ok: false, reason: 'too-large', fits: null })
    expect(!check.ok && check.message).toMatch(/Even Draft is too large\. Untick Include STL files/)
  })

  it('a level not yet measured is not refused (the tap re-checks the built files)', () => {
    expect(checkGistStlLevel({ sizes: {}, quality: 'print', limits: gist, otherFiles: 2, stlFiles: 2 })).toEqual({ ok: true })
  })

  it('the GitLab snippet\'s ten-file limit (io-046) is refused before any size', () => {
    const check = checkGistStlLevel({ sizes: SIZES, quality: 'draft', limits: SHARE_FILE_LIMITS.snippet, otherFiles: 1, stlFiles: 10 })
    expect(check).toMatchObject({ ok: false, reason: 'too-many-files' })
    expect(!check.ok && check.message).toBe(
      'That would be 11 files, and a GitLab snippet holds at most 10. Untick Include STL files, or stage fewer files.'
    )
    expect(checkGistStlLevel({ sizes: SIZES, quality: 'draft', limits: SHARE_FILE_LIMITS.snippet, otherFiles: 1, stlFiles: 9 }).ok).toBe(true)
  })

  it('the snippet\'s total size is checked across every file', () => {
    const big = { fine: { files: Array.from({ length: 6 }, (_, i) => ({ name: `p${i}.stl`, bytes: 9_000_000 })), failed: [] }, draft: { files: Array.from({ length: 6 }, (_, i) => ({ name: `p${i}.stl`, bytes: 1_000_000 })), failed: [] } }
    const check = checkGistStlLevel({ sizes: big, quality: 'fine', limits: SHARE_FILE_LIMITS.snippet, otherFiles: 1, stlFiles: 6 })
    expect(check).toMatchObject({ ok: false, reason: 'too-large', fits: 'draft' })
    expect(!check.ok && check.message).toMatch(/^The STL files would be about 54\.0 MB in all at Fine, over GitLab's 50\.0 MB limit for a snippet\. Draft fits/)
  })
})

describe('the Quality picker\'s words', () => {
  it('each option carries its one-line size estimate once measured', () => {
    expect(gistStlOptionLabel('fine', SIZES)).toBe('Fine — about 9.0 MB')
    expect(gistStlOptionLabel('fine', {})).toBe('Fine')
  })

  it('the estimate line names the count, the level and the total, and any body that will not build', () => {
    expect(gistStlEstimateLine('draft', SIZES)).toBe('2 STL files at Draft, about 2.0 MB in all. ASCII STL, since a gist holds text.')
    expect(gistStlEstimateLine('draft', { draft: { files: [{ name: 'box.stl', bytes: 900 }], failed: ['swallowed.stl'] } })).toBe(
      '1 STL file at Draft, 900 bytes in all. ASCII STL, since a gist holds text. Left out (no solid to export): swallowed.stl.'
    )
    expect(gistStlEstimateLine('fine', {})).toBe('Estimating sizes…')
  })
})

describe('the Parts choice (io-050)', () => {
  const box = { id: 'box-1', name: 'Box' }
  const hiddenDuct = { id: 'duct-1', name: 'Duct 1', viewHidden: true }

  it('a body with no entry follows its eye; an entry wins either way', () => {
    expect(isStlPartTicked(box, {})).toBe(true)
    expect(isStlPartTicked(hiddenDuct, {})).toBe(false)
    expect(isStlPartTicked(box, { 'box-1': false })).toBe(false)
    expect(isStlPartTicked(hiddenDuct, { 'duct-1': true })).toBe(true)
  })

  it('an id that is an Object property name is not an entry', () => {
    expect(isStlPartTicked({ id: 'constructor' }, {})).toBe(true)
  })

  it('a hidden body ticked gets its file and a visible one unticked does not', () => {
    const extras = bodyStlExtras([box, hiddenDuct], [], '', { 'duct-1': true, 'box-1': false })
    expect(extras).toEqual([{ kind: 'stl', name: 'duct-1.stl', ids: ['duct-1'] }])
  })

  it('names are given over every body, so ticking one never renames another', () => {
    const a = { id: 'a', name: 'Leg', viewHidden: true }
    const b = { id: 'b', name: 'Leg' }
    expect(bodyStlExtras([a, b]).map((entry) => entry.name)).toEqual(['leg-2.stl'])
    expect(bodyStlExtras([a, b], [], '', { a: true }).map((entry) => entry.name)).toEqual(['leg.stl', 'leg-2.stl'])
  })

  it('left out: hidden bodies apart from the ones the person unticked', () => {
    const bodies = [box, hiddenDuct, { id: 'r', name: 'Ref', viewHidden: true }]
    expect(stlPartsLeftOut(bodies, {})).toEqual({ hidden: ['Duct 1', 'Ref'], omitted: ['Duct 1', 'Ref'] })
    expect(stlPartsLeftOut(bodies, { 'box-1': false, r: true })).toEqual({ hidden: ['Duct 1'], omitted: ['Box', 'Duct 1'] })
    expect(stlPartsLeftOut(bodies, { 'duct-1': true, r: true })).toEqual({ hidden: [], omitted: [] })
  })

  it('normalizes a stored map: booleans by id only, and no empty map', () => {
    expect(normalizeGistStlChoice({ includeStl: true, stlQuality: 'fine', parts: { a: true, b: false, c: 'yes', d: 1 } })).toEqual({
      includeStl: true,
      stlQuality: 'fine',
      parts: { a: true, b: false },
    })
    for (const parts of [null, 'x', 7, [true], {}, { a: 'true' }]) {
      expect(normalizeGistStlChoice({ includeStl: true, parts })).toEqual({ includeStl: true, stlQuality: null })
    }
  })

  it('the estimate line names the hidden parts left out', () => {
    expect(gistStlEstimateLine('draft', { draft: { files: [{ name: 'box.stl', bytes: 900 }], failed: [] } }, ['Duct 1 (bottom, vents)', 'NF-F12 reference'])).toBe(
      '1 STL file at Draft, 900 bytes in all. ASCII STL, since a gist holds text. Not included (hidden in the view): Duct 1 (bottom, vents), NF-F12 reference.'
    )
  })

  it('the result words cap a long list at three names', () => {
    expect(hiddenNoStlWords([])).toBe('')
    expect(hiddenNoStlWords(['A'])).toBe(' (hidden, no STL: A)')
    expect(hiddenNoStlWords(['A', 'B', 'C', 'D', 'E'])).toBe(' (hidden, no STL: A, B, C, and 2 more)')
  })
})

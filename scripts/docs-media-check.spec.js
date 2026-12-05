// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest'
import { findImageRefs, findClaimedStills, findMovieStills, checkDocsMedia } from './docs-media-check.mjs'

describe('findImageRefs', () => {
  it('returns the relative target, alt text and 1-based line of each image', () => {
    const md = 'intro\n\n![A cube](./screenshots/cube.png) and\n![](media/x.gif)\n'
    expect(findImageRefs(md)).toEqual([
      { alt: 'A cube', target: './screenshots/cube.png', line: 3 },
      { alt: '', target: 'media/x.gif', line: 4 },
    ])
  })

  it('ignores remote and data URLs, and plain links', () => {
    const md = '![a](https://x.test/a.png) ![b](data:image/png;base64,AAA) [c](./c.png)'
    expect(findImageRefs(md)).toEqual([])
  })

  it('drops a trailing title and any query/fragment', () => {
    expect(findImageRefs('![a](./s/a.png "Title")')[0].target).toBe('./s/a.png')
    expect(findImageRefs('![a](./s/a.png#x)')[0].target).toBe('./s/a.png')
  })

  it('skips images shown as inline code', () => {
    expect(findImageRefs('write `![alt](./s/<name>.png)` like so')).toEqual([])
  })

  it('skips images inside fenced code blocks', () => {
    const md = '```md\n![a](./s/a.png)\n```\n![b](./s/b.png)'
    expect(findImageRefs(md).map((r) => r.target)).toEqual(['./s/b.png'])
  })
})

describe('findClaimedStills', () => {
  it('collects png names from shot() and toHaveScreenshot() literals', () => {
    const src = "await shot(page, 'a.png')\nawait expect(p).toHaveScreenshot(\"b.png\", {})"
    expect([...findClaimedStills(src)].sort()).toEqual(['a.png', 'b.png'])
  })
})

describe('findMovieStills', () => {
  it('names the stills a @movie test takes, and not those of an ordinary test beside it', () => {
    const src = [
      "test.describe('d', () => {",
      "  test('plain', async ({ page }) => {",
      "    await shot(page, 'plain.png')",
      '  })',
      "  test('moving', { tag: '@movie' }, async ({ page }) => {",
      "    await endMovie(page, 'moving')",
      "    await shot(page, 'moving-end.png')",
      '  })',
      "  test('after', async ({ page }) => {",
      "    await shot(page, 'after.png')",
      '  })',
      '})',
    ].join('\n')
    expect(findMovieStills(src)).toEqual(['moving-end.png'])
  })

  it('reads a tag written in the title, test.only, a multi-line header and a tagged describe', () => {
    const src = [
      "test('window movie @movie', async ({ page }) => {",
      "  await expect(page).toHaveScreenshot('title.png')",
      '})',
      "test.only(name, { tag: '@movie' }, async ({ page }) => {",
      "  await shot(page, 'only.png')",
      '})',
      'test(',
      "  'long',",
      "  { tag: '@movie' },",
      '  async ({ page }) => {',
      "    await shot(page, 'long.png')",
      '  },',
      ')',
      "test.describe('movies', { tag: '@movie' }, () => {",
      "  test('inner', async ({ page }) => {",
      "    await shot(page, 'inner.png')",
      '  })',
      '})',
    ].join('\n')
    expect(findMovieStills(src)).toEqual(['title.png', 'only.png', 'long.png', 'inner.png'])
  })

  it('does not read a test.skip() or describe.configure() line as the start of the movie that follows', () => {
    const src = [
      "test.describe.configure({ mode: 'serial' })",
      "test('still', async ({ page }, info) => {",
      "  test.skip(info.project.name !== 'docs-phone', 'phone-only')",
      "  await shot(page, 'still.png')",
      '})',
      '',
      "test('moving', { tag: '@movie' }, async ({ page }) => {",
      "  await endMovie(page, 'moving')",
      '})',
    ].join('\n')
    expect(findMovieStills(src)).toEqual([])
  })

  it('finds nothing in a movie with no still, or a one-line test', () => {
    const src = "test('m', { tag: '@movie' }, async ({ page }) => {\n  await endMovie(page, 'm')\n})\ntest('s', async ({ page }) => shot(page, 's.png'))"
    expect(findMovieStills(src)).toEqual([])
  })
})

describe('checkDocsMedia', () => {
  const base = {
    refs: [{ file: 'docs/a.md', alt: 'A', target: 'docs/screenshots/a.png', line: 3 }],
    files: ['docs/screenshots/a.png', 'docs/screenshots/a.dark.png'],
    claimedStills: new Set(['a.png']),
    manifest: {},
    hashes: {},
  }

  it('passes a consistent set', () => {
    expect(checkDocsMedia(base)).toEqual({ errors: [], warnings: [] })
  })

  it('fails a still taken inside a @movie test, naming the spec and the picture', () => {
    const r = checkDocsMedia({ ...base, movieStills: [{ spec: 'e2e/docs/a.docs.js', name: 'a.png' }] })
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]).toContain('e2e/docs/a.docs.js')
    expect(r.errors[0]).toContain('a.png')
    expect(r.errors[0]).toContain('docs:screenshots')
  })

  it('names the page and line of a dead link', () => {
    const r = checkDocsMedia({ ...base, files: [] })
    expect(r.errors.some((e) => e.includes('docs/a.md:3') && e.includes('docs/screenshots/a.png'))).toBe(true)
  })

  it('flags an image with no alt text', () => {
    const r = checkDocsMedia({ ...base, refs: [{ ...base.refs[0], alt: ' ' }] })
    expect(r.errors.some((e) => e.includes('alt text'))).toBe(true)
  })

  it('flags an orphan and names the spec that should show it', () => {
    const r = checkDocsMedia({ ...base, refs: [] })
    expect(r.errors.some((e) => e.includes('orphan') && e.includes('docs/screenshots/a.png'))).toBe(true)
  })

  it('flags a still no docs spec claims', () => {
    const r = checkDocsMedia({ ...base, claimedStills: new Set() })
    expect(r.errors.some((e) => e.includes('no e2e/docs') && e.includes('a.png'))).toBe(true)
  })

  it('flags a gif missing from the manifest', () => {
    const r = checkDocsMedia({
      ...base,
      refs: [{ file: 'docs/a.md', alt: 'M', target: 'docs/media/m.gif', line: 1 }],
      files: ['docs/media/m.gif', 'docs/media/m.dark.gif'],
    })
    expect(r.errors.some((e) => e.includes('manifest') && e.includes('m.gif'))).toBe(true)
  })

  it('reports a stale movie as a warning locally and an error in CI', () => {
    const input = {
      ...base,
      refs: [{ file: 'docs/a.md', alt: 'M', target: 'docs/media/m.gif', line: 1 }],
      files: ['docs/media/m.gif', 'docs/media/m.dark.gif'],
      manifest: {
        'm.gif': { spec: 'e2e/docs/m.docs.js', specHash: 'old' },
        'm.dark.gif': { spec: 'e2e/docs/m.docs.js', specHash: 'old' },
      },
      hashes: { 'e2e/docs/m.docs.js': 'new' },
    }
    const local = checkDocsMedia(input)
    expect(local.errors).toEqual([])
    expect(local.warnings.some((w) => w.includes('stale') && w.includes('m.gif'))).toBe(true)
    const ci = checkDocsMedia({ ...input, ci: true })
    expect(ci.errors.some((e) => e.includes('stale'))).toBe(true)
  })

  describe('dark twins (docs-030)', () => {
    const pair = {
      refs: [{ file: 'docs/a.md', alt: 'A', target: 'docs/screenshots/a.png', line: 3 }],
      files: ['docs/screenshots/a.png', 'docs/screenshots/a.dark.png'],
      claimedStills: new Set(['a.png']),
      manifest: {},
      hashes: {},
    }

    it('passes a light still with its dark twin, referenced only by the light name', () => {
      expect(checkDocsMedia(pair)).toEqual({ errors: [], warnings: [] })
    })

    it('flags a light picture with no dark twin', () => {
      const r = checkDocsMedia({ ...pair, files: ['docs/screenshots/a.png'] })
      expect(r.errors.some((e) => e.includes('unpaired') && e.includes('a.dark.png'))).toBe(true)
    })

    it('flags a dark picture with no light partner', () => {
      const r = checkDocsMedia({ ...pair, files: ['docs/screenshots/a.dark.png'] })
      expect(r.errors.some((e) => e.includes('unpaired') && e.includes('light partner'))).toBe(true)
    })

    it('flags a dark still no spec produces, and a dark gif missing from the manifest', () => {
      const still = checkDocsMedia({ ...pair, claimedStills: new Set() })
      expect(still.errors.some((e) => e.includes("claims 'a.png'"))).toBe(true)
      const gif = checkDocsMedia({
        refs: [{ file: 'docs/a.md', alt: 'M', target: 'docs/media/m.gif', line: 1 }],
        files: ['docs/media/m.gif', 'docs/media/m.dark.gif'],
        claimedStills: new Set(),
        manifest: { 'm.gif': { spec: 's', specHash: 'h', theme: 'light' } },
        hashes: {},
      })
      expect(gif.errors.some((e) => e.includes('m.dark.gif') && e.includes('manifest'))).toBe(true)
    })
  })
})

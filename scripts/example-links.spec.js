// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { foldProjectText } from '../src/core/sharedBuild.js'
import { boundsOf } from '../src/core/kernel/group.js'
import { MAX_PAYLOAD_CHARS, decodeShareLink } from '../src/core/shareLink.js'
import { serializeNdjson } from '../src/core/ndjson.js'
import { EXAMPLES, LINK, exampleLink } from './example-links.mjs'

const root = join(import.meta.dirname, '..')
const docs = readdirSync(join(root, 'docs')).filter((name) => name.endsWith('.md'))
const links = docs.flatMap((name) =>
  [...readFileSync(join(root, 'docs', name), 'utf8').matchAll(LINK)].map(([, key, href]) => ({ name, key, href })),
)

describe('the example links in docs/', () => {
  it('the gallery links every example, four to six of them', () => {
    const inGallery = links.filter((link) => link.name === 'examples.md').map((link) => link.key)
    expect(inGallery.sort()).toEqual(EXAMPLES.map((e) => e.key).sort())
    expect(inGallery.length).toBeGreaterThanOrEqual(4)
    expect(inGallery.length).toBeLessThanOrEqual(6)
  })

  it.each(links)('$name: "$key" carries its project file', async ({ key, href }) => {
    const example = EXAMPLES.find((e) => e.key === key)
    expect(example, `no example called "${key}"`).toBeDefined()
    expect(href.length).toBeLessThan(MAX_PAYLOAD_CHARS)
    const decoded = await decodeShareLink(href)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.name).toBe(example.name)
    // The records, not the compressed bytes: another zlib may pack the same project differently.
    const again = await decodeShareLink(await exampleLink(root, example))
    expect(again.ok && serializeNdjson(again.records), 'run node scripts/example-links.mjs --write').toBe(
      serializeNdjson(decoded.records),
    )
  })

  // The sizes the pages state, measured from the files the links are made of.
  it.each([
    ['examples/gallery/pi-5-case.warpcad', [97, 63, 16]],
    ['examples/gallery/traced-part.warpcad', [120, 100, 4]],
    ['examples/gallery/wall-bracket.warpcad', [60, 30, 44]],
    ['examples/gallery/jar-and-lid.warpcad', [42, 42, 33]],
  ])('%s is the size its page says', (file, size) => {
    const bodies = foldProjectText(readFileSync(join(root, file), 'utf8'), null).bodies()
    const biggest = bodies.filter((body) => body.op !== 'raspberrypi.bplus')[0]
    const [min, max] = boundsOf(biggest.geometry)
    size.forEach((mm, axis) => expect(max[axis] - min[axis]).toBeCloseTo(mm, 0))
  })
})

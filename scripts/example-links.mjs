// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The **Open in WarpCad** links of `docs/examples.md` and the tutorials: share links that carry the
// whole project (`src/core/shareLink.js`), so no gist or server holds an example. Each is made from a
// project file in `examples/`. After changing a file, run
//
//     node scripts/example-links.mjs --write
//
// and `scripts/example-links.spec.js` fails if a page's link no longer matches its file.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { parseNdjson } from '../src/core/ndjson.js'
import { SHARE_HOST, encodeShareLink } from '../src/core/shareLink.js'

/** Link text `Open the <name> in WarpCad` -> the file behind it, and the name the Shared view shows. */
export const EXAMPLES = Object.freeze([
  { key: 'Pi 5 case', file: 'examples/gallery/pi-5-case.warpcad', name: 'Raspberry Pi 5 case' },
  { key: 'traced part', file: 'examples/gallery/traced-part.warpcad', name: 'Part traced from a photo' },
  { key: 'wall bracket', file: 'examples/gallery/wall-bracket.warpcad', name: 'Wall bracket' },
  { key: 'jar and lid', file: 'examples/gallery/jar-and-lid.warpcad', name: 'Jar with a screw lid' },
  { key: 'phone holder', file: 'examples/dovetail-phone-holder.ndjson', name: 'Dovetail phone holder' },
  { key: 'planetary gear set', file: 'examples/gallery/planetary-gears.warpcad', name: 'Planetary gear set' },
])

/** `[Open the <key> in WarpCad](<link>)`, the one form an example link takes. */
export const LINK = /\[Open the ([^\]]+?) in WarpCad\]\(([^)\s]*)\)/g

/**
 * @param {string} root the repository
 * @param {{ file: string, name: string }} example
 * @returns {Promise<string>} the share link to that project
 */
export function exampleLink(root, example) {
  const { records, errors } = parseNdjson(readFileSync(join(root, example.file), 'utf8'))
  if (errors.length > 0) throw new Error(`${example.file} does not parse`)
  return encodeShareLink(records, { name: example.name, host: SHARE_HOST })
}

/**
 * @param {string} root
 * @param {string} page Markdown
 * @returns {Promise<string>} the page with every example link rebuilt from its file
 */
export async function withLinks(root, page) {
  const links = new Map()
  for (const [, key] of page.matchAll(LINK)) {
    const example = EXAMPLES.find((e) => e.key === key)
    if (!example) throw new Error(`no example called "${key}"`)
    links.set(key, await exampleLink(root, example))
  }
  return page.replace(LINK, (_, key) => `[Open the ${key} in WarpCad](${links.get(key)})`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.cwd()
  if (!process.argv.includes('--write')) {
    for (const example of EXAMPLES) console.log(`${example.key}: ${(await exampleLink(root, example)).length} characters`)
  } else {
    for (const name of readdirSync(join(root, 'docs')).filter((n) => n.endsWith('.md'))) {
      const path = join(root, 'docs', name)
      const page = readFileSync(path, 'utf8')
      const next = await withLinks(root, page)
      if (next !== page) {
        writeFileSync(path, next)
        console.log(`updated docs/${name}`)
      }
    }
  }
}

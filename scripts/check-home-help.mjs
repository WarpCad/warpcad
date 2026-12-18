// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The release-time check that warpcad.com will link every Help page (warpcad.github.io
 * `TODO/build-045`). release-it runs it at `before:init` (`.release-it.json`), so it stops a release
 * before anything is bumped or tagged.
 *
 * The home page lives in `WarpCad/warpcad.github.io`, groups the Help pages in `docs-groups.json`,
 * and is deployed by hand. This compares the slugs of this checkout's `docs/` (what the release will
 * publish as `help/index.json`) with the groups on that repository's `main`. `WARPCAD_HOME_GROUPS`
 * names a local `docs-groups.json` to read instead.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildHelp } from './help-build.mjs'

const GROUPS_URL = 'https://raw.githubusercontent.com/WarpCad/warpcad.github.io/main/docs-groups.json'

/**
 * @param {string[]} slugs the Help pages this release publishes
 * @param {{ slugs: string[] }[]} groups the home page's groups
 * @returns {string[]} the slugs no group holds, in the order given
 */
export function missingFromHome(slugs, groups) {
  const grouped = new Set(groups.flatMap((group) => group.slugs))
  return slugs.filter((slug) => !grouped.has(slug))
}

/** One retry, since a failed read stops the release. */
async function fetchGroups() {
  const once = async () => {
    const response = await fetch(GROUPS_URL, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`${GROUPS_URL}: HTTP ${response.status}`)
    return response.text()
  }
  return once().catch(once)
}

async function main() {
  const file = process.env.WARPCAD_HOME_GROUPS
  let groups
  try {
    ;({ groups } = JSON.parse(file ? await readFile(file, 'utf8') : await fetchGroups()))
    if (!Array.isArray(groups)) throw new Error('it has no "groups" list')
  } catch (error) {
    console.error(`check-home-help: could not read the home page's docs-groups.json: ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
  const slugs = buildHelp({ docsDir: fileURLToPath(new URL('../docs', import.meta.url)) }).order
  const missing = missingFromHome(slugs, groups)
  if (missing.length > 0) {
    console.error(
      `check-home-help: warpcad.com would not list ${missing.length} Help page(s): ${missing.join(', ')}.\n` +
        'Add each to a group in docs-groups.json in WarpCad/warpcad.github.io, push its main, then release again\n' +
        "(docs/decisions/release.md). After the release, run that repository's pages workflow.",
    )
    process.exit(1)
  }
  console.log(`check-home-help: warpcad.com groups all ${slugs.length} Help pages`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()

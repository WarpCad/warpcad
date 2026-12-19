// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Keeps `docs/whats-new.md` current (warpcad.github.io `TODO/docs-063`). It adds a section for each
 * release in `CHANGELOG.md` that the page lacks and never rewrites one that is there, so wording
 * improved by hand stays. A new section holds `RELEASE_SUMMARY` (the newest release only), or else the
 * changelog's feature lines.
 *
 * release-it runs it between writing the changelog and staging the release commit
 * (`.release-it.json`). It never stops a release: a problem is a warning, and `whats-new.spec.js`
 * then names the missing release on the next test run.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RELEASE_RE = /^#{2,3} \[?(\d+\.\d+\.\d+)\]?.*?\((\d{4}-\d{2}-\d{2})\)/
const SECTION_RE = /^## (\d+\.\d+\.\d+)\b/gm
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** @typedef {{ version: string, date: string, features: string[], fixes: number }} Release */

/** @param {string} a @param {string} b */
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true })

/**
 * One changelog bullet as a reader's line: no scope, task id, commit or issue link.
 *
 * @param {string} bullet
 * @returns {string}
 */
function plain(bullet) {
  const text = bullet
    .replace(/^\*\*[^*]+:\*\*\s*/, '')
    .replace(/\s*\(\[[0-9a-f]{7,}\]\([^)]*\)\).*$/, '')
    .replace(/\s*\(TODO\/[^)]*\)/g, '')
    .trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * @param {string} changelog `CHANGELOG.md`, as release-it writes it
 * @returns {Release[]} in the file's order, newest first
 */
export function parseReleases(changelog) {
  /** @type {Release[]} */
  const releases = []
  let heading = ''
  for (const line of changelog.split(/\r?\n/)) {
    const release = RELEASE_RE.exec(line)
    if (release) releases.push({ version: release[1], date: release[2], features: [], fixes: 0 })
    else if (line.startsWith('### ')) heading = line.slice(4).trim()
    else if (line.startsWith('* ') && releases.length > 0) {
      const current = releases[releases.length - 1]
      if (heading === 'Features') current.features.push(plain(line.slice(2)))
      else if (heading === 'Bug Fixes') current.fixes++
    }
    if (release) heading = ''
  }
  return releases
}

/**
 * @param {string} page `docs/whats-new.md`
 * @returns {string[]} the versions it has a section for, in the page's order
 */
export function pageVersions(page) {
  return [...page.matchAll(SECTION_RE)].map((m) => m[1])
}

/**
 * The releases the page should have and lacks: any newer than its oldest section. Older releases were
 * never back-filled.
 *
 * @param {string} page
 * @param {string} changelog
 * @returns {string[]}
 */
export function missingReleases(page, changelog) {
  const have = pageVersions(page)
  const oldest = [...have].sort(compare)[0]
  if (oldest === undefined) return []
  return parseReleases(changelog)
    .map((r) => r.version)
    .filter((version) => !have.includes(version) && compare(version, oldest) > 0)
}

/** @param {Release} release @param {string} summary */
function section(release, summary) {
  const [year, month, day] = release.date.split('-').map(Number)
  const fixes = `${release.fixes} ${release.fixes === 1 ? 'fix' : 'fixes'}`
  let body = summary
  if (!body && release.features.length > 0) {
    body = release.features.map((f) => `- ${f}`).join('\n')
    if (release.fixes > 0) body += `\n\nAlso ${fixes}.`
  }
  if (!body) body = release.fixes > 0 ? `Fixes only: ${fixes}.` : 'No changes you would see.'
  return `## ${release.version} (${day} ${MONTHS[month - 1]} ${year})\n\n${body}\n\n`
}

/**
 * @param {string} page
 * @param {string} changelog
 * @param {string} [summary] plain words for the newest release, used only if that one is being added
 * @returns {{ page: string, added: string[] }}
 */
export function addReleases(page, changelog, summary = '') {
  const releases = parseReleases(changelog)
  const added = missingReleases(page, changelog)
  const line = summary.replace(/\s+/g, ' ').trim()
  let out = page
  // Oldest first, so each one lands above the sections before it.
  for (const version of [...added].sort(compare)) {
    const release = /** @type {Release} */ (releases.find((r) => r.version === version))
    const at = [...out.matchAll(SECTION_RE)].find((m) => compare(m[1], version) < 0)?.index ?? out.length
    out = out.slice(0, at) + section(release, version === releases[0].version ? line : '') + out.slice(at)
  }
  return { page: out, added }
}

async function main() {
  const file = new URL('../docs/whats-new.md', import.meta.url)
  const changelog = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
  const { page, added } = addReleases(await readFile(file, 'utf8'), changelog, process.env.RELEASE_SUMMARY)
  if (added.length > 0) await writeFile(file, page)
  console.log(added.length > 0 ? `whats-new: added ${added.join(', ')} to docs/whats-new.md` : 'whats-new: docs/whats-new.md is up to date')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => console.warn(`whats-new: docs/whats-new.md was not updated: ${error instanceof Error ? error.message : error}`))
}

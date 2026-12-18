// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Guard (TODO/build-045): `npx --yes <pkg>` downloads and runs whatever npm serves under that name today.
// No lockfile or `npm audit` covers it, and two builds can run different code. Every such call in
// `scripts/` or `package.json` must name an exact version (`license-checker@25.0.1`), or the tool must be
// a devDependency instead.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
/** `name@1.2.3` or `@scope/name@1.2.3`, with an optional pre-release tag. */
const EXACT = /^(@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+(-[\w.]+)?$/

/**
 * Every `npx --yes` / `npx -y` call in `text` whose package is not an exact version, in either the shell
 * spelling (`npx --yes pkg arg`) or the spawn spelling (`'npx', ['--yes', 'pkg', ...]`).
 *
 * @param {string} text
 * @returns {string[]} The offending package tokens.
 */
export function unpinnedNpx(text) {
  /** @type {string[]} */
  const bad = []
  const shell = /\bnpx\s+((?:(?:--yes|-y|--no-install|--quiet|-q)\s+)*)(?:--yes|-y)\s+([^\s"'\\]+)/g
  for (const m of text.matchAll(shell)) if (!EXACT.test(m[2])) bad.push(m[2])
  const spawn = /\bnpx\b['"`]?\s*,\s*\[\s*(?:['"`][^'"`]*['"`]\s*,\s*)*?['"`](?:--yes|-y)['"`]\s*,\s*['"`]([^'"`]+)['"`]/g
  for (const m of text.matchAll(spawn)) if (!EXACT.test(m[1])) bad.push(m[1])
  return bad
}

describe('unpinnedNpx', () => {
  it('flags an unversioned or ranged package in both spellings', () => {
    expect(unpinnedNpx('npx --yes @anthropic-ai/mcpb pack a b')).toEqual(['@anthropic-ai/mcpb'])
    expect(unpinnedNpx('npx -y license-checker@^25 --summary')).toEqual(['license-checker@^25'])
    expect(unpinnedNpx("spawnSync('npx', ['--yes', '@anthropic-ai/mcpb', 'pack'])")).toEqual(['@anthropic-ai/mcpb'])
    expect(unpinnedNpx("spawnSync('npx', ['--yes', 'tool@latest'])")).toEqual(['tool@latest'])
  })
  it('accepts an exact version, and npx without --yes', () => {
    expect(unpinnedNpx('npx --yes license-checker@25.0.1 --production')).toEqual([])
    expect(unpinnedNpx("spawnSync('npx', ['--yes', '@scope/tool@1.2.3-beta.1'])")).toEqual([])
    expect(unpinnedNpx("spawnSync('npx', ['playwright', 'test'])")).toEqual([])
  })
})

describe('the repository', () => {
  it('has no npx --yes without an exact version in scripts/ or package.json', () => {
    const files = [
      join(root, 'package.json'),
      ...readdirSync(join(root, 'scripts'), { recursive: true })
        .map(String)
        .filter((f) => /\.(m?js|sh)$/.test(f) && !f.endsWith('.spec.js'))
        .map((f) => join(root, 'scripts', f)),
    ]
    const found = files.flatMap((file) => unpinnedNpx(readFileSync(file, 'utf8')).map((pkg) => `${file.slice(root.length + 1)}: ${pkg}`))
    expect(found).toEqual([])
  })
})

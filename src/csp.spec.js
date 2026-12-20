// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — reads source files with node:fs; `src/` is typed for the browser (no @types/node).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addAnalyticsSources } from '../scripts/analytics-build.mjs'

/**
 * `TODO/ai-004`, decision 8: the Content-Security-Policy is a `<meta http-equiv>` tag (GitHub
 * Pages cannot set headers). This pins its *shape*; `e2e/csp.e2e.js` proves the running app
 * violates none of it in each engine.
 */

const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
const meta = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)

/** @param {string} policy */
function directives(policy) {
  return Object.fromEntries(
    policy
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name, values]),
  )
}

describe('index.html Content-Security-Policy', () => {
  it('is present as a meta tag', () => {
    expect(meta).not.toBeNull()
  })

  const policy = directives(meta?.[1] ?? '')

  it('limits connect-src to self, the Anthropic API, the GitHub API, the gist raw host and GitLab.com — nothing else', () => {
    expect([...policy['connect-src']].sort()).toEqual(
      ["'self'", 'https://api.anthropic.com', 'https://api.github.com', 'https://gist.githubusercontent.com', 'https://gitlab.com'].sort(),
    )
  })

  it('allows exactly https://gitlab.com for snippets (TODO/io-045): no subdomain, no wildcard', () => {
    const connect = policy['connect-src']
    expect(connect.filter((source) => /gitlab/.test(source))).toEqual(['https://gitlab.com'])
  })

  it('allows exactly the gist raw host for a truncated gist file (TODO/io-017), never a broad source', () => {
    // `docs/decisions/gist-storage.md`: a project file over about 1 MB comes back `truncated`,
    // and its full text is only on `gist.githubusercontent.com`.
    const connect = policy['connect-src']
    expect(connect).toContain('https://gist.githubusercontent.com')
    expect(connect).toContain('https://api.github.com')
    expect(connect).not.toContain('https:')
    expect(connect).not.toContain('*')
    expect(connect.filter((source) => source.includes('*'))).toEqual([])
    expect(connect.filter((source) => /githubusercontent/.test(source))).toEqual(['https://gist.githubusercontent.com'])
  })

  it('allows scripts from self only: no inline, no eval, no remote', () => {
    expect(policy['script-src']).toEqual(["'self'"])
  })

  it('has default-src self, no plugins, and a pinned base-uri', () => {
    expect(policy['default-src']).toEqual(["'self'"])
    expect(policy['object-src']).toEqual(["'none'"])
    expect(policy['base-uri']).toEqual(["'self'"])
  })

  it('blocks remote images (the exfiltration beacon) but keeps blob: and data: for textures and previews', () => {
    expect(policy['img-src']).toEqual(["'self'", 'blob:', 'data:'])
  })

  it('allows workers from self and blob: (evaluation, export and image workers)', () => {
    expect(policy['worker-src']).toEqual(["'self'", 'blob:'])
  })

  it('names no wildcard host anywhere', () => {
    expect(meta?.[1] ?? '').not.toMatch(/(^|\s)\*(\s|;|$)|https?:\/\/\*/)
  })

  it('does not gain the native app’s help host: the web build serves Help from its own origin (TODO/ui-119)', () => {
    expect(meta?.[1] ?? '').not.toContain('app.warpcad.com')
  })
})

/**
 * `TODO/build-046`: the production build is given a measurement ID, so the policy that ships is this
 * one and not the committed tag's. Pinned host by host, every directive.
 */
describe('the policy a build with an analytics ID ships (TODO/build-046)', () => {
  const built = addAnalyticsSources(html, 'G-TEST000000')
  const shipped = directives(built.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)?.[1] ?? '')

  it('is exactly this, every directive and every host', () => {
    expect(shipped).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'connect-src': [
        "'self'",
        'https://api.anthropic.com',
        'https://api.github.com',
        'https://gist.githubusercontent.com',
        'https://gitlab.com',
        'https://www.google-analytics.com',
      ],
      'img-src': ["'self'", 'blob:', 'data:'],
      'font-src': ["'self'", 'data:'],
      'manifest-src': ["'self'"],
      'worker-src': ["'self'", 'blob:'],
    })
  })
})

/**
 * `TODO/ui-119`: the native shell loads Help from `https://app.warpcad.com/help/`, so its policy
 * (`warpcad-native/src-tauri/tauri.conf.json`, `app.security.csp`) lets exactly that host through
 * `connect-src` (the text) and `img-src` (the pictures), and nothing broader. Skipped when the
 * sibling repository is not checked out next to this one (CI).
 */
const NATIVE_CONF = join(process.cwd(), '..', 'warpcad-native', 'src-tauri', 'tauri.conf.json')
const HELP_HOST = 'https://app.warpcad.com'

describe.skipIf(!existsSync(NATIVE_CONF))('warpcad-native tauri.conf.json Content-Security-Policy', () => {
  const raw = existsSync(NATIVE_CONF) ? JSON.parse(readFileSync(NATIVE_CONF, 'utf8')).app.security.csp : ''
  const native = directives(raw)

  it('adds exactly the help host to connect-src, beside self, the IPC hosts and the web build’s API hosts', () => {
    expect([...native['connect-src']].sort()).toEqual(
      [
        "'self'",
        'ipc:',
        'https://ipc.localhost',
        'https://api.anthropic.com',
        'https://api.github.com',
        'https://gist.githubusercontent.com',
        'https://gitlab.com',
        HELP_HOST,
      ].sort(),
    )
  })

  it('adds exactly the help host to img-src, for the Help pictures', () => {
    expect(native['img-src']).toEqual(["'self'", 'blob:', 'data:', HELP_HOST])
  })

  it('names the help host in no other directive, and no wildcard or bare scheme anywhere', () => {
    const others = Object.entries(native).filter(([name]) => name !== 'connect-src' && name !== 'img-src')
    for (const [name, values] of others) expect(values, name).not.toContain(HELP_HOST)
    expect(raw).not.toMatch(/(^|\s)\*(\s|;|$)|https?:\/\/\*/)
    expect(Object.values(native).flat()).not.toContain('https:')
  })

  it('keeps scripts to self only', () => {
    expect(native['script-src']).toEqual(["'self'"])
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

describe('heavy npm scripts and the slot', () => {
  const SLOT = /^(E2E_DEV=1 )?node scripts\/agents\/slot\.mjs --label=[a-z0-9-]+ -- /
  for (const name of ['build', 'build:native', 'build-storybook', 'test:unit', 'test:e2e:headless', 'test:e2e:full', 'test:e2e:dev',
    'test:e2e:smoke', 'docs:screenshots', 'docs:screenshots:dev', 'docs:screenshots:update', 'docs:movies', 'docs:gifs']) {
    it(`${name} takes the slot`, () => expect(pkg.scripts[name]).toMatch(SLOT))
  }
  for (const name of ['dev', 'start', 'preview', 'typecheck', 'test:e2e:next', 'test:unit:watch', 'lanes']) {
    it(`${name} does not`, () => expect(pkg.scripts[name]).not.toContain('slot.mjs'))
  }
})

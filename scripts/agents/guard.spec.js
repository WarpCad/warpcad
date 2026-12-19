// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { slotProblem } from './guard.mjs'

const lane = { agentsDir: '/r/.agents', root: '/r', lane: 'a1', repo: 'warpcad' }
const argv = ['node', 'playwright', 'test']

describe('slotProblem', () => {
  it('tells a lane without the slot to use the npm script', () => {
    expect(slotProblem({ workspace: lane, env: {}, argv })).toContain('npm run test:e2e:headless')
  })
  it('is quiet in a lane that holds the slot', () => {
    expect(slotProblem({ workspace: lane, env: { WARPCAD_SLOT: '1' }, argv })).toBeNull()
  })
  it('is quiet in a main checkout', () => {
    expect(slotProblem({ workspace: { ...lane, lane: null }, env: {}, argv })).toBeNull()
    expect(slotProblem({ workspace: null, env: {}, argv })).toBeNull()
  })
  it('is quiet in a Playwright worker', () => {
    expect(slotProblem({ workspace: lane, env: { TEST_WORKER_INDEX: '0' }, argv })).toBeNull()
  })
  it('is quiet for --list', () => {
    expect(slotProblem({ workspace: lane, env: {}, argv: [...argv, '--list'] })).toBeNull()
  })
})

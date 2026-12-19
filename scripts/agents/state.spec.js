// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readState, withLock, writeState } from './state.mjs'

let agents
beforeEach(() => {
  agents = mkdtempSync(join(tmpdir(), 'state-'))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(agents, { recursive: true, force: true })
})

describe('readState and writeState', () => {
  it('give the fallback for a file that is not there', () => {
    expect(readState(agents, 'state/x.json', [1])).toEqual([1])
  })

  it('write whole files, leaving no temporary one', () => {
    writeState(agents, 'claims/app-001.json', { key: 'app-001' })
    expect(readState(agents, 'claims/app-001.json', null)).toEqual({ key: 'app-001' })
    expect(readdirSync(join(agents, 'claims'))).toEqual(['app-001.json'])
  })

  it('refuse a damaged file rather than forget what it held', () => {
    writeFileSync(join(agents, 'bad.json'), '{')
    expect(() => readState(agents, 'bad.json', {})).toThrow()
  })
})

describe('withLock', () => {
  it.skipIf(!existsSync('/usr/bin/lockf'))('lets one holder in at a time', async () => {
    const events = []
    const job = (name) => withLock(agents, async () => {
      events.push(`${name} in`)
      await new Promise((r) => setTimeout(r, 50))
      events.push(`${name} out`)
      return name
    })
    expect(await Promise.all([job('a'), job('b')])).toEqual(['a', 'b'])
    expect(events[1]).toBe(events[0].replace('in', 'out'))
    expect(events[3]).toBe(events[2].replace('in', 'out'))
  })

  it.skipIf(!existsSync('/usr/bin/lockf'))('frees the lock when the work throws', async () => {
    await expect(withLock(agents, () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')
    expect(await withLock(agents, () => 'free')).toBe('free')
  })

  it('runs unlocked, with one warning, without lockf', async () => {
    vi.stubEnv('WARPCAD_LOCKF', join(agents, 'no-lockf'))
    const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    expect(await withLock(agents, () => 7)).toBe(7)
    expect(write).toHaveBeenCalledTimes(1)
  })
})

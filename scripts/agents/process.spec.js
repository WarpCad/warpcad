// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { claudeProcess, isAlive, processStart } from './process.mjs'

describe('process identity', () => {
  const me = { pid: process.pid, start: processStart(process.pid) }

  it('reads the start time of a running process', () => {
    expect(typeof me.start).toBe('string')
    expect(me.start.length).toBeGreaterThan(0)
  })

  it('returns null for a pid that is not running', () => {
    expect(processStart(2 ** 22 + 12345)).toBeNull()
  })

  it('reads the same start time whatever the caller\'s language and time zone', () => {
    const saved = { LANG: process.env.LANG, TZ: process.env.TZ }
    try {
      process.env.LANG = 'de_DE.UTF-8'
      process.env.TZ = 'Pacific/Auckland'
      const a = processStart(process.pid)
      process.env.LANG = 'C'
      process.env.TZ = 'America/Los_Angeles'
      const b = processStart(process.pid)
      expect(a).toBe(b)
      expect(a).toBe(me.start)
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  })

  it('is alive only for the same pid and start time', () => {
    expect(isAlive(me)).toBe(true)
    expect(isAlive({ ...me, start: 'Mon Jan  1 00:00:00 2001' })).toBe(false) // pid reused after a reboot
    expect(isAlive(null)).toBe(false)
  })

  it('reads the Claude process from CLAUDE_PID', () => {
    expect(claudeProcess({})).toBeNull()
    expect(claudeProcess({ CLAUDE_PID: 'nope' })).toBeNull()
    expect(claudeProcess({ CLAUDE_PID: String(process.pid) })).toEqual(me)
  })
})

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

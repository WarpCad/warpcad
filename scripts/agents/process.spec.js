// SPDX-License-Identifier: AGPL-3.0-or-later
import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { claudeProcess, isAlive, isGroupAlive, processExists, processStart } from './process.mjs'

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

  it('counts a process as alive when ps gives no answer', () => {
    const savedPath = process.env.PATH
    try {
      process.env.PATH = '/nonexistent'
      expect(processStart(process.pid)).toBeNull() // ps cannot be run
      expect(isAlive(me)).toBe(true)
      expect(isAlive({ pid: process.pid, start: null })).toBe(true)
      expect(isAlive({ pid: 2 ** 22 + 12345, start: me.start })).toBe(false) // existence still comes from kill
    } finally {
      process.env.PATH = savedPath
    }
  })

  it('knows whether a pid exists without ps', () => {
    expect(processExists(process.pid)).toBe(true)
    expect(processExists(2 ** 22 + 12345)).toBe(false)
    expect(processExists(0)).toBe(false)
    expect(processExists(-1)).toBe(false)
  })
})

describe('process groups', () => {
  /** @type {number[]} group leaders this test started */
  const leaders = []
  /** @returns {number} */
  function leader(script) {
    const child = spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' })
    leaders.push(child.pid)
    return child.pid
  }
  function cleanup() {
    for (const pid of leaders.splice(0)) {
      try {
        process.kill(-pid, 'SIGKILL')
      } catch {
        // already gone
      }
    }
  }

  it('is alive while any process of the group exists, even after the leader is gone', async () => {
    try {
      const pid = leader('/bin/sleep 30 & exit 0') // the leader exits at once, the sleep stays
      const start = 'any'
      await new Promise((r) => setTimeout(r, 300))
      expect(processExists(pid)).toBe(false)
      expect(isGroupAlive({ pid, start })).toBe(true)
      process.kill(-pid, 'SIGKILL')
      await new Promise((r) => setTimeout(r, 300))
      expect(isGroupAlive({ pid, start })).toBe(false)
    } finally {
      cleanup()
    }
  })

  it('is not alive when the leader pid belongs to a different process', () => {
    try {
      const pid = leader('exec /bin/sleep 30')
      expect(isGroupAlive({ pid, start: processStart(pid) ?? 'x' })).toBe(true)
      expect(isGroupAlive({ pid, start: 'Mon Jan  1 00:00:00 2001' })).toBe(false)
      expect(isGroupAlive(null)).toBe(false)
      expect(isGroupAlive({ pid: 1, start: 'x' })).toBe(false) // never probes -1
    } finally {
      cleanup()
    }
  })

  it('treats a record with no start time as stale when its pid started well after the record', () => {
    try {
      const pid = leader('exec /bin/sleep 30')
      const old = new Date(Date.now() - 3600_000).toISOString()
      const now = new Date().toISOString()
      expect(isGroupAlive({ pid, start: null, since: old })).toBe(false) // the pid was reused since the record
      expect(isAlive({ pid, start: null, since: old })).toBe(false)
      expect(isGroupAlive({ pid, start: null, since: now })).toBe(true) // the job itself, recorded just before ps could answer
      expect(isAlive({ pid, start: null, since: now })).toBe(true)
      expect(isGroupAlive({ pid, start: null })).toBe(true) // no since: nothing to compare
      const savedPath = process.env.PATH
      try {
        process.env.PATH = '/nonexistent' // ps gives no answer: still running
        expect(isGroupAlive({ pid, start: null, since: old })).toBe(true)
      } finally {
        process.env.PATH = savedPath
      }
    } finally {
      cleanup()
    }
  })
})

// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Identify a process by pid and start time. A pid alone can be reused after a reboot, so a recorded
// holder counts as alive only when the same pid started at the same time.

import { execFileSync } from 'node:child_process'

/**
 * Start time of a process, as `ps` prints it. Run with a fixed locale and time zone, because the value
 * is saved to disk and compared by other sessions.
 * @param {number} pid
 * @returns {string|null} trimmed `ps -o lstart=` output, or null when no such process
 */
export function processStart(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null
  try {
    const out = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' } }).trim()
    return out || null
  } catch {
    return null
  }
}

/**
 * True when a process with this pid exists, whoever owns it. Asks the kernel, not `ps`.
 * @param {number} pid
 * @returns {boolean}
 */
export function processExists(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM' // it exists, but belongs to someone else
  }
}

/**
 * True when that pid is running and, if `ps` can say, started at that time. Existence comes from the
 * kernel; `ps` only rules out a reused pid. A `ps` that gives no answer counts as alive, because
 * calling a healthy job dead would let a second heavy job start.
 * @param {{ pid: number, start: string|null }|null} who
 * @returns {boolean}
 */
export function isAlive(who) {
  if (!who || !processExists(who.pid)) return false
  if (!who.start) return true
  const start = processStart(who.pid)
  return start === null || start === who.start
}

/**
 * True while any process of the group led by `who.pid` exists, whatever became of the leader. The group
 * is not ours when the leader pid is now a different process (its start time differs).
 * @param {{ pid: number, start: string|null }|null} who
 * @returns {boolean}
 */
export function isGroupAlive(who) {
  if (!who || !Number.isInteger(who.pid) || who.pid <= 1) return false // kill(-1) would reach every process
  try {
    process.kill(-who.pid, 0)
  } catch (e) {
    if (e.code !== 'EPERM') return false
  }
  if (who.start && processExists(who.pid)) {
    const start = processStart(who.pid)
    if (start !== null && start !== who.start) return false
  }
  return true
}

/**
 * The Claude Code process this script runs under, from `CLAUDE_PID`.
 * @param {Record<string, string|undefined>} [env] default process.env
 * @returns {{ pid: number, start: string }|null}
 */
export function claudeProcess(env = process.env) {
  const pid = Number(env.CLAUDE_PID)
  if (!Number.isInteger(pid) || pid <= 0) return null
  const start = processStart(pid)
  return start === null ? null : { pid, start }
}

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
 * True only when that pid is running and started at that time.
 * @param {{ pid: number, start: string }|null} who
 * @returns {boolean}
 */
export function isAlive(who) {
  if (!who) return false
  const start = processStart(who.pid)
  return start !== null && start === who.start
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

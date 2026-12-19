// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The state sessions share: JSON files under `.agents`, changed only while holding a short lock. Reading
// needs no lock, because every write replaces the whole file by renaming over it. Never hold the lock
// while tests or a build run.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Read a JSON file under `.agents`. A damaged file throws: treating it as missing would forget what it held.
 * @template T
 * @param {string} agentsDir the `.agents` folder
 * @param {string} name path below it, such as `claims/app-001.json`
 * @param {T} fallback returned when there is no such file
 * @returns {T}
 */
export function readState(agentsDir, name, fallback) {
  let text
  try {
    text = readFileSync(join(agentsDir, name), 'utf8')
  } catch (e) {
    if (e.code === 'ENOENT') return fallback
    throw e
  }
  return JSON.parse(text)
}

/**
 * Write a JSON file under `.agents` through a temporary name, so a reader never sees half of it.
 * @param {string} agentsDir
 * @param {string} name path below it
 * @param {unknown} value
 * @returns {void}
 */
export function writeState(agentsDir, name, value) {
  const file = join(agentsDir, name)
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(tmp, file)
}

/**
 * Run `fn` while holding an exclusive lock under `locks/`, by default `state.lock`. It queues the way the slot does:
 * `lockf` runs `cat`, the lock is ours once `cat` echoes a line, and closing its stdin releases it, as
 * does the death of this process. Without `lockf` it warns and runs `fn` unlocked.
 * @template T
 * @param {string} agentsDir
 * @param {() => T | Promise<T>} fn
 * @param {string} [lock] file name; work that takes long must not hold `state.lock`
 * @returns {Promise<T>}
 */
export async function withLock(agentsDir, fn, lock = 'state.lock') {
  const lockfPath = process.env.WARPCAD_LOCKF || '/usr/bin/lockf'
  if (!existsSync(lockfPath)) {
    process.stderr.write(`lane: ${lockfPath} not found (lockf), changing state without the lock\n`)
    return fn()
  }
  mkdirSync(join(agentsDir, 'locks'), { recursive: true })
  const lockf = spawn(lockfPath, ['-k', join(agentsDir, 'locks', lock), '/bin/cat'], { stdio: ['pipe', 'pipe', 'inherit'] })
  lockf.stdin.on('error', () => {}) // lockf gone: nothing to tell it
  const gone = new Promise((resolve) => lockf.on('exit', resolve))
  await new Promise((resolve, reject) => {
    lockf.on('error', reject)
    lockf.stdout.once('data', resolve)
    lockf.once('exit', () => reject(new Error(`lockf ended before ${lock} was free`)))
    lockf.stdin.write('go\n')
  })
  try {
    return await fn()
  } finally {
    lockf.stdin.end()
    await gone
  }
}

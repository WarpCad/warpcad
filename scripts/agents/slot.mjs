// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Run a command while holding the heavy-work slot: only one e2e run, unit suite or build at a time on
// this Mac. Usage: node scripts/agents/slot.mjs [--label=<name>] -- <command> [args...]
//
// The outer process queues on `lockf -k <agentsDir>/locks/slot.lock`, which serves waiters in order and
// frees the lock when the process holding it ends. `kill -9` on lockf frees the lock while its child keeps
// running, so the inner process (run by lockf) also checks `slot.json` for a live job before it starts.
// With no `.agents` folder, or with CI set, the command just runs, as it did before.

import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { constants } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isAlive, processStart } from './process.mjs'
import { findWorkspace } from './workspace.mjs'

const SELF = fileURLToPath(import.meta.url)
const REPO = fileURLToPath(new URL('../..', import.meta.url))
const POLL_MS = Number(process.env.WARPCAD_SLOT_POLL_MS) || 1000 // tests shorten it

/**
 * @typedef {{ label: string, lane: string|null, repo: string, pid: number, start: string, since: string }} Holder
 */

/**
 * The recorded slot holder. The record may be stale: check it with `isAlive`.
 * @param {string} agentsDir the `.agents` folder
 * @returns {Holder|null} null when there is no record, or it is corrupt or half-written
 */
export function readHolder(agentsDir) {
  try {
    const h = JSON.parse(readFileSync(join(agentsDir, 'locks', 'slot.json'), 'utf8'))
    if (h && Number.isInteger(h.pid) && h.pid > 0 && typeof h.start === 'string') return h
  } catch {
    // missing or unparseable: no holder
  }
  return null
}

/**
 * Write the holder record through a temporary name and rename it, so a reader never sees half of it.
 * @param {string} agentsDir
 * @param {Holder} holder
 * @returns {void}
 */
function writeHolder(agentsDir, holder) {
  const file = join(agentsDir, 'locks', 'slot.json')
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(holder))
  renameSync(tmp, file)
}

/**
 * Remove the holder record, but only while it still names one of our pids.
 * @param {string} agentsDir
 * @param {number[]} pids
 * @returns {void}
 */
function clearHolder(agentsDir, pids) {
  const h = readHolder(agentsDir)
  if (!h || !pids.includes(h.pid)) return
  try {
    unlinkSync(join(agentsDir, 'locks', 'slot.json'))
  } catch {
    // already gone
  }
}

/**
 * Split `[--label=x] [--inner --since=n --outer=pid:start] -- cmd args` into options and the command.
 * @param {string[]} argv
 * @returns {{ label: string|null, inner: boolean, since: number|null, outer: { pid: number, start: string }|null, cmd: string[] }}
 */
function parseArgs(argv) {
  const dash = argv.indexOf('--')
  const opts = dash === -1 ? argv : argv.slice(0, dash)
  const cmd = dash === -1 ? [] : argv.slice(dash + 1)
  let label = null
  let since = null
  let outer = null
  for (const o of opts) {
    if (o.startsWith('--outer=')) {
      const [pid, ...start] = o.slice('--outer='.length).split(':')
      outer = { pid: Number(pid), start: start.join(':') }
    }
    if (o.startsWith('--label=')) label = o.slice('--label='.length)
    else if (o.startsWith('--since=')) since = Number(o.slice('--since='.length))
  }
  return { label, inner: opts.includes('--inner'), since, outer, cmd }
}

/**
 * Exit code for a finished child: its own, or 128 plus the signal number.
 * @param {number|null} code
 * @param {string|null} signal
 * @returns {number}
 */
function exitCode(code, signal) {
  if (code !== null) return code
  return 128 + (constants.signals[signal] ?? 0)
}

/**
 * Run a command with inherited stdio, forward SIGINT and SIGTERM to it, and exit with its code.
 * @param {string[]} cmd
 * @param {Record<string, string|undefined>} env
 * @param {(child: import('node:child_process').ChildProcess) => void} [onSpawn]
 * @param {(code: number) => void} [onDone] runs before exit
 * @returns {void}
 */
function runAndExit(cmd, env, onSpawn, onDone) {
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env })
  if (onSpawn) onSpawn(child)
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('error', (err) => {
    process.stderr.write(`slot: cannot run ${cmd[0]}: ${err.message}\n`)
    if (onDone) onDone(127)
    process.exit(127)
  })
  child.on('exit', (code, signal) => {
    const c = exitCode(code, signal)
    if (onDone) onDone(c)
    process.exit(c)
  })
}

/**
 * Minutes since an ISO timestamp.
 * @param {string} since
 * @returns {number}
 */
function minutesSince(since) {
  const t = Date.parse(since)
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 60000))
}

/**
 * Describe a holder for a waiting line.
 * @param {Holder} h
 * @returns {string}
 */
function describe(h) {
  return `${h.lane ?? 'main'} (${h.label}, held ${minutesSince(h.since)} min)`
}

/**
 * Inner process, run by lockf while it holds the lock.
 * @param {import('./workspace.mjs').Workspace} ws
 * @param {string} label
 * @param {number} since epoch ms when the outer process started waiting
 * @param {{ pid: number, start: string }|null} outerProc the process that asked for the slot
 * @param {string[]} cmd
 * @returns {Promise<void>}
 */
async function inner(ws, label, since, outerProc, cmd) {
  // lockf does not pass signals on, so the outer process cannot reach us. We watch it instead: when it
  // is gone (signalled or killed) nobody wants the job any more.
  const outerGone = () => outerProc !== null && !isAlive(outerProc)
  // While waiting there is no job to stop, so a signal just ends this process.
  const quit = (sig) => process.exit(128 + constants.signals[sig])
  const onInt = () => quit('SIGINT')
  const onTerm = () => quit('SIGTERM')
  process.on('SIGINT', onInt)
  process.on('SIGTERM', onTerm)
  // Claim the slot at once under our own pid, so that a kill of lockf in the gap before the job starts
  // cannot let another job in. The claim is replaced with the job's pid as soon as it exists.
  const base = { label, lane: ws.lane, repo: ws.repo, since: new Date().toISOString() }
  const me = process.pid
  // A job whose lockf was killed with -9 may still run: wait for it.
  let announced = false
  for (;;) {
    const h = readHolder(ws.agentsDir)
    if (outerGone()) process.exit(128 + constants.signals.SIGTERM)
    if (!h || !isAlive(h) || h.pid === me) break
    if (!announced) {
      process.stderr.write(`slot: waiting for job ${h.pid} of ${describe(h)} to end\n`)
      announced = true
    }
    await new Promise((r) => setTimeout(r, POLL_MS))
  }
  writeHolder(ws.agentsDir, { ...base, pid: me, start: processStart(me) ?? '' })
  const waitedMs = Date.now() - since
  const acquired = Date.now()
  const env = { ...process.env, WARPCAD_SLOT: '1', PATH: `${join(REPO, 'node_modules', '.bin')}:${process.env.PATH ?? ''}` }
  let childPid = null
  process.off('SIGINT', onInt)
  process.off('SIGTERM', onTerm)
  runAndExit(
    cmd,
    env,
    (child) => {
      childPid = child.pid
      const watch = setInterval(() => {
        if (outerGone()) child.kill('SIGTERM')
      }, POLL_MS)
      watch.unref()
      if (childPid) writeHolder(ws.agentsDir, { ...base, pid: childPid, start: processStart(childPid) ?? '' })
      process.stderr.write(`slot: acquired after ${Math.round(waitedMs / 1000)} s\n`)
    },
    () => {
      const heldMs = Date.now() - acquired
      try {
        appendFileSync(join(ws.agentsDir, 'state', 'slot-log.ndjson'), `${JSON.stringify({ label, lane: ws.lane, repo: ws.repo, waitedMs, heldMs, at: new Date().toISOString() })}\n`)
      } catch {
        // a log failure never changes the job's result
      }
      clearHolder(ws.agentsDir, [me, ...(childPid ? [childPid] : [])])
    },
  )
}

/**
 * Outer process: queue on lockf, then run the inner process under it.
 * @param {import('./workspace.mjs').Workspace} ws
 * @param {string} label
 * @param {string[]} cmd
 * @returns {void}
 */
function outer(ws, label, cmd) {
  const lockf = process.env.WARPCAD_LOCKF || '/usr/bin/lockf'
  if (!existsSync(lockf)) {
    process.stderr.write(`slot: ${lockf} not found (lockf), running without the slot\n`)
    runAndExit(cmd, process.env)
    return
  }
  mkdirSync(join(ws.agentsDir, 'locks'), { recursive: true })
  mkdirSync(join(ws.agentsDir, 'state'), { recursive: true })
  const h = readHolder(ws.agentsDir)
  if (h && isAlive(h)) process.stderr.write(`slot: waiting for ${describe(h)}\n`)
  const args = ['-k', join(ws.agentsDir, 'locks', 'slot.lock'), process.execPath, SELF, '--inner', `--label=${label}`, `--since=${Date.now()}`, `--outer=${process.pid}:${processStart(process.pid) ?? ''}`, '--', ...cmd]
  const child = spawn(lockf, args, { stdio: 'inherit' })
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('error', (err) => {
    process.stderr.write(`slot: cannot run ${lockf}: ${err.message}\n`)
    process.exit(127)
  })
  child.on('exit', (code, signal) => process.exit(exitCode(code, signal)))
}

/**
 * CLI entry.
 * @param {string[]} argv
 * @returns {void}
 */
function main(argv) {
  const { label: given, inner: isInner, since, outer: outerProc, cmd } = parseArgs(argv)
  if (cmd.length === 0) {
    process.stderr.write('usage: slot.mjs [--label=<name>] -- <command> [args...]\n')
    process.exit(2)
  }
  const label = given ?? basename(cmd[0])
  if (isInner) {
    const ws = findWorkspace()
    if (!ws) return runAndExit(cmd, process.env)
    inner(ws, label, since ?? Date.now(), outerProc, cmd)
    return
  }
  const ws = process.env.WARPCAD_SLOT ? null : findWorkspace()
  if (!ws) return runAndExit(cmd, process.env)
  outer(ws, label, cmd)
}

if (process.argv[1] && SELF === realpathSync(process.argv[1])) main(process.argv.slice(2))

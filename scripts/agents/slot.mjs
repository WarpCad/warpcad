// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Run a command while holding the heavy-work slot: only one e2e run, unit suite or build at a time on
// this Mac. Usage: node scripts/agents/slot.mjs [--label=<name>] -- <command> [args...]
//
// One wrapper process does it all. It queues on `lockf -k <agentsDir>/locks/slot.lock /bin/cat` with cat's
// stdin and stdout piped to it: lockf serves waiters in order, and holds the lock for as long as cat runs.
// The wrapper holds the slot once cat echoes a line back, and releases it by closing cat's stdin. If the
// wrapper dies in any way the pipe closes, cat exits and the lock frees.
//
// The job runs as the leader of its own process group, recorded in `slot.json`. The slot is released only
// when that whole group is gone, so a job whose helpers outlive it, or that was killed on the way, still
// holds the slot. With no `.agents` folder, or with CI set, the command just runs, as it did before.

import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { constants } from 'node:os'
import { basename, delimiter, join, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { groupMembers, isGroupAlive, processExists, processStart } from './process.mjs'
import { findWorkspace } from './workspace.mjs'

const SELF = fileURLToPath(import.meta.url)
const POLL_MS = Number(process.env.WARPCAD_SLOT_POLL_MS) || 1000 // how often to look at the holder; tests shorten it
const GRACE_MS = Number(process.env.WARPCAD_SLOT_GRACE_MS) || 10000 // wait after SIGINT, and again after SIGTERM
// A Ctrl-C through `npm run` arrives twice: the terminal signals the whole foreground group, and npm forwards
// the signal to its child 1 to 120 ms later. A repeat within this window is the same request, not a demand
// to skip the grace period. A later one moves to the next step at once. Tests shorten it.
const REPEAT_MS = process.env.WARPCAD_SLOT_REPEAT_MS === undefined ? 1000 : Number(process.env.WARPCAD_SLOT_REPEAT_MS)
const GROUP_POLL_MS = 50
const STEPS = ['SIGINT', 'SIGTERM', 'SIGKILL']

/**
 * @typedef {{ label: string, lane: string|null, repo: string, pid: number, start: string|null, since: string }} Holder
 * `pid` is the job's process group leader; `start` is null when `ps` could not say.
 */

/**
 * The recorded slot holder. The record may be stale: check it with `isGroupAlive`.
 * @param {string} agentsDir the `.agents` folder
 * @returns {Holder|null} null when there is no record, or it is corrupt or half-written
 */
export function readHolder(agentsDir) {
  try {
    const h = JSON.parse(readFileSync(join(agentsDir, 'locks', 'slot.json'), 'utf8'))
    if (h && Number.isInteger(h.pid) && h.pid > 1 && (typeof h.start === 'string' || h.start === null)) return h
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
 * Remove the holder record, but only while it still names this job.
 * @param {string} agentsDir
 * @param {number} pid
 * @returns {void}
 */
function clearHolder(agentsDir, pid) {
  if (readHolder(agentsDir)?.pid !== pid) return
  try {
    unlinkSync(join(agentsDir, 'locks', 'slot.json'))
  } catch {
    // already gone
  }
}

/**
 * Split `[--label=x] -- cmd args` into the label and the command.
 * @param {string[]} argv
 * @returns {{ label: string|null, cmd: string[] }}
 */
function parseArgs(argv) {
  const dash = argv.indexOf('--')
  const opts = dash === -1 ? argv : argv.slice(0, dash)
  const cmd = dash === -1 ? [] : argv.slice(dash + 1)
  const label = opts.find((o) => o.startsWith('--label='))?.slice('--label='.length) ?? null
  return { label, cmd }
}

/**
 * Exit code for a finished child: its own, or 128 plus the signal number.
 * @param {number|null} code
 * @param {string|null} signal
 * @returns {number}
 */
function exitCode(code, signal) {
  return code ?? 128 + (constants.signals[signal] ?? 0)
}

/**
 * The environment for a command that holds the slot: WARPCAD_SLOT set, and the caller's own
 * `node_modules/.bin` first on PATH (the script may live in another checkout).
 * @returns {Record<string, string|undefined>}
 */
function slotEnv() {
  // Windows spells it `Path`; a second `PATH` key in the copy would hide the first.
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
  return { ...process.env, WARPCAD_SLOT: '1', [key]: `${join(process.cwd(), 'node_modules', '.bin')}${delimiter}${process.env[key] ?? ''}` }
}

// The characters cmd.exe gives a meaning to; each is escaped with `^`.
const CMD_META = /([()\][%!^"`<>&|;, *?])/g

/**
 * Quote one argument for a `.cmd` shim: quoted for the program's own parser, then escaped twice, because
 * cmd.exe reads the line once and the shim's `%*` makes it read the arguments again.
 * @param {string} arg
 * @returns {string}
 */
function quoteForShim(arg) {
  const quoted = `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`
  return quoted.replace(CMD_META, '^$1').replace(CMD_META, '^$1')
}

/**
 * How to spawn a command without a shell. Off Windows, as given. On Windows the tools in
 * `node_modules/.bin` are `.cmd` shims, which `spawn` cannot start by name: they run through cmd.exe.
 * @param {string[]} cmd command and arguments
 * @param {string} platform a `process.platform` value
 * @param {Record<string, string|undefined>} env the environment the command will get
 * @param {(file: string) => boolean} [found] whether a file exists
 * @returns {{ file: string, args: string[], options: { windowsVerbatimArguments?: boolean } }}
 */
export function spawnPlan(cmd, platform, env, found = existsSync) {
  const [name, ...args] = cmd
  const asGiven = { file: name, args, options: {} }
  if (platform !== 'win32') return asGiven
  const get = (key) => env[Object.keys(env).find((k) => k.toUpperCase() === key)] ?? ''
  const exts = win32.extname(name) ? [''] : (get('PATHEXT') || '.COM;.EXE;.BAT;.CMD').toLowerCase().split(';')
  const dirs = /[\\/]/.test(name) ? [''] : get('PATH').split(';').filter(Boolean)
  const file = dirs.flatMap((d) => exts.map((e) => (d ? win32.join(d, name + e) : name + e))).find((f) => found(f))
  if (!file) return asGiven // spawn reports it
  if (!/\.(cmd|bat)$/i.test(file)) return { file, args, options: {} }
  const line = [file.replace(CMD_META, '^$1'), ...args.map(quoteForShim)].join(' ')
  return { file: get('COMSPEC') || 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], options: { windowsVerbatimArguments: true } }
}

/**
 * Run a command with no slot, forward SIGINT and SIGTERM to it, and exit with its code.
 * @param {string[]} cmd
 * @param {Record<string, string|undefined>} env
 * @returns {void}
 */
function runDirect(cmd, env) {
  const { file, args, options } = spawnPlan(cmd, process.platform, env)
  const child = spawn(file, args, { ...options, stdio: 'inherit', env })
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('error', (err) => {
    process.stderr.write(`slot: cannot run ${cmd[0]}: ${err.message}\n`)
    process.exit(127)
  })
  child.on('exit', (code, signal) => process.exit(exitCode(code, signal)))
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Describe a holder for a waiting line.
 * @param {Holder} h
 * @returns {string}
 */
function describe(h) {
  const t = Date.parse(h.since)
  const min = Number.isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 60000))
  return `${h.lane ?? 'main'} (${h.label}, held ${min} min)`
}

/**
 * A reporter for stalls: a job whose command has ended while processes of its group live on. It names them
 * and says how to stop them, once per job, however often it is asked.
 * @returns {(who: { pid: number, start: string|null, since?: string }|null) => void}
 */
function stallReporter() {
  let reported = 0
  return (who) => {
    if (!who || who.pid === reported || processExists(who.pid) || !isGroupAlive(who)) return
    reported = who.pid
    const members = groupMembers(who.pid).map((m) => `slot:   ${m}\n`)
    process.stderr.write(`slot: job ${who.pid} has ended, but its process group has not\n${members.join('')}slot: stop what is left with: kill -INT -${who.pid}\n`)
  }
}

/**
 * Wait for the slot, run the command in its own process group, and release the slot once the whole group
 * is gone.
 * @param {import('./workspace.mjs').Workspace} ws
 * @param {string} label
 * @param {string[]} cmd
 * @param {string} lockfPath
 * @returns {Promise<void>}
 */
async function hold(ws, label, cmd, lockfPath) {
  const caller = findWorkspace(process.cwd()) ?? ws // lane and repository of the folder that asked
  mkdirSync(join(ws.agentsDir, 'locks'), { recursive: true })
  mkdirSync(join(ws.agentsDir, 'state'), { recursive: true })
  const asked = Date.now()
  const queued = readHolder(ws.agentsDir)
  if (queued && isGroupAlive(queued)) process.stderr.write(`slot: waiting for ${describe(queued)}\n`)
  const noteStall = stallReporter()

  const lockf = spawn(lockfPath, ['-k', join(ws.agentsDir, 'locks', 'slot.lock'), '/bin/cat'], { stdio: ['pipe', 'pipe', 'inherit'] })
  lockf.stdin.on('error', () => {}) // lockf gone: nothing to tell it
  let lockfGone = false
  lockf.on('exit', () => {
    lockfGone = true
  })
  lockf.on('error', (err) => {
    process.stderr.write(`slot: cannot run ${lockfPath}: ${err.message}\n`)
    process.exit(127)
  })

  /** @type {import('node:child_process').ChildProcess|null} */
  let job = null // set once the command is running; before that a signal just ends the wrapper
  let step = -1
  let timer = null
  /** Send the next stop signal to the job's group. */
  const advance = () => {
    step++
    if (step >= STEPS.length || !job?.pid) return
    try {
      process.kill(-job.pid, STEPS[step])
    } catch {
      // the group is gone
    }
    clearTimeout(timer)
    if (step < STEPS.length - 1) timer = setTimeout(advance, GRACE_MS)
  }
  // A closed terminal makes the next write fail (EIO, EPIPE). The stop must still finish.
  process.stderr.on('error', () => {})
  let lastCounted = 0
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      if (job) {
        const now = Date.now()
        if (now - lastCounted < REPEAT_MS) return // the same request again
        lastCounted = now
        return advance()
      }
      lockf.stdin.end()
      lockf.kill('SIGTERM')
      process.exit(128 + constants.signals[sig])
    })
  }

  lockf.stdin.write('go\n')
  // The holder may stall while this wrapper is still queued, so look while waiting.
  const watch = setInterval(() => noteStall(readHolder(ws.agentsDir)), POLL_MS)
  const got = await new Promise((resolve) => {
    lockf.stdout.once('data', () => resolve(true))
    lockf.once('exit', () => resolve(false))
  })
  clearInterval(watch)
  if (!got) {
    process.stderr.write('slot: lockf ended before the slot was free\n')
    process.exit(1)
  }

  // The lock is ours, but a job whose wrapper or lockf was killed may still be running: wait for it.
  let announced = false
  for (;;) {
    const h = readHolder(ws.agentsDir)
    if (!h || !isGroupAlive(h)) break
    if (!announced) {
      process.stderr.write(`slot: waiting for job ${h.pid} of ${describe(h)} to end (stop it with: kill -INT -${h.pid})\n`)
      announced = true
    }
    noteStall(h)
    await sleep(POLL_MS)
  }

  const acquired = Date.now()
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', detached: true, env: slotEnv() })
  job = child
  const ended = new Promise((resolve) => {
    child.on('exit', (code, signal) => resolve({ code: exitCode(code, signal) }))
    child.on('error', (err) => resolve({ code: 127, err }))
  })
  const pid = child.pid
  // Record the job at once, with no start time yet: asking `ps` takes a moment, and until the record exists
  // a running job is unrecorded. The start time is added by a second write.
  const record = { label, lane: caller.lane, repo: caller.repo, pid, start: null, since: new Date(acquired).toISOString() }
  let start = null
  if (pid) {
    writeHolder(ws.agentsDir, record)
    start = processStart(pid)
    if (start !== null && readHolder(ws.agentsDir)?.pid === pid) writeHolder(ws.agentsDir, { ...record, start })
  }
  process.stderr.write(`slot: acquired after ${Math.round((acquired - asked) / 1000)} s\n`)

  const { code, err } = await ended
  if (err) process.stderr.write(`slot: cannot run ${cmd[0]}: ${err.message}\n`)
  if (pid && isGroupAlive({ pid, start })) {
    process.stderr.write('slot: the command ended; waiting for its helper processes\n')
    noteStall({ pid, start })
    while (isGroupAlive({ pid, start })) await sleep(GROUP_POLL_MS)
  }
  clearTimeout(timer)

  try {
    appendFileSync(join(ws.agentsDir, 'state', 'slot-log.ndjson'), `${JSON.stringify({ label, lane: caller.lane, repo: caller.repo, waitedMs: acquired - asked, heldMs: Date.now() - acquired, at: new Date().toISOString() })}\n`)
  } catch {
    // a log failure never changes the job's result
  }
  if (pid) clearHolder(ws.agentsDir, pid)
  lockf.stdin.end()
  if (!lockfGone) await new Promise((r) => lockf.once('exit', r))
  process.exit(code)
}

/**
 * CLI entry.
 * @param {string[]} argv
 * @returns {void}
 */
function main(argv) {
  const { label: given, cmd } = parseArgs(argv)
  if (cmd.length === 0) {
    process.stderr.write('usage: slot.mjs [--label=<name>] -- <command> [args...]\n')
    process.exit(2)
  }
  const ws = process.env.WARPCAD_SLOT ? null : findWorkspace()
  if (!ws) return runDirect(cmd, process.env)
  const lockf = process.env.WARPCAD_LOCKF || '/usr/bin/lockf'
  if (!existsSync(lockf)) {
    process.stderr.write(`slot: ${lockf} not found (lockf), running without the slot\n`)
    return runDirect(cmd, slotEnv())
  }
  hold(ws, given ?? basename(cmd[0]), cmd, lockf)
}

if (process.argv[1] && SELF === realpathSync(process.argv[1])) main(process.argv.slice(2))

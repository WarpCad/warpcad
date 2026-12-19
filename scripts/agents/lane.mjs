// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The one command for agent lanes: node scripts/agents/lane.mjs <subcommand>
//   create <1-4>   make or refresh lanes a1 to a<n>
//   status         what each lane holds, and who has the heavy-work slot
//   numbers        the next free question number and task ids, as JSON
//   next [--skip=id,id]   claim the next task, or resume this lane's own; prints JSON
//   finished       record the branch heads of the caller's task: ready to land
//   fail --why=<text>     give the task up; the branch stays, the lane goes back to main
//   stop --why=<text>     stop every lane;   resume   start them again
//   baseline       in the app's main checkout: record the failures `main` already has, from its stored runs
// The lane and repository come from the folder it is run in, not from where this file is. Every lane is
// allowed to run it without asking, so it must never run a command or a shell string given by its caller.

import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { claimNext, enterClaim, failClaim, fetchLane, finishClaim, laneOf, readClaims, readStop, resumeAll, stopAll, undoClaim } from './claims.mjs'
import { createLanes, laneStatus } from './lanes.mjs'
import { claudeProcess } from './process.mjs'
import { nextNumbers } from './queue.mjs'
import { withLock } from './state.mjs'
import { baseline } from './verdict.mjs'
import { findWorkspace } from './workspace.mjs'

const USAGE = 'usage: lane.mjs create <1-4> | status | numbers | next [--skip=id,id] | finished | fail --why=<text> | stop --why=<text> | resume | baseline\n'

/** Exit codes of `next` other than 0. */
const NEXT_EXIT = { none: 5, stopped: 4 }

/**
 * Where the caller stands: the workspace, lane and repository of the git checkout holding `cwd`.
 * @param {string} [cwd]
 * @returns {import('./workspace.mjs').Workspace|null} null outside a checkout or a workspace
 */
export function callerWorkspace(cwd = process.cwd()) {
  let top
  try {
    top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
  return findWorkspace(top)
}

/**
 * @param {ReturnType<typeof createLanes>} made
 * @returns {string}
 */
function describeMade(made) {
  return made
    .flatMap(({ lane, created, skipped }) => [`${lane}: ready ${created.join(', ') || 'nothing'}`, ...skipped.map((s) => `${lane}: skipped ${s.repo} (${s.why})`)])
    .join('\n')
}

/**
 * @param {object[]} status from `laneStatus`
 * @param {string} agentsDir
 * @returns {string}
 */
function describeStatus(status, agentsDir) {
  const lines = status.slice(0, -1).flatMap(({ lane, repos }) => repos.map((r) => `${lane}  ${r.repo}  ${r.error ? `error: ${r.error}` : `${r.branch || '(detached)'}  ${r.uncommitted} uncommitted, ${r.unlanded} unlanded`}`))
  const { slot } = status.at(-1)
  const claims = readClaims(agentsDir).map((c) => `claim: ${c.key} by ${c.lane} in ${c.repo}, ${c.state}${c.branch ? ` on ${c.branch}` : ''}, last seen ${c.seenAt}`)
  const stop = readStop(agentsDir)
  return [
    ...lines,
    slot ? `slot: held by ${slot.lane ?? 'main'} in ${slot.repo} (${slot.label}, since ${slot.since})` : 'slot: free',
    ...claims,
    stop ? `stopped: ${stop.why} (lane.mjs resume starts every lane again)` : 'running',
  ].join('\n')
}

/**
 * The value of `--<name>=<value>` when it is the only argument, else undefined.
 * @param {string[]} args
 * @param {string} name
 * @returns {string|undefined}
 */
function only(args, name) {
  const prefix = `--${name}=`
  return args.length === 1 && args[0].startsWith(prefix) && args[0].length > prefix.length ? args[0].slice(prefix.length) : undefined
}

/**
 * CLI entry.
 * @param {string[]} argv
 * @returns {Promise<number>} exit code
 */
async function main(argv) {
  const ws = callerWorkspace()
  if (!ws) {
    process.stderr.write('lane: no agents workspace here: run it in a checkout with an .agents folder beside it (and without CI set)\n')
    return 1
  }
  const [command, ...args] = argv
  if (command === 'create' && args.length === 1 && /^[1-4]$/.test(args[0])) {
    // Its own lock: copying and `npm ci` take minutes, and the state lock must stay short.
    const made = await withLock(ws.agentsDir, () => createLanes({ root: ws.root, count: Number(args[0]) }), 'create.lock')
    process.stdout.write(`${describeMade(made)}\n`)
    return made.some((m) => m.skipped.some((s) => s.why.startsWith('failed: '))) ? 1 : 0
  }
  if (command === 'status' && args.length === 0) {
    process.stdout.write(`You are in lane ${ws.lane ?? 'main'}, repository ${ws.repo}.\n${describeStatus(laneStatus({ root: ws.root }), ws.agentsDir)}\n`)
    return 0
  }
  if (command === 'numbers' && args.length === 0) {
    process.stdout.write(`${JSON.stringify(nextNumbers({ root: ws.root, repo: ws.repo }), null, 2)}\n`)
    return 0
  }
  if (command === 'next' && (args.length === 0 || only(args, 'skip'))) {
    const owner = claudeProcess()
    if (!owner) {
      process.stderr.write('lane: CLAUDE_PID is not set, or names no running process: a claim records the Claude session that owns it, so run next from that session\n')
      return 1
    }
    const skip = (only(args, 'skip') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    // Git work in the caller's own clones runs outside the lock, which every session queues on.
    fetchLane(ws)
    const result = await withLock(ws.agentsDir, () => claimNext({ workspace: ws, owner, skip }))
    try {
      enterClaim({ workspace: ws, result })
    } catch (e) {
      await withLock(ws.agentsDir, () => undoClaim({ workspace: ws, result }))
      throw e
    }
    const { previous, ...shown } = result
    process.stdout.write(`${JSON.stringify(shown, null, 2)}\n`)
    return NEXT_EXIT[result.kind] ?? 0
  }
  if (command === 'finished' && args.length === 0) {
    const claim = await withLock(ws.agentsDir, () => finishClaim({ workspace: ws }))
    process.stdout.write(`${claim.key} finished${Object.keys(claim.shas).length ? `: ${Object.entries(claim.shas).map(([r, sha]) => `${r} ${sha.slice(0, 12)}`).join(', ')}` : ''}\n`)
    return 0
  }
  if (command === 'fail' && only(args, 'why')) {
    const { claim, stopped } = await withLock(ws.agentsDir, () => failClaim({ workspace: ws, why: only(args, 'why') }))
    process.stdout.write(`${claim.key} released${claim.branch ? `; its work stays on ${claim.branch}` : ''}\n`)
    if (stopped) process.stdout.write('two failures in a row: every lane is stopped until lane.mjs resume\n')
    return 0
  }
  if (command === 'stop' && only(args, 'why')) {
    await withLock(ws.agentsDir, () => stopAll({ agentsDir: ws.agentsDir, why: only(args, 'why'), by: `${laneOf(ws)}/${ws.repo}` }))
    process.stdout.write('every lane is stopped until lane.mjs resume\n')
    return 0
  }
  if (command === 'resume' && args.length === 0) {
    await withLock(ws.agentsDir, () => resumeAll(ws.agentsDir))
    process.stdout.write('every lane may take tasks again\n')
    return 0
  }
  if (command === 'baseline' && args.length === 0) {
    // Not from a lane: the list excuses failures at landing, so only the owner's main checkout sets it.
    if (ws.lane || ws.repo !== 'warpcad') {
      process.stderr.write('lane: run baseline in the main checkout of warpcad, not in a lane or another repository\n')
      return 1
    }
    const { known, notes } = await withLock(ws.agentsDir, () => baseline({ workspace: ws }))
    const lines = Object.entries(known).flatMap(([suite, names]) => [`${suite}: ${names.length} known failure(s)`, ...names.map((n) => `  ${n}`)])
    process.stdout.write(`${[...lines, ...notes].join('\n')}\n`)
    return 0
  }
  process.stderr.write(USAGE)
  return 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    process.exitCode = await main(process.argv.slice(2))
  } catch (e) {
    process.stderr.write(`lane: ${e.message}\n`)
    process.exitCode = 1
  }
}

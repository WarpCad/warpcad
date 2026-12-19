// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The one command for agent lanes: node scripts/agents/lane.mjs <subcommand>
//   create <1-4>   make or refresh lanes a1 to a<n>
//   status         what each lane holds, and who has the heavy-work slot
//   numbers        the next free question number and task ids, as JSON
// The lane and repository come from the folder it is run in, not from where this file is. Every lane is
// allowed to run it without asking, so it must never run a command or a shell string given by its caller.

import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createLanes, laneStatus } from './lanes.mjs'
import { nextNumbers } from './queue.mjs'
import { withLock } from './state.mjs'
import { findWorkspace } from './workspace.mjs'

const USAGE = 'usage: lane.mjs create <1-4> | status | numbers\n'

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
 * @returns {string}
 */
function describeStatus(status) {
  const lines = status.slice(0, -1).flatMap(({ lane, repos }) => repos.map((r) => `${lane}  ${r.repo}  ${r.error ? `error: ${r.error}` : `${r.branch || '(detached)'}  ${r.uncommitted} uncommitted, ${r.unlanded} unlanded`}`))
  const { slot } = status.at(-1)
  return [...lines, slot ? `slot: held by ${slot.lane ?? 'main'} in ${slot.repo} (${slot.label}, since ${slot.since})` : 'slot: free'].join('\n')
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
    process.stdout.write(`You are in lane ${ws.lane ?? 'main'}, repository ${ws.repo}.\n${describeStatus(laneStatus({ root: ws.root }))}\n`)
    return 0
  }
  if (command === 'numbers' && args.length === 0) {
    process.stdout.write(`${JSON.stringify(nextNumbers({ root: ws.root, repo: ws.repo }), null, 2)}\n`)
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

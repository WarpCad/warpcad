// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The one command for agent lanes: node scripts/agents/lane.mjs <subcommand>
//   create <1-4>   make or refresh lanes a1 to a<n>
//   status         what each lane holds, and who has the heavy-work slot
//   numbers        the next free question number and task ids, as JSON
//   next [--skip=id,id]   claim the next task, or resume this lane's own; prints JSON
//   finished       record the branch heads of the caller's task: ready to land
//   fail --why=<text>     give the task up; the branch stays, the lane goes back to main, and its roadmap rows
//                         are marked ⚠ on main under the landing turn (waiting for it 5 minutes at most)
//   stop --why=<text>     stop every lane;   resume   start them again
//   baseline       in the app's main checkout: record the failures `main` already has, from its stored runs
//   land begin [--wait]   take the landing turn; in a lane, rebase on main and squash to staged changes
//   land check     run the landing checks; prints the Known-failures: trailer lines for the commit
//   land finish    fast-forward main in each main checkout and release the claim and the turn
//   land abort     give up the turn, keeping the work
//   ledger --message-file=<path> -- <paths…>   commit only those paths, under the turn: in a main checkout there;
//                         in a lane, bookkeeping on the clone's main, fast-forwarded into the main checkout
//   batch [start --size=<n> --cap-hours=<h> | done --id=<id> | waiting --id=<id> | failed --id=<id> --why=<text>
//         [--branch=<b>] | owe --what=<text> | paid | end --because=<text>]   this lane's /run-todos batch
// Exit codes: 0 done; 1 error; 2 rebase conflict; 3 waiting on the owner's uncommitted edits; 4 stopped;
// 5 nothing eligible; 6 new test failures.
// The lane and repository come from the folder it is run in, not from where this file is. Every lane is
// allowed to run it without asking, so it must never run a command or a shell string given by its caller.

import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { BATCH_ACTIONS, changeBatch, parseBatch, readBatch } from './batch.mjs'
import { catchUp, failClaim, finishClaim, laneClaims, laneOf, readClaims, readStop, readUnmarked, resumeAll, stopAll, takeNext } from './claims.mjs'
import { dropTurn, FAIL_WAIT_MS, landAbort, landBegin, landCheck, LandExit, landFinish, ledger, markFailed, POLL_MS, readTurn } from './landing.mjs'
import { createLanes, laneStatus } from './lanes.mjs'
import { claudeProcess } from './process.mjs'
import { nextNumbers } from './queue.mjs'
import { withLock } from './state.mjs'
import { baseline } from './verdict.mjs'
import { findWorkspace } from './workspace.mjs'

const USAGE =
  'usage: lane.mjs create <1-4> | status | numbers | next [--skip=id,id] | finished | fail --why=<text> | stop --why=<text> | resume | baseline\n' +
  '       | land begin [--wait] | land check | land finish | land abort | ledger --message-file=<path> -- <paths…>\n' +
  `       | batch [${Object.keys(BATCH_ACTIONS).join(' | ')} …]\n`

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
  const claims = readClaims(agentsDir).map((c) => `claim: ${c.key} by ${c.lane} in ${c.repo}, ${c.state}${c.branch ? ` on ${c.branch}` : ''}${c.blockedBy?.length ? `, waiting on ${c.blockedBy.join(', ')}` : ''}${c.landed?.length ? `, landed in ${c.landed.join(', ')}` : ''}, last seen ${c.seenAt}${Object.entries(c.adoptErrors ?? {}).map(([l, why]) => `; cannot be adopted by ${l}: ${why}`).join('')}`)
  // Until next sees its row is no longer ▶ Ready, which a landing that pays the owed mark also does.
  const failed = Object.values(readUnmarked(agentsDir)).map((u) => `failed: ${u.key} in ${u.lane}, its ⚠ mark not made yet (${u.why}); next passes over it while its row is ▶ Ready`)
  const stop = readStop(agentsDir)
  const turn = readTurn(agentsDir)
  return [
    ...lines,
    slot ? `slot: held by ${slot.lane ?? 'main'} in ${slot.repo} (${slot.label}, since ${slot.since})` : 'slot: free',
    turn ? `landing turn: held by ${turn.lane} in ${turn.repo} for ${turn.key ?? 'a ledger commit'}, since ${turn.since}` : 'landing turn: free',
    ...claims,
    ...failed,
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
 * The landing commands. Each needs the Claude session that runs it, from CLAUDE_PID.
 * @param {import('./workspace.mjs').Workspace} ws
 * @param {'land'|'ledger'} command
 * @param {string[]} args
 * @returns {Promise<number>} exit code
 */
async function land(ws, command, args) {
  const [sub, ...rest] = args
  const known = command === 'ledger' ? args.length >= 3 && args[0].startsWith('--message-file=') && args[1] === '--' : (['check', 'finish', 'abort'].includes(sub) && rest.length === 0) || (sub === 'begin' && (rest.length === 0 || (rest.length === 1 && rest[0] === '--wait')))
  if (!known) {
    process.stderr.write(USAGE)
    return 1
  }
  const owner = claudeProcess()
  if (!owner) {
    process.stderr.write('lane: CLAUDE_PID is not set, or names no running process: the landing turn belongs to the Claude session that takes it, so run this from that session\n')
    return 1
  }
  const opts = { workspace: ws, owner, lock: (fn) => withLock(ws.agentsDir, fn) }
  const log = (line) => process.stderr.write(`${line}\n`)
  // Test-only: a shorter wait between looks at the turn.
  const pollMs = Number(process.env.WARPCAD_LAND_POLL_MS) || POLL_MS
  const print = (lines) => lines.length && process.stdout.write(`${lines.join('\n')}\n`)
  if (command === 'ledger') {
    const sha = await ledger({ ...opts, cwd: process.cwd(), messageFile: args[0].slice('--message-file='.length), paths: args.slice(2), pollMs, log })
    print([`committed ${sha.slice(0, 12)}: ${args.slice(2).join(', ')}`])
  } else if (sub === 'begin') {
    const { turn, repos } = await landBegin({ ...opts, wait: rest[0] === '--wait', pollMs, log })
    print([
      `landing turn taken for ${turn.key}, since ${turn.since}`,
      ...(repos.length ? [`rebased on main and squashed to staged changes: ${repos.join(', ')}`] : []),
      'start the full test run now: a run begun before the turn does not count',
    ])
  } else if (sub === 'check') {
    const { lines, trailer } = await landCheck(opts)
    print([...lines, ...(trailer.length ? ['add these lines to the commit message:', ...trailer] : ['no Known-failures: trailer is needed'])])
  } else if (sub === 'finish') {
    // Test-only: end the process after that many steps, to prove each step can be repeated.
    const { lines } = await landFinish({ ...opts, crashAfter: Number(process.env.WARPCAD_LAND_CRASH_AFTER) || 0 })
    print(lines)
  } else {
    await landAbort(opts)
    print(['the landing turn is free; the work stays on the branch'])
  }
  return 0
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
    const result = await takeNext({ workspace: ws, owner, skip, lock: (fn) => withLock(ws.agentsDir, fn) })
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
    const { claim, stopped, freed } = await withLock(ws.agentsDir, () => {
      const failed = failClaim({ workspace: ws, why: only(args, 'why') })
      return { ...failed, freed: dropTurn(ws, failed.claim.key) }
    })
    process.stdout.write(`${claim.key} released${claim.branch ? `; its work stays on ${claim.branch}` : ''}${freed ? '; the landing turn is free' : ''}\n`)
    // The ⚠ mark never makes `fail` fail: whatever stops it, the line says the mark is owed.
    let mark
    try {
      const owner = claudeProcess()
      // Test-only overrides: a shorter poll, and a shorter bound on the wait for the turn.
      const pollMs = Number(process.env.WARPCAD_LAND_POLL_MS) || POLL_MS
      const maxWaitMs = Number(process.env.WARPCAD_FAIL_WAIT_MS) || FAIL_WAIT_MS
      mark = owner
        ? await markFailed({ workspace: ws, owner, lock: (fn) => withLock(ws.agentsDir, fn), claim, why: only(args, 'why'), pollMs, maxWaitMs, log: (l) => process.stderr.write(`${l}\n`) })
        : { line: `the ⚠ mark for ${claim.id} was not made (CLAUDE_PID is not set): it is owed to the next landing` }
    } catch (e) {
      mark = { line: `the ⚠ mark for ${claim.id} was not made (${e.message}): it is owed to the next landing` }
    }
    process.stdout.write(`${mark.line}\n`)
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
  if (command === 'land' || command === 'ledger') return land(ws, command, args)
  if (command === 'batch') {
    const lane = laneOf(ws)
    if (args.length === 0) {
      process.stdout.write(`${JSON.stringify(readBatch(ws.agentsDir, lane), null, 2)}\n`)
      return 0
    }
    const { action, values } = parseBatch(args)
    const batch = await withLock(ws.agentsDir, () => changeBatch({ agentsDir: ws.agentsDir, lane, action, values }))
    process.stdout.write(`${JSON.stringify(batch, null, 2)}\n`)
    if (action === 'end' && ws.lane) {
      // A finished batch leaves the lane on the owner's latest main, and says what main still lacks.
      if (!laneClaims(ws.agentsDir, lane).length) catchUp(ws.agentsDir, lane)
      if (batch.owed.length) {
        process.stdout.write(
          `not on main yet: ${batch.owed.length} owed edit(s). With no landing to carry them, make them now in this clone on main and run lane.mjs ledger --message-file=<file> -- <paths>, then lane.mjs batch paid\n`,
        )
      }
    }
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
    process.exitCode = e instanceof LandExit ? e.code : 1
  }
}

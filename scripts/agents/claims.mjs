// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Claims: which session owns which backlog task, kept as `claims/<key>.json` under `.agents`. A claim
// belongs to a lane and a repository (the folder the session runs in): a main checkout's lane is `main`.
// While the Claude process that made a claim is alive the claim never expires. Once it is gone the claim
// is held for 90 minutes from its last sign of life, so the lane can be reopened and carry on; after that
// another lane may land its finished work or start its unfinished work again.
//
// Also the failure streak and the stop switch: two failures in a row across all lanes stop every lane.
//
// Every function that changes state expects its caller to hold the state lock (`withLock`).

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { REPOS } from './lanes.mjs'
import { isAlive } from './process.mjs'
import { doneIds, pickNext, readQueue } from './queue.mjs'
import { readState, writeState } from './state.mjs'

/**
 * @typedef {import('./workspace.mjs').Workspace} Workspace
 * @typedef {{ pid: number, start: string }} Owner
 * @typedef {{ key: string, id: string, repo: string, title: string, model: string, file: string, files: string[],
 *   lane: string, branch: string|null, owner: Owner, claimedAt: string, seenAt: string,
 *   state: 'working' | 'finished' | 'waiting', shas: Record<string, string>, landed: string[],
 *   blockedBy?: string[] }} Claim
 * @typedef {{ kind: 'resume' | 'adopt' | 'new' | 'none' | 'stopped', claim?: Claim, passed?: object[], why?: string,
 *   from?: string, blockedBy?: string[], previous?: Claim }} NextResult
 */

/** How long a dead session's claim is kept for it. */
export const HOLD_MS = 90 * 60 * 1000

const STOP = 'state/stop.json'
const FAILURES = 'state/failures.json'
const NUMBERS = 'state/branch-numbers.json'

/** An error that `lane.mjs` reports as it is, with exit code 1. */
export class LaneError extends Error {}

/**
 * @param {Workspace} ws
 * @returns {string} the caller's lane, `main` in a main checkout
 */
export const laneOf = (ws) => ws.lane ?? 'main'

/**
 * @param {string} cwd
 * @param {...string} args
 * @returns {string} trimmed standard output
 */
function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/**
 * Every claim, in key order.
 * @param {string} agentsDir
 * @returns {Claim[]}
 */
export function readClaims(agentsDir) {
  const dir = join(agentsDir, 'claims')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((n) => readState(agentsDir, `claims/${n}`, null))
    .filter(Boolean)
}

/**
 * @param {string} agentsDir
 * @param {Claim} claim
 * @returns {void}
 */
function writeClaim(agentsDir, claim) {
  writeState(agentsDir, `claims/${claim.key}.json`, claim)
}

/**
 * @param {string} agentsDir
 * @param {string} key
 * @returns {void}
 */
export function deleteClaim(agentsDir, key) {
  rmSync(join(agentsDir, 'claims', `${key}.json`), { force: true })
}

/**
 * @param {Claim} claim
 * @returns {boolean} true while the Claude process that owns it runs
 */
export function ownerAlive(claim) {
  return isAlive(claim.owner ? { pid: claim.owner.pid, start: claim.owner.start } : null)
}

/**
 * Whether a claim is still kept from other lanes: its owner is alive, or died less than 90 minutes ago
 * (counted from its last sign of life).
 * @param {Claim} claim
 * @param {number} now
 * @returns {boolean}
 */
export function isHeld(claim, now) {
  return now - Date.parse(claim.seenAt) < HOLD_MS || ownerAlive(claim) // the cheap test first: ownerAlive runs ps
}

/**
 * The claims of one lane, in any repository.
 * @param {string} agentsDir
 * @param {string} lane
 * @returns {Claim[]}
 */
export function laneClaims(agentsDir, lane) {
  return readClaims(agentsDir).filter((c) => c.lane === lane)
}

/**
 * @param {Claim[]} claims
 * @param {Workspace} ws
 * @returns {Claim[]} the caller's own claims: same lane and same repository
 */
const ownClaims = (claims, ws) => claims.filter((c) => c.lane === laneOf(ws) && c.repo === ws.repo)

/**
 * The caller's claim in progress: working or finished, not waiting.
 * @param {Claim[]} claims
 * @param {Workspace} ws
 * @returns {Claim|undefined}
 */
const current = (claims, ws) => {
  const own = ownClaims(claims, ws)
  return own.find((c) => c.state === 'working') ?? own.find((c) => c.state === 'finished')
}

/**
 * @param {string} agentsDir
 * @param {string} lane a numbered lane
 * @returns {{ repo: string, dir: string }[]} the clones the lane holds
 */
function laneRepos(agentsDir, lane) {
  return REPOS.map((r) => ({ repo: r.dir, dir: join(agentsDir, lane, r.dir) })).filter((r) => existsSync(join(r.dir, '.git')))
}

/**
 * @param {{ repo: string, dir: string }[]} repos
 * @returns {string[]} uncommitted files, as `<repository>/<path>`
 */
function uncommitted(repos) {
  return repos.flatMap(({ repo, dir }) => {
    // Not trimmed: each entry starts with a two-letter status that may begin with a space.
    const out = execFileSync('git', ['--no-optional-locks', 'status', '--porcelain', '-z'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    const entries = out.split('\0').filter(Boolean)
    const files = []
    for (let i = 0; i < entries.length; i++) {
      files.push(`${repo}/${entries[i].slice(3)}`)
      if (/^[RC]/.test(entries[i])) i += 1 // a rename's or copy's old name follows
    }
    return files
  })
}

/**
 * Refuse to switch branches over uncommitted work.
 * @param {{ repo: string, dir: string }[]} repos
 * @param {string} doing what would switch, for the message
 * @returns {void}
 */
function requireClean(repos, doing) {
  const files = uncommitted(repos)
  if (files.length) throw new LaneError(`${doing} needs every repository of the lane committed; uncommitted: ${files.join(', ')}`)
}

/**
 * @param {string} dir
 * @param {string} branch
 * @returns {boolean}
 */
const hasBranch = (dir, branch) => {
  try {
    git(dir, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`)
    return true
  } catch {
    return false
  }
}

/**
 * A branch name the lane has not used for this task: `lane/<key>-<n>`, with `n` one past any used before.
 * @param {string} agentsDir
 * @param {string} key
 * @param {{ dir: string }[]} repos
 * @param {string|null} old the branch of an earlier claim of this key
 * @returns {string}
 */
function newBranch(agentsDir, key, repos, old) {
  const numbers = readState(agentsDir, NUMBERS, {})
  const before = Number(old?.match(/-(\d+)$/)?.[1] ?? 0)
  let n = Math.max(numbers[key] ?? 0, before) + 1
  while (repos.some(({ dir }) => hasBranch(dir, `lane/${key}-${n}`))) n += 1
  writeState(agentsDir, NUMBERS, { ...numbers, [key]: n })
  return `lane/${key}-${n}`
}

/**
 * Put a lane's clones that are on `branch`, and clean, back on `main`, so a refresh can bring them up to
 * date. The branch itself is kept.
 * @param {string} agentsDir
 * @param {string} lane
 * @param {string|null} branch
 * @returns {void}
 */
function backToMain(agentsDir, lane, branch) {
  if (!branch || lane === 'main') return
  for (const { dir } of laneRepos(agentsDir, lane)) {
    if (git(dir, 'branch', '--show-current') !== branch) continue
    if (git(dir, '--no-optional-locks', 'status', '--porcelain')) continue
    git(dir, 'switch', '--quiet', 'main')
  }
}

/**
 * @param {string} agentsDir
 * @returns {{ why: string, at: string, by: string }|null} the stop switch, when it is on
 */
export function readStop(agentsDir) {
  return readState(agentsDir, STOP, null)
}

/**
 * Stop every lane: `next` gives `stopped` until `resumeAll`.
 * @param {{ agentsDir: string, why: string, by: string, now?: number }} opts `by` names who stopped it
 * @returns {void}
 */
export function stopAll({ agentsDir, why, by, now = Date.now() }) {
  writeState(agentsDir, STOP, { why, by, at: new Date(now).toISOString() })
}

/**
 * Turn the stop switch off and forget the failure streak.
 * @param {string} agentsDir
 * @returns {void}
 */
export function resumeAll(agentsDir) {
  rmSync(join(agentsDir, STOP), { force: true })
  resetFailures(agentsDir)
}

/**
 * Forget the failure streak. A landing calls this: a task that lands shows `main` is not broken.
 * @param {string} agentsDir
 * @returns {void}
 */
export function resetFailures(agentsDir) {
  writeState(agentsDir, FAILURES, { streak: [] })
}

/**
 * Fetch `origin` in every clone of the caller's lane. It moves only remote-tracking refs, so it needs no
 * lock: `lane.mjs next` calls it before taking the lock, which keeps the lock short.
 * @param {Workspace} ws
 * @returns {void}
 */
export function fetchLane(ws) {
  if (!ws.lane) return
  for (const { dir } of laneRepos(ws.agentsDir, ws.lane)) git(dir, 'fetch', '--quiet', 'origin')
}

/**
 * Pick the caller's next task and claim it, or give back the one it already holds.
 * Order: refuse a second session in a numbered lane; the stop switch; the caller's own claim (`resume`);
 * the waiting limit; a dead lane's finished work (`adopt`); the first eligible task (`new`).
 * It only records the claim, under the caller's lock; `enterClaim` then switches the lane's clones.
 * @param {{ workspace: Workspace, owner: Owner, skip?: string[], now?: number }} opts
 * @returns {NextResult} `previous` is the claim this one replaced, if any
 */
export function claimNext({ workspace: ws, owner, skip = [], now = Date.now() }) {
  const { agentsDir, root } = ws
  const lane = laneOf(ws)
  const stamp = new Date(now).toISOString()
  const claims = readClaims(agentsDir)

  // One session per lane: another repository's claim in this lane means the session belongs there.
  if (ws.lane) {
    const other = claims.find((c) => c.lane === lane && c.repo !== ws.repo)
    if (other) {
      if (ownerAlive(other)) throw new LaneError(`lane ${lane} is in use by a live session in ${other.repo}`)
      throw new LaneError(`lane ${lane} has unfinished ${other.repo} work: open the session in .agents/${lane}/${other.repo}`)
    }
  }

  const stop = readStop(agentsDir)
  if (stop) return { kind: 'stopped', why: stop.why }

  const mine = current(claims, ws)
  if (mine) {
    const claim = { ...mine, owner, seenAt: stamp }
    writeClaim(agentsDir, claim)
    return { kind: 'resume', claim }
  }

  const waiting = ownClaims(claims, ws).filter((c) => c.state === 'waiting')
  if (waiting.length >= 2) {
    const blockedBy = [...new Set(waiting.flatMap((c) => c.blockedBy ?? []))]
    return {
      kind: 'none',
      blockedBy,
      why: `${waiting.length} tasks are waiting to land (${waiting.map((c) => c.key).join(', ')}), blocked by uncommitted edits to ${blockedBy.join(', ') || 'files not recorded'}: ask the owner to commit or drop them`,
    }
  }

  const repos = ws.lane ? laneRepos(agentsDir, lane) : []
  const held = new Set(claims.filter((c) => isHeld(c, now)).map((c) => c.key))
  const free = claims.filter((c) => !held.has(c.key))

  // A dead lane's finished branch is landed here, not redone. Only a numbered lane can take one in.
  const finished = ws.lane && free.find((c) => c.repo === ws.repo && c.lane !== lane && c.state !== 'working' && c.branch && Object.keys(c.shas ?? {}).length)
  if (finished) {
    requireClean(repos, 'adopting finished work')
    const missing = Object.keys(finished.shas).filter((repo) => !repos.some((r) => r.repo === repo))
    if (missing.length) throw new LaneError(`lane ${lane} has no ${missing.join(', ')} clone to take ${finished.key} into: run lane.mjs create`)
    const claim = { ...finished, lane, owner, seenAt: stamp, state: 'finished' }
    writeClaim(agentsDir, claim)
    return { kind: 'adopt', claim, from: finished.lane, previous: finished }
  }

  // A dead lane's unfinished claim no longer holds its task or its files.
  const holding = claims.filter((c) => c.state !== 'working' || held.has(c.key))
  const { task, passed } = pickNext({
    tasks: readQueue({ root, repo: ws.repo }),
    doneIds: doneIds({ root, repo: ws.repo }),
    claims: holding,
    skip,
  })
  if (!task) return { kind: 'none', passed, why: 'no task is eligible now' }

  const old = claims.find((c) => c.key === task.key)
  let branch = null
  if (ws.lane) {
    requireClean(repos, 'starting a task')
    branch = newBranch(agentsDir, task.key, repos, old?.branch ?? null)
  }
  /** @type {Claim} */
  const claim = {
    key: task.key,
    id: task.id,
    repo: ws.repo,
    title: task.title,
    model: task.model,
    file: task.file,
    files: task.files,
    lane,
    branch,
    owner,
    claimedAt: stamp,
    seenAt: stamp,
    state: 'working',
    shas: {},
    landed: [],
  }
  writeClaim(agentsDir, claim)
  return { kind: 'new', claim, passed, ...(old ? { previous: old } : {}) }
}

/**
 * Put the caller's lane on the branch of a claim `claimNext` just made, without the state lock: the clones
 * are the caller's own. A new task's branch starts from `origin/main` as `fetchLane` left it; adopted work
 * is fetched from the dead lane's folder. The dead lane's clones go back to `main` where they are clean.
 * @param {{ workspace: Workspace, result: NextResult }} opts
 * @returns {void}
 */
export function enterClaim({ workspace: ws, result }) {
  const { kind, claim, previous } = result
  if (!ws.lane || (kind !== 'new' && kind !== 'adopt')) return
  const repos = laneRepos(ws.agentsDir, ws.lane)
  const switched = []
  try {
    if (kind === 'new') {
      for (const { dir } of repos) {
        git(dir, 'switch', '--quiet', '--no-track', '-c', claim.branch, 'refs/remotes/origin/main')
        switched.push(dir)
      }
    } else {
      for (const [repo, sha] of Object.entries(claim.shas)) {
        const dir = join(ws.agentsDir, ws.lane, repo)
        if (!hasBranch(dir, claim.branch)) {
          git(dir, 'fetch', '--quiet', join(ws.agentsDir, previous.lane, repo), claim.branch)
          git(dir, 'branch', '--no-track', claim.branch, sha)
        } else if (git(dir, 'rev-parse', claim.branch) !== sha) {
          throw new LaneError(`${repo} in lane ${ws.lane} already has a different ${claim.branch}`)
        }
      }
      for (const repo of Object.keys(claim.shas)) {
        const dir = join(ws.agentsDir, ws.lane, repo)
        git(dir, 'switch', '--quiet', claim.branch)
        switched.push(dir)
      }
    }
  } catch (e) {
    for (const dir of switched) git(dir, 'switch', '--quiet', 'main')
    throw e
  }
  if (previous) backToMain(ws.agentsDir, previous.lane, previous.branch)
}

/**
 * Take back a claim whose lane could not be entered: the claim as it was before, or none. Needs the lock.
 * @param {{ workspace: Workspace, result: NextResult }} opts
 * @returns {void}
 */
export function undoClaim({ workspace: ws, result }) {
  const { claim, previous } = result
  if (!claim) return
  const now = readState(ws.agentsDir, `claims/${claim.key}.json`, null)
  if (!now || now.lane !== claim.lane || now.owner?.pid !== claim.owner.pid) return // no longer ours
  if (previous) writeClaim(ws.agentsDir, previous)
  else deleteClaim(ws.agentsDir, claim.key)
}

/**
 * The caller's claim in progress, or an error saying there is none.
 * @param {Workspace} ws
 * @returns {Claim}
 */
function requireCurrent(ws) {
  const claim = current(readClaims(ws.agentsDir), ws)
  if (!claim) throw new LaneError(`lane ${laneOf(ws)} holds no task in ${ws.repo}: run lane.mjs next`)
  return claim
}

/**
 * Mark the caller's task finished, recording the head of its branch in every repository it changed.
 * @param {{ workspace: Workspace, now?: number }} opts
 * @returns {Claim}
 */
export function finishClaim({ workspace: ws, now = Date.now() }) {
  const claim = requireCurrent(ws)
  const shas = {}
  if (ws.lane) {
    const repos = laneRepos(ws.agentsDir, ws.lane)
    requireClean(repos, 'finishing')
    for (const { repo, dir } of repos) {
      if (!hasBranch(dir, claim.branch)) continue
      if (Number(git(dir, 'rev-list', '--count', `refs/remotes/origin/main..refs/heads/${claim.branch}`)) > 0) shas[repo] = git(dir, 'rev-parse', claim.branch)
    }
    if (!Object.keys(shas).length) throw new LaneError(`nothing is committed on ${claim.branch}: commit the work first`)
  }
  const done = { ...claim, state: 'finished', shas, seenAt: new Date(now).toISOString() }
  writeClaim(ws.agentsDir, done)
  return done
}

/**
 * Give up the caller's task: the claim goes, its branch stays in the clone, and the lane goes back to
 * `main`. Two failures in a row, in any lanes, stop every lane.
 * @param {{ workspace: Workspace, why: string, now?: number }} opts
 * @returns {{ claim: Claim, stopped: boolean }}
 */
export function failClaim({ workspace: ws, why, now = Date.now() }) {
  const claim = requireCurrent(ws)
  const lane = laneOf(ws)
  if (ws.lane) {
    const repos = laneRepos(ws.agentsDir, lane)
    const files = uncommitted(repos)
    if (files.length) throw new LaneError(`commit the work first (git commit -m "wip: ${claim.id}"), so the branch keeps it; uncommitted: ${files.join(', ')}`)
  }
  backToMain(ws.agentsDir, lane, claim.branch)
  deleteClaim(ws.agentsDir, claim.key)
  const { streak } = readState(ws.agentsDir, FAILURES, { streak: [] })
  const next = [...streak, { key: claim.key, lane, repo: ws.repo, why, at: new Date(now).toISOString() }]
  writeState(ws.agentsDir, FAILURES, { streak: next })
  const stopped = next.length >= 2
  if (stopped) {
    const [a, b] = next.slice(-2)
    stopAll({ agentsDir: ws.agentsDir, why: `two failures in a row, which points to a broken main: ${a.key} in ${a.lane} (${a.why}), then ${b.key} in ${b.lane} (${b.why})`, by: `${lane}/${ws.repo}`, now })
  }
  return { claim, stopped }
}

/**
 * Record a sign of life on the caller's claim in progress. Does nothing when it holds none.
 * @param {{ workspace: Workspace, now?: number }} opts
 * @returns {Claim|null}
 */
export function touchClaim({ workspace: ws, now = Date.now() }) {
  const claim = current(readClaims(ws.agentsDir), ws)
  if (!claim) return null
  const seen = { ...claim, seenAt: new Date(now).toISOString() }
  writeClaim(ws.agentsDir, seen)
  return seen
}

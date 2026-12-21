// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Claims: which session owns which backlog task, kept as `claims/<key>.json` under `.agents`. A claim
// belongs to a lane and a repository (the folder the session runs in): a main checkout's lane is `main`.
// While the Claude process that made a claim is alive the claim never expires. Once it is gone the claim
// is held for 90 minutes from its last sign of life, so the lane can be reopened and carry on; after that
// another lane may land its finished work or start its unfinished work again.
//
// Also the failure streak and the stop switch: two failures in a row across all lanes stop every lane. And
// the failed tasks whose ⚠ mark is not made yet: `next` passes over each while its row is still ▶ Ready.
//
// Every function that changes state expects its caller to hold the state lock (`withLock`).

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { REPOS } from './lanes.mjs'
import { isAlive } from './process.mjs'
import { doneIds, pickNext, readQueue, sameQueue } from './queue.mjs'
import { NEEDS_OWNER } from './queue-step.mjs'
import { readState, writeState } from './state.mjs'

/**
 * @typedef {import('./workspace.mjs').Workspace} Workspace
 * @typedef {{ pid: number, start: string }} Owner
 * @typedef {{ key: string, id: string, repo: string, title: string, model: string, file: string, files: string[],
 *   lane: string, branch: string|null, owner: Owner, claimedAt: string, seenAt: string,
 *   state: 'working' | 'finished' | 'waiting', shas: Record<string, string>, landed: string[],
 *   blockedBy?: string[], from?: string, adoptErrors?: Record<string, string> }} Claim
 * @typedef {{ kind: 'resume' | 'adopt' | 'new' | 'none' | 'stopped', claim?: Claim, passed?: object[], why?: string,
 *   from?: string, blockedBy?: string[], previous?: Claim, retry?: boolean }} NextResult `retry` marks a waiting
 *   task whose blocking edits are gone: it is finished work to land again
 */

/** How long a dead session's claim is kept for it. */
export const HOLD_MS = 90 * 60 * 1000

const STOP = 'state/stop.json'
const FAILURES = 'state/failures.json'
const NUMBERS = 'state/branch-numbers.json'

/**
 * @typedef {{ key: string, id: string, repo: string, lane: string, branch: string|null, why: string, at: string }} Unmarked
 * a failed task whose roadmap row may still be ▶ Ready
 */
const UNMARKED = 'state/unmarked.json'

/** An error that `lane.mjs` reports as it is, with exit code 1. */
export class LaneError extends Error {}

/**
 * @param {Workspace} ws
 * @returns {string} the caller's lane, `main` in a main checkout
 */
export const laneOf = (ws) => ws.lane ?? 'main'

/**
 * The environment for git: messages in English, since some are read. Built per call, from the environment as it is then.
 * @returns {NodeJS.ProcessEnv}
 */
export const gitEnv = () => ({ ...process.env, LC_ALL: 'C' })

/**
 * @param {string} cwd
 * @param {...string} args
 * @returns {string} trimmed standard output
 */
function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: gitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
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
export function writeClaim(agentsDir, claim) {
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
export function laneRepos(agentsDir, lane) {
  return REPOS.map((r) => ({ repo: r.dir, dir: join(agentsDir, lane, r.dir) })).filter((r) => existsSync(join(r.dir, '.git')))
}

/**
 * @param {{ repo: string, dir: string }[]} repos
 * @returns {string[]} uncommitted files, as `<repository>/<path>`
 */
export function uncommitted(repos) {
  return repos.flatMap(({ repo, dir }) => {
    // Not trimmed: each entry starts with a two-letter status that may begin with a space. The clones are the
    // caller's own, so status may refresh the index: without that, every call re-reads each LFS picture
    // through git-lfs.
    const out = execFileSync('git', ['status', '--porcelain', '-z'], { cwd: dir, env: gitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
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
export const hasBranch = (dir, branch) => {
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
 * Put the caller's clones that are on `branch`, and clean, back on `main`, so a refresh can bring them up
 * to date. The branch itself is kept. Best effort: `create` also takes a clean clone off a released branch.
 * @param {string} agentsDir
 * @param {string} lane
 * @param {string|null} branch
 * @returns {void}
 */
function backToMain(agentsDir, lane, branch) {
  if (!branch || lane === 'main') return
  for (const { dir } of laneRepos(agentsDir, lane)) {
    try {
      if (git(dir, 'branch', '--show-current') !== branch) continue
      if (git(dir, 'status', '--porcelain')) continue
      git(dir, 'switch', '--quiet', 'main')
    } catch (e) {
      process.stderr.write(`lane: ${dir} stays on ${branch}: ${reason(e)}\n`)
    }
  }
  catchUp(agentsDir, lane)
}

/**
 * Bring every clone of the lane that is clean on `main` up to its main checkout's `main`, by fast-forward, so a
 * lane never sits on an old `main` between tasks. A clone on another branch, with uncommitted files, or with
 * commits of its own on `main` is left as it is. Best effort: what it cannot do it names on standard error.
 * @param {string} agentsDir
 * @param {string} lane such as `a1`; `main` (a main checkout) does nothing
 * @returns {string[]} the repositories it moved
 */
export function catchUp(agentsDir, lane) {
  if (!lane || lane === 'main') return []
  const moved = []
  for (const { repo, dir } of laneRepos(agentsDir, lane)) {
    try {
      if (git(dir, 'branch', '--show-current') !== 'main' || git(dir, 'status', '--porcelain')) continue
      git(dir, 'fetch', '--quiet', 'origin')
      if (git(dir, 'rev-parse', 'HEAD') === git(dir, 'rev-parse', 'refs/remotes/origin/main')) continue
      git(dir, 'merge', '--quiet', '--ff-only', 'refs/remotes/origin/main')
      moved.push(repo)
    } catch (e) {
      process.stderr.write(`lane: ${dir} was not brought up to its main checkout's main: ${reason(e)}\n`)
    }
  }
  return moved
}

/**
 * `catchUp` every other lane that holds no claim: once `main` has moved, an idle lane follows it, so none falls
 * far behind while its session waits. A lane with a claim, live or not, keeps its clones as they are.
 * @param {string} agentsDir
 * @param {string|null} [except] the caller's lane, which its own steps already handle
 * @returns {Record<string, string[]>} the repositories moved, by lane, for the lanes that moved
 */
export function catchUpIdleLanes(agentsDir, except = null) {
  const held = new Set(readClaims(agentsDir).map((c) => c.lane))
  const moved = {}
  for (const lane of existsSync(agentsDir) ? readdirSync(agentsDir) : []) {
    if (!/^a\d+$/.test(lane) || lane === except || held.has(lane)) continue
    const repos = catchUp(agentsDir, lane)
    if (repos.length) moved[lane] = repos
  }
  return moved
}

/**
 * @param {Error & { stderr?: string }} e
 * @returns {string} the first line of what went wrong
 */
function reason(e) {
  return String(e.stderr || e.message).trim().split('\n')[0]
}

/**
 * @param {string} dir
 * @param {string} ancestor
 * @param {string} ref
 * @returns {boolean}
 */
function contains(dir, ancestor, ref) {
  try {
    git(dir, 'merge-base', '--is-ancestor', ancestor, ref)
    return true
  } catch {
    return false
  }
}

/**
 * The lanes whose folders may hold a claim's commits: the lane it is in, which may have taken it over and
 * died before fetching, then the lane where the work was made.
 * @param {Claim} claim
 * @param {string} [except] the caller's own lane
 * @returns {string[]}
 */
const sources = (claim, except) => [...new Set([claim.lane, claim.from].filter((l) => l && l !== 'main' && l !== except))]

/**
 * The folder of `repo` in the first of `lanes` that holds `sha`, or null.
 * @param {string} agentsDir
 * @param {string[]} lanes
 * @param {string} repo
 * @param {string} sha
 * @returns {string|null}
 */
function holder(agentsDir, lanes, repo, sha) {
  for (const lane of lanes) {
    const dir = join(agentsDir, lane, repo)
    if (!existsSync(join(dir, '.git'))) continue
    try {
      git(dir, 'cat-file', '-e', `${sha}^{commit}`)
      return dir
    } catch {
      /* not here */
    }
  }
  return null
}

/**
 * Why a finished claim cannot be taken into this lane, or null when it can. Reads only.
 * @param {string} agentsDir
 * @param {string} lane the adopting lane
 * @param {Claim} claim
 * @returns {string|null}
 */
function adoptProblem(agentsDir, lane, claim) {
  for (const [repo, sha] of Object.entries(claim.shas)) {
    const dir = join(agentsDir, lane, repo)
    if (!existsSync(join(dir, '.git'))) return `lane ${lane} has no ${repo} clone`
    if (hasBranch(dir, claim.branch)) {
      if (!contains(dir, sha, `refs/heads/${claim.branch}`)) return `${repo} in lane ${lane} already has a different ${claim.branch}`
      continue
    }
    const lanes = sources(claim, lane)
    if (!holder(agentsDir, lanes, repo, sha)) return `no ${repo} clone in ${lanes.join(' or ') || 'another lane'} holds ${sha.slice(0, 12)}`
  }
  return null
}

/**
 * Whether the owner's uncommitted edits that stopped a landing are still there. A waiting claim names them
 * as `<repository>/<path>`; once each is committed or dropped, the landing may be tried again.
 * @param {string} root the folder holding the main checkouts
 * @param {Claim} claim
 * @returns {boolean}
 */
export function stillBlocked(root, claim) {
  return (claim.blockedBy ?? []).some((entry) => {
    const [repo, ...rest] = entry.split('/')
    const dir = join(root, repo)
    if (!rest.length || !existsSync(join(dir, '.git'))) return false
    // --no-optional-locks: the main checkout is the owner's, and status must not write its index. An ignored
    // file in the way blocks a fast-forward too, so it is listed.
    return git(dir, '--literal-pathspecs', '--no-optional-locks', 'status', '--porcelain', '--untracked-files=all', '--ignored', '--', rest.join('/')) !== ''
  })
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
 * The failed tasks whose ⚠ mark may not be made yet, by key.
 * @param {string} agentsDir
 * @returns {Record<string, Unmarked>}
 */
export function readUnmarked(agentsDir) {
  return readState(agentsDir, UNMARKED, {})
}

/**
 * Forget a failed task once its ⚠ mark is made. Needs the lock.
 * @param {string} agentsDir
 * @param {string} key
 * @returns {void}
 */
export function forgetUnmarked(agentsDir, key) {
  const { [key]: gone, ...rest } = readUnmarked(agentsDir)
  if (gone) writeState(agentsDir, UNMARKED, rest)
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
 * the caller's waiting task once the owner's edits that blocked it are gone (`resume` with `retry`); the
 * waiting limit; a dead lane's finished work (`adopt`); the first eligible task (`new`).
 * It only records the claim, under the caller's lock; `enterClaim` then switches the lane's clones.
 * @param {{ workspace: Workspace, owner: Owner, skip?: string[], now?: number }} opts
 * @returns {NextResult} `previous` is the claim this one replaced, if any
 */
export function claimNext({ workspace: ws, owner, skip = [], now = Date.now() }) {
  const { agentsDir, root } = ws
  const lane = laneOf(ws)
  const stamp = new Date(now).toISOString()
  const all = readClaims(agentsDir)

  // One session per lane: another repository's claim in this lane means the session belongs there.
  if (ws.lane) {
    const other = all.find((c) => c.lane === lane && c.repo !== ws.repo)
    if (other) {
      if (ownerAlive(other)) throw new LaneError(`lane ${lane} is in use by a live session in ${other.repo}`)
      throw new LaneError(`lane ${lane} has unfinished ${other.repo} work: open the session in .agents/${lane}/${other.repo}`)
    }
  }

  // Every claim of the caller is this session's now, waiting ones too, so none looks abandoned.
  const claims = all.map((c) => {
    if (c.lane !== lane || c.repo !== ws.repo) return c
    const { adoptErrors, ...mine } = c
    const renewed = { ...mine, owner, seenAt: stamp }
    writeClaim(agentsDir, renewed)
    return renewed
  })

  const stop = readStop(agentsDir)
  if (stop) return { kind: 'stopped', why: stop.why }

  const mine = current(claims, ws)
  if (mine) return { kind: 'resume', claim: mine }

  // A task that waited on the owner's edits is landed before new work is taken, as soon as they are gone.
  const unblocked = ownClaims(claims, ws).find((c) => c.state === 'waiting' && !stillBlocked(root, c))
  if (unblocked) {
    const { blockedBy, ...rest } = unblocked
    const claim = { ...rest, state: 'finished' }
    writeClaim(agentsDir, claim)
    return { kind: 'resume', claim, retry: true }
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

  // A dead lane's finished branch is landed here, not redone. Only a numbered lane can take one in. One that
  // this lane cannot take is marked for this lane only, so it stops no lane; `status` shows it for the owner.
  const adoptable = ws.lane ? free.filter((c) => c.repo === ws.repo && c.lane !== lane && c.state !== 'working' && c.branch && !c.adoptErrors?.[lane] && Object.keys(c.shas ?? {}).length) : []
  if (adoptable.length) requireClean(repos, 'adopting finished work')
  for (const finished of adoptable) {
    const problem = adoptProblem(agentsDir, lane, finished)
    if (problem) {
      writeClaim(agentsDir, { ...finished, adoptErrors: { ...finished.adoptErrors, [lane]: problem } })
      continue
    }
    // `from` stays the lane where the work was made; `previous` says which lane held it last.
    const { adoptErrors, blockedBy, ...rest } = finished
    const claim = { ...rest, lane, owner, seenAt: stamp, state: 'finished', from: finished.from ?? finished.lane }
    writeClaim(agentsDir, claim)
    return { kind: 'adopt', claim, from: finished.lane, previous: finished }
  }

  // A dead lane's unfinished claim no longer holds its task or its files. Nor does a dead main checkout's
  // finished or waiting one: it has no branch for a lane to adopt, its commits are already on that `main`,
  // and kept for ever it would block its task.
  const holding = claims.filter((c) => held.has(c.key) || (c.state !== 'working' && !!c.branch))
  const tasks = readQueue({ root, repo: ws.repo })
  // A failed task stays out until its row is no longer ▶ Ready: marked ⚠ (by `fail`, or by a landing that paid
  // the mark it owed), or taken out of the queue. Only this queue's tasks can be judged from it. step23mf's queue
  // keeps a row marked for the owner, as one that needs the owner, so that row counts as marked.
  const unmarked = readUnmarked(agentsDir)
  const ready = new Set(tasks.filter((t) => !t.problem?.startsWith(NEEDS_OWNER)).map((t) => t.key))
  const kept = Object.fromEntries(Object.entries(unmarked).filter(([key, u]) => !sameQueue(u.repo, ws.repo) || ready.has(key)))
  if (Object.keys(kept).length !== Object.keys(unmarked).length) writeState(agentsDir, UNMARKED, kept)
  const { task, passed } = pickNext({
    tasks,
    doneIds: doneIds({ root, repo: ws.repo }),
    claims: holding,
    skip,
    failed: Object.fromEntries(Object.entries(kept).map(([key, u]) => [key, u.lane])),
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
 * Put one clone on `branch`, making it from `start` if it is missing.
 * @param {string} dir
 * @param {string} branch
 * @param {string} start
 * @returns {boolean} whether it switched
 */
function ensureOn(dir, branch, start) {
  if (git(dir, 'branch', '--show-current') === branch) return false
  if (hasBranch(dir, branch)) git(dir, 'switch', '--quiet', branch)
  else git(dir, 'switch', '--quiet', '--no-track', '-c', branch, start)
  return true
}

/**
 * Put the caller's lane on the branch of the claim `claimNext` gave, without the state lock: the clones are
 * the caller's own. Safe to repeat, so a resumed claim is entered again. A new task's branch starts from
 * `origin/main` as `fetchLane` left it; adopted work is fetched, by sha, from the dead lane's folder.
 * Another lane's clones are never switched: `create` takes a clean clone off a released branch.
 * @param {{ workspace: Workspace, result: NextResult }} opts
 * @returns {void} on failure, the clones this call switched are back on `main`
 */
export function enterClaim({ workspace: ws, result }) {
  const { kind, claim } = result
  if (!ws.lane || !claim?.branch || !['new', 'adopt', 'resume'].includes(kind)) return
  const shas = claim.shas ?? {}
  const finished = Object.keys(shas).length > 0
  const switched = []
  try {
    if (!finished) {
      for (const { dir } of laneRepos(ws.agentsDir, ws.lane)) {
        // A new claim's branch was checked to be unused; a resumed one may be anywhere.
        if (kind === 'new') git(dir, 'switch', '--quiet', '--no-track', '-c', claim.branch, 'refs/remotes/origin/main')
        else if (!ensureOn(dir, claim.branch, 'refs/remotes/origin/main')) continue
        switched.push(dir)
      }
      return
    }
    for (const [repo, sha] of Object.entries(shas)) {
      const dir = join(ws.agentsDir, ws.lane, repo)
      if (!hasBranch(dir, claim.branch)) {
        const lanes = [...new Set([result.previous?.lane, ...sources(claim, ws.lane)].filter((l) => l && l !== 'main' && l !== ws.lane))]
        const source = holder(ws.agentsDir, lanes, repo, sha)
        if (!source) throw new LaneError(`${repo} in lane ${ws.lane} has no ${claim.branch}, and no clone in ${lanes.join(' or ') || 'another lane'} holds ${sha.slice(0, 12)}`)
        git(dir, 'fetch', '--quiet', source, sha)
        git(dir, 'branch', '--no-track', claim.branch, sha)
      } else if (!contains(dir, sha, `refs/heads/${claim.branch}`)) {
        // Adopted work must be the commit its claim recorded: a branch of that name holding anything else is not it.
        if (kind !== 'resume') throw new LaneError(`${repo} in lane ${ws.lane} already has a different ${claim.branch}`)
        // The lane's own branch is its own work whatever it holds. `land begin` records the rebased commit, then
        // squashes it onto `main`; only `land finish` records what comes after. A session that died with the
        // squash staged on the branch (on it, behind `sha`, changes staged) gets the rebased commit back under
        // the staged work. One that died after committing the squash, or whose clone was moved off the branch
        // since, is switched back onto the branch as it is.
        const squashed = git(dir, 'branch', '--show-current') === claim.branch && contains(dir, `refs/heads/${claim.branch}`, sha) && git(dir, 'diff', '--cached', '--name-only') !== ''
        if (squashed) {
          git(dir, 'reset', '--quiet', '--soft', sha)
          continue
        }
      }
      if (ensureOn(dir, claim.branch, sha)) switched.push(dir)
    }
  } catch (e) {
    for (const dir of switched) {
      try {
        git(dir, 'switch', '--quiet', 'main')
      } catch (back) {
        process.stderr.write(`lane: ${dir} stays on ${claim.branch}: ${reason(back)}\n`)
      }
    }
    throw e
  }
}

/**
 * Take back a claim whose lane could not be entered. A new claim goes, or the claim it replaced comes back;
 * adopted work goes back to its lane, marked so that no lane tries it again. Needs the lock.
 * @param {{ workspace: Workspace, result: NextResult, why: string }} opts
 * @returns {void}
 */
export function undoClaim({ workspace: ws, result, why }) {
  const { kind, claim, previous } = result
  if (!claim || (kind !== 'new' && kind !== 'adopt')) return
  const stored = readState(ws.agentsDir, `claims/${claim.key}.json`, null)
  if (!stored || stored.lane !== claim.lane || stored.owner?.pid !== claim.owner.pid) return // no longer ours
  if (kind === 'adopt') writeClaim(ws.agentsDir, { ...previous, adoptErrors: { ...previous.adoptErrors, [claim.lane]: why } })
  else if (previous) writeClaim(ws.agentsDir, previous)
  else deleteClaim(ws.agentsDir, claim.key)
}

/**
 * `next` as the command runs it: fetch, decide under the lock, enter the claim. An adoption that fails is
 * marked and the choice made again, so it never stops the lane; any other failure takes the claim back.
 * @param {{ workspace: Workspace, owner: Owner, skip?: string[], lock: <T>(fn: () => T) => Promise<T> }} opts
 * `lock` runs a function under the state lock
 * @returns {Promise<NextResult>}
 */
export async function takeNext({ workspace: ws, owner, skip = [], lock }) {
  fetchLane(ws) // outside the lock, which every session queues on
  // Ends: each failed adoption marks its claim (or the claim is no longer free), so it is not chosen again.
  for (;;) {
    const result = await lock(() => claimNext({ workspace: ws, owner, skip }))
    try {
      enterClaim({ workspace: ws, result })
      return result
    } catch (e) {
      await lock(() => undoClaim({ workspace: ws, result, why: reason(e) }))
      if (result.kind !== 'adopt') throw e
      process.stderr.write(`lane: could not take ${result.claim.key} from ${result.from}: ${reason(e)}\n`)
    }
  }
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
 * `main`. The task is recorded as failed and unmarked until `markFailed` marks its row, or `next` sees the row
 * is no longer ▶ Ready. Two failures in a row, in any lanes, stop every lane.
 * @param {{ workspace: Workspace, why: string, now?: number }} opts
 * @returns {{ claim: Claim, stopped: boolean }}
 */
export function failClaim({ workspace: ws, why, now = Date.now() }) {
  const claim = requireCurrent(ws)
  if (claim.landed?.length) throw new LaneError(`${claim.key} is already on main in ${claim.landed.join(', ')}, so it cannot be given up: land the rest (lane.mjs land begin)`)
  const lane = laneOf(ws)
  if (ws.lane) {
    const repos = laneRepos(ws.agentsDir, lane)
    const files = uncommitted(repos)
    if (files.length) throw new LaneError(`commit the work first (git commit -m "wip: ${claim.id}"), so the branch keeps it; uncommitted: ${files.join(', ')}`)
  }
  backToMain(ws.agentsDir, lane, claim.branch)
  // Recorded with the claim's going, under the same lock: no `next` can see the task free and its row unmarked.
  const at = new Date(now).toISOString()
  writeState(ws.agentsDir, UNMARKED, { ...readUnmarked(ws.agentsDir), [claim.key]: { key: claim.key, id: claim.id, repo: ws.repo, lane, branch: claim.branch, why, at } })
  deleteClaim(ws.agentsDir, claim.key)
  const { streak } = readState(ws.agentsDir, FAILURES, { streak: [] })
  const next = [...streak, { key: claim.key, lane, repo: ws.repo, why, at }]
  writeState(ws.agentsDir, FAILURES, { streak: next })
  const stopped = next.length >= 2
  if (stopped) {
    const [a, b] = next.slice(-2)
    stopAll({ agentsDir: ws.agentsDir, why: `two failures in a row, which points to a broken main: ${a.key} in ${a.lane} (${a.why}), then ${b.key} in ${b.lane} (${b.why})`, by: `${lane}/${ws.repo}`, now })
  }
  return { claim, stopped }
}

/**
 * Record a sign of life on every claim of the caller, waiting ones too, and make them its own when given
 * an owner.
 * @param {{ workspace: Workspace, owner?: Owner|null, now?: number }} opts
 * @returns {Claim[]} the claims refreshed
 */
export function touchClaim({ workspace: ws, owner = null, now = Date.now() }) {
  return ownClaims(readClaims(ws.agentsDir), ws).map((claim) => {
    const seen = { ...claim, ...(owner ? { owner } : {}), seenAt: new Date(now).toISOString() }
    writeClaim(ws.agentsDir, seen)
    return seen
  })
}

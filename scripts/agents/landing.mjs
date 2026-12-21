// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Landing: how a task's work reaches the owner's `main`, one task at a time. The landing turn is a lease,
// `locks/turn.json` under `.agents` ({ lane, repo, owner, key, since }), tied to the Claude process that
// holds it: it is free again as soon as that process is gone.
//
// In a lane:
//   land begin    take the turn, rebase each changed clone on `origin/main` (the main checkout's `main`), and
//                 squash the branch to staged changes. The full test run starts after this.
//   land check    the checks of the table in docs/decisions/parallel-agents.md, section 4; prints the
//                 `Known-failures:` trailer lines for the commit. Records each clone's tree.
//   land finish   refuses work that changed since the check; fast-forwards each main checkout, in `REPOS`
//                 order, skipping what already landed; then copies the stored runs (the app's, and the website's
//                 `.test-record.json`, which must be for the very tree committed), moves the e2e rotation
//                 on, prunes the known failures, resets the failure streak, drops the claim, puts the lane
//                 back on `main` and frees the turn. Each step can be repeated after a crash.
//   land abort    gives up the turn and keeps the work on the branch.
// In a main checkout `land begin` only takes the turn, and `land finish` only checks the result and does the
// bookkeeping: neither rebases, squashes or merges there. `ledger` commits named paths there under the turn.
//
// `main` in a main checkout moves only by `git merge --ff-only`, and only over files the owner has not
// edited: an uncommitted edit to a file being landed makes the task wait (exit 3), untouched.

import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { allProjects, pairFor, readRotation, sharedRotation, writeIndex } from '../e2e-rotate.mjs'
import { attestLines, fingerprint, fingerprintOfCommit, readJson, readRuns, RUNS_FILE } from '../todo-progress-lib.mjs'
import { catchUp, catchUpIdleLanes, deleteClaim, forgetUnmarked, gitEnv, hasBranch, LaneError, laneOf, laneRepos, readClaims, resetFailures, uncommitted, writeClaim } from './claims.mjs'
import { isAlive } from './process.mjs'
import { readState, writeState } from './state.mjs'
import { judge, KNOWN, SUITES } from './verdict.mjs'
import { staleCounts, staleWaits } from '../roadmap-waits.mjs'

/**
 * @typedef {import('./workspace.mjs').Workspace} Workspace
 * @typedef {import('./claims.mjs').Claim} Claim
 * @typedef {import('./claims.mjs').Owner} Owner
 * @typedef {{ before: string, rebased?: string, onto?: string }} RepoState a clone's branch head before the
 *   rebase, after it, and the `main` it was rebased on
 * @typedef {{ at: string, trees: Record<string, string>, tested: boolean, fingerprint?: string, rotation?: number,
 *   fixed?: Record<string, string[]>, siteTree?: string }} Check what `land check` passed: each clone's tree, whether
 *   any test or check ran (a landing of bookkeeping alone proves nothing about `main`), for the app's tests the code
 *   they ran on, the rotation index of the pair, and the known failures that passed, and the tree of the website's
 *   passing test record
 * @typedef {{ lane: string, repo: string, owner: Owner, key: string|null, since: string,
 *   repos?: Record<string, RepoState>, begun?: string, check?: Check }} Turn `key` is null for a ledger or
 *   failure-mark commit; `begun` is the app clone's tree as `land begin` left it
 * @typedef {<T>(fn: () => T) => Promise<T>} Lock runs a function under the state lock
 * @typedef {(dir: string, script: string, slot?: { file: string, label: string }) => boolean} Runner runs one fixed
 *   npm script, inside the heavy-work slot of `slot.file` when given; true when it passed
 */

export const TURN = 'locks/turn.json'

/** How often `land begin --wait` and `ledger` look at the turn again. */
export const POLL_MS = 15_000

const APP = 'warpcad'
const NATIVE = 'warpcad-native'
const SITE = 'warpcad.github.io'
const STEP = 'step23mf'

/**
 * The npm scripts `land check` runs itself, in order, in a website or step23mf session: each changed repository's
 * list. The app's runs only when the task changed the app, and its result then goes through `judge`.
 */
export const CHECKS = Object.freeze({
  [SITE]: ['build', 'check', 'spdx', 'test:record'],
  [STEP]: ['typecheck', 'test'],
  [APP]: ['typecheck', 'test:unit', 'test:e2e:headless', 'test:e2e:dev'],
})

/** The only npm scripts `land check` runs. */
const CHECK_SCRIPTS = new Set(['roadmap:check', 'check', ...Object.values(CHECKS).flat()])

/** The website's stored test result, `{ tree, passed, at, command }`, which its pre-push gate reads. */
const SITE_RECORD = '.test-record.json'

/** App files that the stored test result does not cover and the landing turn edits: the app's only exemption. */
const BOOKKEEPING = ['TODO/', 'chat/']

const RERUN = join('.todo-progress', '_e2e-rerun.json')

/** An error with the exit code `lane.mjs` gives it: 2 a rebase conflict, 3 waiting on the owner, 6 failures. */
export class LandExit extends LaneError {
  /**
   * @param {string} message
   * @param {number} code
   */
  constructor(message, code) {
    super(message)
    this.code = code
  }
}

/**
 * @param {string} cwd
 * @param {...string} args
 * @returns {string} trimmed standard output
 */
function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: gitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trim()
}

/**
 * The `Git` function of `todo-progress-lib.mjs`, run in `dir`.
 * @param {string} dir
 * @returns {(args: string[], input?: string) => string}
 */
const gitIn = (dir) => (args, input) => execFileSync('git', args, { cwd: dir, env: gitEnv(), input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }).toString('utf8')

/**
 * @param {Error & { stderr?: string|Buffer }} e
 * @returns {string} the first line of what went wrong
 */
function reason(e) {
  return String(e.stderr || e.message).trim().split('\n')[0]
}

/** @param {number} ms @returns {Promise<void>} */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * @param {Owner|undefined|null} a
 * @param {Owner|undefined|null} b
 * @returns {boolean}
 */
const sameOwner = (a, b) => !!a && !!b && a.pid === b.pid && a.start === b.start

/**
 * @param {string} agentsDir
 * @returns {Turn|null}
 */
export const readTurn = (agentsDir) => readState(agentsDir, TURN, null)

/** @param {Turn} t @returns {string} */
const describeTurn = (t) => `${t.lane}/${t.repo} (${t.key ?? 'a ledger commit'}, since ${t.since})`

/**
 * Whether the caller may act on this turn: it holds it, or its own lane and repository do and the session
 * that took it is gone (a reopened session carries on).
 * @param {Turn|null} turn
 * @param {Workspace} ws
 * @param {Owner} owner
 * @returns {boolean}
 */
function isMine(turn, ws, owner) {
  return !!turn && turn.lane === laneOf(ws) && turn.repo === ws.repo && (sameOwner(turn.owner, owner) || !isAlive(turn.owner))
}

/**
 * Free the turn if it is still the caller's. Needs the lock.
 * @param {Workspace} ws
 * @param {Owner} owner
 * @returns {void}
 */
function freeTurn(ws, owner) {
  if (isMine(readTurn(ws.agentsDir), ws, owner)) rmSync(join(ws.agentsDir, TURN), { force: true })
}

/**
 * Free the turn when the caller's lane and repository hold it for `key`: a task given up with `lane.mjs fail`
 * must not keep every other lane from landing. Needs the lock.
 * @param {Workspace} ws
 * @param {string} key
 * @returns {boolean} whether it was freed
 */
export function dropTurn(ws, key) {
  const t = readTurn(ws.agentsDir)
  if (!t || t.lane !== laneOf(ws) || t.repo !== ws.repo || t.key !== key) return false
  rmSync(join(ws.agentsDir, TURN), { force: true })
  return true
}

/**
 * Change the caller's turn under the lock.
 * @param {{ ws: Workspace, owner: Owner, lock: Lock }} ctx
 * @param {(t: Turn) => Turn} change
 * @returns {Promise<Turn>}
 */
function updateTurn({ ws, owner, lock }, change) {
  return lock(() => {
    const t = readTurn(ws.agentsDir)
    if (!isMine(t, ws, owner)) throw new LaneError(`the landing turn is no longer this session's${t ? `: ${describeTurn(t)} holds it` : ''}`)
    const next = { ...change(t), owner }
    writeState(ws.agentsDir, TURN, next)
    return next
  })
}

/**
 * Change the caller's claim under the lock, refusing if another lane took it over.
 * @param {{ ws: Workspace, lock: Lock }} ctx
 * @param {string} key
 * @param {(c: Claim) => Claim} change
 * @returns {Promise<Claim>}
 */
function updateClaim({ ws, lock }, key, change) {
  return lock(() => {
    const c = readState(ws.agentsDir, `claims/${key}.json`, null)
    if (!c || c.lane !== laneOf(ws) || c.repo !== ws.repo) throw new LaneError(`${key} is no longer this lane's claim`)
    const next = change(c)
    writeClaim(ws.agentsDir, next)
    return next
  })
}

/**
 * The caller's claim that may land: in a lane a finished one, else a waiting one; in a main checkout the
 * one in progress.
 * @param {Workspace} ws
 * @returns {Claim}
 */
function landable(ws) {
  const own = readClaims(ws.agentsDir).filter((c) => c.lane === laneOf(ws) && c.repo === ws.repo)
  const claim = ws.lane
    ? (own.find((c) => c.state === 'finished') ?? own.find((c) => c.state === 'waiting'))
    : (own.find((c) => c.state === 'working') ?? own.find((c) => c.state === 'finished'))
  if (claim) return claim
  if (own.some((c) => c.state === 'working')) throw new LaneError(`run lane.mjs finished first: lane ${laneOf(ws)} has not finished its task in ${ws.repo}`)
  throw new LaneError(`lane ${laneOf(ws)} holds no task to land in ${ws.repo}`)
}

/**
 * Take the turn for the caller's claim, or say who holds it. Needs the lock.
 * @param {Workspace} ws
 * @param {Owner} owner
 * @param {number} now
 * @returns {{ turn: Turn, claim: Claim } | { holder: Turn }}
 */
function takeTurn(ws, owner, now) {
  let claim = landable(ws)
  const turn = readTurn(ws.agentsDir)
  const mine = isMine(turn, ws, owner)
  if (turn && !mine && isAlive(turn.owner)) return { holder: turn }
  if (mine && turn.key !== claim.key) throw new LaneError(`this session holds the landing turn for ${turn.key ?? 'a ledger commit'}: land finish or land abort it first`)
  // Taken again by its holder, the turn keeps what the rebase recorded; `since` moves, so earlier runs no longer count.
  /** @type {Turn} */
  const next = { lane: laneOf(ws), repo: ws.repo, owner, key: claim.key, since: new Date(now).toISOString(), ...(mine && turn.repos ? { repos: turn.repos } : {}) }
  writeState(ws.agentsDir, TURN, next)
  if (claim.state === 'waiting') {
    const { blockedBy, ...rest } = claim
    claim = { ...rest, state: 'finished' }
    writeClaim(ws.agentsDir, claim)
  }
  return { turn: next, claim }
}

/**
 * @param {string} dir
 * @returns {boolean} true while a rebase is stopped part way
 */
function rebasing(dir) {
  const gitDir = gitDirOf(dir)
  return existsSync(join(gitDir, 'rebase-merge')) || existsSync(join(gitDir, 'rebase-apply'))
}

/**
 * A checkout's git folder: `.git` itself in a clone, else wherever git says (a worktree's `.git` is a file).
 * @param {string} dir
 * @returns {string}
 */
function gitDirOf(dir) {
  const plain = join(dir, '.git')
  return statSync(plain, { throwIfNoEntry: false })?.isDirectory() ? plain : resolve(dir, git(dir, 'rev-parse', '--git-dir'))
}

/**
 * `land begin`: take the turn, then in a lane rebase and squash each clone with work to land.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock, wait?: boolean, pollMs?: number,
 *   log?: (line: string) => void, now?: () => number }} opts
 * @returns {Promise<{ turn: Turn, claim: Claim, repos: string[] }>} `repos` were rebased and squashed
 */
export async function landBegin({ workspace: ws, owner, lock, wait = false, pollMs = POLL_MS, log = () => {}, now = Date.now }) {
  let told = ''
  let taken
  for (;;) {
    taken = await lock(() => takeTurn(ws, owner, now()))
    if (!('holder' in taken)) break
    const who = describeTurn(taken.holder)
    if (!wait) throw new LaneError(`the landing turn is held by ${who}: run land begin --wait to queue for it`)
    if (who !== told) log(`land: waiting for the landing turn, held by ${who}`)
    told = who
    await sleep(pollMs)
  }
  const { turn, claim } = taken
  if (!ws.lane) return { turn, claim, repos: [] }
  return rebaseAndSquash({ ws, owner, lock }, turn, claim)
}

/**
 * Rebase each clone of the lane that has commits to land on `origin/main`, record the heads in the claim,
 * then squash each to staged changes. A clone already squashed in this turn is left as it is.
 * @param {{ ws: Workspace, owner: Owner, lock: Lock }} ctx
 * @param {Turn} turn
 * @param {Claim} claim
 * @returns {Promise<{ turn: Turn, claim: Claim, repos: string[] }>}
 */
async function rebaseAndSquash(ctx, turn, claim) {
  const { ws } = ctx
  const repos = laneRepos(ws.agentsDir, ws.lane).filter((r) => !(claim.landed ?? []).includes(r.repo))
  for (const { repo, dir } of repos) {
    if (rebasing(dir)) throw new LaneError(`a rebase is stopped part way in ${repo}: settle it (git rebase --continue) and run land begin again, or run land abort`)
  }
  for (const { dir } of repos) git(dir, 'fetch', '--quiet', 'origin')

  const states = { ...(turn.repos ?? {}) }
  const rebased = []
  for (const { repo, dir } of repos) {
    const st = states[repo]
    const onto = git(dir, 'rev-parse', 'refs/remotes/origin/main')
    const head = git(dir, 'rev-parse', 'HEAD')
    if (st?.rebased && head === st.onto && st.onto !== st.rebased) {
      // Squashed by an earlier `land begin` of this turn: the work is staged.
      if (onto !== st.onto) throw new LaneError(`${repo} holds the squashed work, staged, and main has moved since: commit it (git commit -m "wip: ${claim.id}") and run land begin again`)
      continue
    }
    const dirty = uncommitted([{ repo, dir }])
    if (hasBranch(dir, claim.branch) && git(dir, 'branch', '--show-current') !== claim.branch) {
      if (dirty.length) throw new LaneError(`commit the work first (git commit -m "wip: ${claim.id}"); uncommitted: ${dirty.join(', ')}`)
      git(dir, 'switch', '--quiet', claim.branch)
    }
    if (Number(git(dir, 'rev-list', '--count', `${onto}..HEAD`)) === 0) {
      // No commits of the task here: bring the clone up to `main`, so that only what this turn changes in it
      // counts as changed, not what other lanes landed meanwhile.
      if (git(dir, 'rev-parse', 'HEAD') === onto) continue
      if (dirty.length) throw new LaneError(`${repo} has nothing of ${claim.id} committed but uncommitted changes, and main has moved: commit them (git commit -m "wip: ${claim.id}") or drop them; uncommitted: ${dirty.join(', ')}`)
      git(dir, 'merge', '--quiet', '--ff-only', onto)
      continue
    }
    if (dirty.length) throw new LaneError(`commit the work first (git commit -m "wip: ${claim.id}"); uncommitted: ${dirty.join(', ')}`)
    const before = st?.before ?? git(dir, 'rev-parse', 'HEAD')
    states[repo] = { before }
    await updateTurn(ctx, (t) => ({ ...t, repos: { ...t.repos, [repo]: { before } } }))
    try {
      git(dir, 'rebase', '--quiet', '--no-autostash', onto)
    } catch (e) {
      if (!rebasing(dir)) throw new LaneError(`${repo}: the rebase failed: ${reason(e)}`)
      const files = git(dir, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean)
      throw new LandExit(
        `rebase conflict in ${repo}: ${files.map((f) => `${repo}/${f}`).join(', ') || 'see git status'}. The turn stays yours: settle it once (git rebase --continue, then land begin again), or run land abort and fix it in the lane.`,
        2,
      )
    }
    states[repo] = { before, rebased: git(dir, 'rev-parse', 'HEAD'), onto }
    rebased.push({ repo, dir })
  }

  // The rebased heads go into the claim before the squash, so a crash from here on loses nothing.
  const heads = Object.fromEntries(rebased.map(({ repo }) => [repo, states[repo].rebased]))
  const updated = await updateClaim(ctx, claim.key, (c) => ({ ...c, shas: { ...c.shas, ...heads } }))
  await updateTurn(ctx, ({ begun, ...t }) => ({ ...t, repos: states }))
  for (const { repo, dir } of rebased) git(dir, 'reset', '--quiet', '--soft', states[repo].onto)
  // The app's tests are judged from stored runs, which fingerprint only src/: what they ran on is this tree.
  const app = repos.find((r) => r.repo === APP)
  const next = app ? await updateTurn(ctx, (t) => ({ ...t, begun: worktreeTree(app.dir) })) : await updateTurn(ctx, (t) => t)
  return { turn: next, claim: updated, repos: rebased.map((r) => r.repo) }
}

/**
 * The tree the working tree would commit as, with untracked files, through a temporary index: the real
 * index is never written.
 * @param {string} dir
 * @returns {string}
 */
function worktreeTree(dir) {
  const tmp = mkdtempSync(join(tmpdir(), 'land-index-'))
  try {
    const index = join(tmp, 'index')
    const real = join(gitDirOf(dir), 'index')
    if (existsSync(real)) copyFileSync(real, index) // keeps the stat data, so only changed files are read
    const env = { ...gitEnv(), GIT_INDEX_FILE: index }
    execFileSync('git', ['add', '-A'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
    return execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * @param {string} dir
 * @param {string} a tree-ish
 * @param {string} b tree-ish
 * @returns {string[]} paths that differ
 */
function changedFiles(dir, a, b) {
  return git(dir, 'diff', '--name-only', '--no-renames', a, b).split('\n').filter(Boolean)
}

/** @param {string} file an app path @returns {boolean} */
const isBookkeeping = (file) => BOOKKEEPING.some((p) => file.startsWith(p))

/**
 * Run one of the fixed check scripts, its output going to standard error. Every argument is fixed: no shell.
 * @type {Runner}
 */
export function npmRun(dir, script, slot) {
  if (!CHECK_SCRIPTS.has(script)) throw new Error(`${script} is not a landing check`)
  const npm = ['npm', 'run', script]
  const [file, ...args] = slot ? [process.execPath, slot.file, `--label=${slot.label}`, '--', ...npm] : npm
  return spawnSync(file, args, { cwd: dir, stdio: ['ignore', 2, 2] }).status === 0
}

/**
 * The app checkout beside the caller: the lane's clone, or the main checkout.
 * @param {Workspace} ws
 * @returns {string}
 */
const appDir = (ws) => (ws.lane ? join(ws.agentsDir, ws.lane, APP) : join(ws.root, APP))

/**
 * The website's test record in `dir`, refused unless it passed after `since` on the tree `tree`.
 * @param {string} dir a website checkout
 * @param {string} since
 * @param {string} tree what the working tree commits as now
 * @returns {string} the record's tree
 */
function siteRecord(dir, since, tree) {
  const record = readJson(join(dir, SITE_RECORD))
  const why = !record
    ? `no ${SITE_RECORD}`
    : record.passed !== true
      ? `${SITE_RECORD} does not record a passing run`
      : !(Date.parse(record.at) > Date.parse(since))
        ? `${SITE_RECORD} is from before this landing turn (${record.at})`
        : record.tree !== tree
          ? `${SITE_RECORD} is for tree ${String(record.tree).slice(0, 9)}, not the working tree ${tree.slice(0, 9)}: files changed while the tests ran`
          : null
  if (why) throw new LaneError(`${SITE}: ${why}: run land check again`)
  return record.tree
}

/**
 * Copy the lane's website test record to the website's main checkout, once its `main` is the tree the record
 * is for. Safe to repeat.
 * @param {Workspace} ws
 * @returns {void}
 */
function copySiteRecord(ws) {
  const from = join(ws.agentsDir, ws.lane, SITE, SITE_RECORD)
  const main = join(ws.root, SITE)
  if (!existsSync(from) || readJson(from)?.tree !== git(main, 'rev-parse', 'refs/heads/main^{tree}')) return
  const text = readFileSync(from, 'utf8')
  const target = join(main, SITE_RECORD)
  if (existsSync(target) && readFileSync(target, 'utf8') === text) return
  writeFileSync(`${target}.${process.pid}.tmp`, text)
  renameSync(`${target}.${process.pid}.tmp`, target)
}

/** What a website landing of bookkeeping alone leaves for the owner. */
export const SITE_UNRECORDED = `site: main has no passing test record now; run npm run test:record there before pushing`

/**
 * The passed-alone ids of the pair's own re-run: none from a re-run older than the stored e2e run.
 * @param {{ at?: string, passedAlone?: string[] }|null} rerun `_e2e-rerun.json`
 * @param {{ startedAt?: string }|undefined} e2e the stored e2e run
 * @returns {string[]}
 */
export function freshRerun(rerun, e2e) {
  if (!rerun || !Array.isArray(rerun.passedAlone) || !e2e?.startedAt) return []
  return Date.parse(rerun.at) > Date.parse(e2e.startedAt) ? rerun.passedAlone : []
}

/**
 * Judge the app's stored runs in `dir` for this turn, refusing with exit 6 on a new failure and 1 when a
 * run does not count.
 * @param {Workspace} ws
 * @param {string} dir an app checkout
 * @param {string} since
 * @param {string} fp the code's fingerprint
 * @returns {{ lines: string[], trailer: string[], rotation: number, fixed: Record<string, string[]> }}
 */
function judgeApp(ws, dir, since, fp) {
  const runs = readRuns(join(dir, RUNS_FILE))
  const passedAlone = freshRerun(readJson(join(dir, RERUN)), runs.e2e)
  const known = readState(ws.agentsDir, KNOWN, {})
  const verdict = judge({ runs, fingerprint: fp, since, known, passedAlone })
  if (verdict.newFailures.length) throw new LandExit(['new test failures (not on the known list, and not passed alone):', ...verdict.newFailures.map((n) => `  ${n}`), ...verdict.why].join('\n'), 6)
  if (!verdict.ok) throw new LaneError(['the stored test runs do not count for this landing:', ...verdict.why.map((w) => `  ${w}`)].join('\n'))
  const fixed = Object.fromEntries(SUITES.map((suite) => [suite, judge({ runs, fingerprint: fp, since, known, passedAlone, only: [suite] }).fixed]))
  const rotation = readRotation({ shared: sharedRotation(ws.agentsDir), fallback: join(ws.root, APP, '.todo-progress', '_e2e-rotation.json') })
  const lines = [
    `${APP}: tests count for this landing${verdict.known.length ? `, with ${verdict.known.length} known failure(s)` : ''}`,
    ...verdict.flakes.map((n) => `  passed alone (a flake, log it): ${n}`),
    ...verdict.fixed.map((n) => `  fixed, leaves the known list: ${n}`),
  ]
  return { lines, trailer: attestLines(runs, fp), rotation, fixed }
}

/**
 * @param {Runner} run
 * @param {string} repo
 * @param {string} dir
 * @param {string} script
 * @param {{ file: string, label: string }} [slot]
 * @returns {string} the line to print
 */
function mustPass(run, repo, dir, script, slot) {
  if (!(slot ? run(dir, script, slot) : run(dir, script))) throw new LandExit(`${repo}: npm run ${script} failed (its output is above)`, 6)
  return `${repo}: npm run ${script} passed`
}

/**
 * Confirm the caller holds the turn for its own claim. Needs the lock. A turn whose claim is gone has landed.
 * @param {Workspace} ws
 * @param {Owner} owner
 * @returns {{ turn: Turn, claim: Claim|null }}
 */
function confirm(ws, owner) {
  const turn = readTurn(ws.agentsDir)
  if (!isMine(turn, ws, owner)) throw new LaneError(turn ? `the landing turn is held by ${describeTurn(turn)}, not this session` : 'this session does not hold the landing turn: run land begin')
  if (!turn.key) throw new LaneError('the turn is held for a ledger commit')
  const claim = readState(ws.agentsDir, `claims/${turn.key}.json`, null)
  if (claim && (claim.lane !== laneOf(ws) || claim.repo !== ws.repo)) {
    throw new LaneError(`${turn.key} now belongs to lane ${claim.lane} in ${claim.repo}: another lane took it over, so this one may not land it`)
  }
  const held = sameOwner(turn.owner, owner) ? turn : { ...turn, owner }
  if (held !== turn) writeState(ws.agentsDir, TURN, held)
  return { turn: held, claim }
}

/**
 * `land check`: run the checks for what the task changed and record what passed. In a website or step23mf
 * session it runs every check itself, the app's tests included, so those sessions need no grant for them.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock, run?: Runner }} opts
 * @returns {Promise<{ lines: string[], trailer: string[] }>} `trailer` holds the `Known-failures:` lines
 */
export async function landCheck({ workspace: ws, owner, lock, run = npmRun }) {
  const ctx = { ws, owner, lock }
  const { turn, claim } = await lock(() => confirm(ws, owner))
  if (!claim) throw new LaneError(`${turn.key} has already landed: run land finish`)
  await updateTurn(ctx, ({ check, ...t }) => t) // a failed check leaves none behind
  const lines = []
  let trailer = []
  /** @type {Check} */
  const check = { at: new Date().toISOString(), trees: {}, tested: false }
  const passing = (repo, dir, script, slot) => {
    lines.push(mustPass(run, repo, dir, script, slot))
    if (script !== 'roadmap:check') check.tested = true
  }
  const judged = (dir, fp) => {
    const got = judgeApp(ws, dir, turn.since, fp)
    lines.push(...got.lines)
    trailer = got.trailer
    Object.assign(check, { fingerprint: fp, rotation: got.rotation, fixed: got.fixed, tested: true })
  }
  /** The app's code changed: its typecheck, then its stored runs judged. */
  const appTests = (dir) => {
    const [typecheck, ...suites] = CHECKS[APP]
    passing(APP, dir, typecheck)
    if (ws.repo === SITE || ws.repo === STEP) {
      for (const suite of suites) {
        // Each stores its run; whether a failure is new is judged from those, not from the exit code.
        run(dir, suite)
        lines.push(`${APP}: npm run ${suite} ran`)
      }
    }
    judged(dir, fingerprint({ git: gitIn(dir), exists: (p) => existsSync(join(dir, p)) }))
  }
  /** Native's, the website's or step23mf's checks, in `dir` whose working tree commits as `tree`. */
  const repoChecks = (repo, dir, tree) => {
    if (repo === NATIVE) return passing(repo, dir, 'check')
    if (!CHECKS[repo] || repo === APP) throw new LaneError(`${repo} has no landing checks`)
    const slot = repo === STEP ? { file: join(appDir(ws), 'scripts', 'agents', 'slot.mjs'), label: 'step' } : undefined
    if (slot && !existsSync(slot.file)) throw new LaneError(`${STEP}'s tests run in the app's slot, and there is no ${slot.file}`)
    for (const script of CHECKS[repo]) {
      if (repo === SITE && script === 'check') {
        // The link check reads the network, so a failure may be the network's: it runs once more.
        if (run(dir, script)) {
          lines.push(`${repo}: npm run ${script} passed`)
          continue
        }
        lines.push(`${repo}: npm run ${script} failed; it reads the network, so it runs once more`)
      }
      passing(repo, dir, script, script === 'test' ? slot : undefined)
    }
    if (repo === SITE) {
      check.siteTree = siteRecord(dir, turn.since, tree)
      lines.push(`${repo}: ${SITE_RECORD} records a passing run on tree ${tree.slice(0, 9)}`)
    }
  }

  if (ws.lane) {
    const repos = laneRepos(ws.agentsDir, ws.lane)
    for (const { repo, dir } of repos) {
      if (rebasing(dir)) throw new LaneError(`a rebase is stopped part way in ${repo}: settle it and run land begin again`)
    }
    for (const { repo, dir } of repos) {
      check.trees[repo] = worktreeTree(dir)
      if ((claim.landed ?? []).includes(repo)) continue
      if (repo === APP) {
        // The stored runs fingerprint src/ only, so e2e/ or docs/ edited after the run began would land
        // untested: outside TODO/ and chat/ the app must be as `land begin` left it.
        if (!turn.begun) throw new LaneError('run land begin again: this turn has no record of the app as it began')
        const since = changedFiles(dir, turn.begun, check.trees[repo]).filter((f) => !isBookkeeping(f))
        if (since.length) throw new LaneError(`changed since land begin: ${since.map((f) => `${repo}/${f}`).join(', ')}. Run land begin again (the turn stays yours), then the full test run, then land check`)
      }
      const files = changedFiles(dir, 'refs/remotes/origin/main', check.trees[repo])
      if (!files.length) continue
      if (repo === APP) {
        if (files.some((f) => f.startsWith('TODO/'))) passing(repo, dir, 'roadmap:check')
        if (files.some((f) => !isBookkeeping(f))) appTests(dir)
        else lines.push(`${repo}: only TODO/ and chat/ changed, so no test run is needed`)
      } else if (repo === SITE && files.every((f) => f.startsWith('TODO/'))) {
        lines.push(`${repo}: only TODO/ changed, so no check runs`, SITE_UNRECORDED)
      } else repoChecks(repo, dir, check.trees[repo])
    }
  } else {
    const dir = join(ws.root, ws.repo)
    if (ws.repo === APP) appTests(dir)
    else repoChecks(ws.repo, dir, worktreeTree(dir))
  }

  await updateTurn(ctx, (t) => ({ ...t, check }))
  return { lines, trailer }
}

/**
 * In a lane: refuse unless every clone is committed and its commit is what `land check` saw. Outside `TODO/`
 * and `chat/` in the app, any change since the check needs the check again. The website's commit must be the
 * very tree its test record is for, since the record is copied to its `main`.
 * @param {Workspace} ws
 * @param {Check} check
 * @param {string[]} landed repositories already on `main`
 * @returns {void}
 */
function confirmLaneCheck(ws, check, landed) {
  const repos = laneRepos(ws.agentsDir, ws.lane)
  for (const { repo, dir } of repos) {
    if (rebasing(dir)) throw new LaneError(`a rebase is stopped part way in ${repo}`)
  }
  const dirty = uncommitted(repos)
  if (dirty.length) throw new LaneError(`commit the work (land finish lands commits only); uncommitted: ${dirty.join(', ')}`)
  const changed = repos.flatMap(({ repo, dir }) => {
    const checked = check.trees?.[repo]
    if (!checked) return [`${repo}/`]
    const files = changedFiles(dir, checked, 'HEAD')
    return (repo === APP ? files.filter((f) => !isBookkeeping(f)) : files).map((f) => `${repo}/${f}`)
  })
  if (changed.length) throw new LaneError(`changed since land check: ${changed.join(', ')}: run land check again`)
  const site = repos.find((r) => r.repo === SITE)
  if (check.siteTree && site && !landed.includes(SITE)) siteCommitted(site.dir, check.siteTree)
}

/**
 * Refuse unless the website's commit is the tree its passing test record is for.
 * @param {string} dir a website checkout
 * @param {string} tree
 * @returns {void}
 */
function siteCommitted(dir, tree) {
  const head = git(dir, 'rev-parse', 'HEAD^{tree}')
  if (head !== tree) throw new LaneError(`${SITE}: the commit (tree ${head.slice(0, 9)}) is not the tree land check tested (${tree.slice(0, 9)}): commit exactly that work, or run land check again`)
}

/**
 * The files in the main checkout `dir` that a fast-forward from `from` to `to` would change and that hold
 * uncommitted edits of the owner, untracked files included.
 * @param {string} dir
 * @param {string} from
 * @param {string} to
 * @returns {string[]}
 */
export function blockers(dir, from, to) {
  const changing = changedFiles(dir, from, to)
  if (!changing.length) return []
  // Only the files the fast-forward changes are looked at, each on its own: untracked ones are listed one by
  // one, and ignored ones too, since a fast-forward must not overwrite them either. --no-optional-locks: status
  // must not write the owner's index.
  const out = execFileSync('git', ['--literal-pathspecs', '--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=all', '--ignored', '--', ...changing], {
    cwd: dir,
    env: gitEnv(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
  })
  const entries = out.split('\0').filter(Boolean)
  const edited = new Set()
  for (let i = 0; i < entries.length; i++) {
    edited.add(entries[i].slice(3))
    if (/^[RC]/.test(entries[i])) edited.add(entries[++i]) // a rename's old name follows
  }
  return changing.filter((f) => edited.has(f))
}

/**
 * The files git named when it refused to overwrite them.
 * @param {Error & { stderr?: string }} e
 * @returns {string[]}
 */
function overwritten(e) {
  const text = String(e.stderr ?? '')
  if (!/would be overwritten/.test(text)) return []
  return text.split('\n').filter((l) => /^\t/.test(l)).map((l) => l.trim())
}

/**
 * Put the lane's clean clones back on `main` and bring each up to its main checkout's `main` (`catchUp`), so the
 * lane never waits on an old `main`. Best effort.
 * @param {Workspace} ws
 * @returns {void}
 */
function laneToMain(ws) {
  for (const { repo, dir } of laneRepos(ws.agentsDir, ws.lane)) {
    try {
      if (git(dir, 'branch', '--show-current') === 'main' || uncommitted([{ repo, dir }]).length) continue
      git(dir, 'switch', '--quiet', 'main')
    } catch (e) {
      process.stderr.write(`lane: ${dir} was not put back on main: ${reason(e)}\n`)
    }
  }
  catchUp(ws.agentsDir, ws.lane)
  catchUpIdleLanes(ws.agentsDir, ws.lane)
}

/**
 * Copy the lane's stored app runs that ran on the code now on the app's `main` into its main checkout, so
 * the pre-push gate recognises them. A newer stored run on the same code is kept.
 * @param {Workspace} ws
 * @returns {void}
 */
function copyRuns(ws) {
  const from = readRuns(join(ws.agentsDir, ws.lane, APP, RUNS_FILE))
  const main = join(ws.root, APP)
  const fp = fingerprintOfCommit('refs/heads/main', { git: gitIn(main) })
  const target = join(main, RUNS_FILE)
  const to = readRuns(target)
  let changed = false
  for (const suite of SUITES) {
    const r = from[suite]
    if (!r || r.fingerprint !== fp) continue
    if (to[suite]?.fingerprint === fp && Date.parse(to[suite].at) >= Date.parse(r.at)) continue
    to[suite] = r
    changed = true
  }
  if (!changed) return
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(`${target}.${process.pid}.tmp`, `${JSON.stringify(to, null, 2)}\n`)
  renameSync(`${target}.${process.pid}.tmp`, target)
}

/**
 * `land finish`. In a lane: confirm the turn and the claim, confirm the check still matches, fast-forward each
 * main checkout, then the bookkeeping. In a main checkout: confirm, check that the committed code is what was
 * tested, then the bookkeeping. Every step can run again after a crash.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock, crashAfter?: number }} opts `crashAfter` (tests
 *   only) ends the process after that many steps
 * @returns {Promise<{ landed: string[], lines: string[] }>} the repositories this call fast-forwarded
 */
export async function landFinish({ workspace: ws, owner, lock, crashAfter = 0 }) {
  const ctx = { ws, owner, lock }
  let steps = 0
  const step = () => {
    steps += 1
    if (steps === crashAfter) process.exit(75)
  }
  const { turn, claim } = await lock(() => confirm(ws, owner))
  if (!claim) {
    // The claim goes only once everything landed: an interrupted finish left the lane and the turn.
    if (ws.lane) laneToMain(ws)
    await lock(() => freeTurn(ws, owner))
    return { landed: [], lines: [`${turn.key} had already landed; the turn is free`] }
  }
  step() // 1: the turn and the claim
  const check = turn.check
  if (!check) throw new LaneError('run land check first: nothing has been checked in this turn')
  if (ws.lane) confirmLaneCheck(ws, check, claim.landed ?? [])
  else if (ws.repo === APP && fingerprintOfCommit('HEAD', { git: gitIn(join(ws.root, APP)) }) !== check.fingerprint) {
    throw new LaneError('the code committed under src/ is not the code land check tested: commit exactly that work, or run land check again')
  } else if (ws.repo === SITE && check.siteTree) siteCommitted(join(ws.root, SITE), check.siteTree)
  step() // 2: the check still matches

  const landed = [...(claim.landed ?? [])]
  const now = []
  /**
   * What landing the app's tests settles: its runs go to the main checkout, the pair moves on, fixed known
   * failures leave the list. Done as soon as the app is on `main`, so a task whose other half waits keeps it.
   * @param {{ rotation?: number, fixed?: Record<string, string[]> }|undefined} books
   * @returns {Promise<void>}
   */
  const bookApp = async (books) => {
    if (ws.lane) copyRuns(ws)
    step()
    if (Number.isInteger(books?.rotation)) await lock(() => writeIndex(books.rotation + 1, pairFor(books.rotation, allProjects()), sharedRotation(ws.agentsDir)))
    step()
    if (books?.fixed) {
      await lock(() => {
        const known = readState(ws.agentsDir, KNOWN, {})
        writeState(ws.agentsDir, KNOWN, Object.fromEntries(Object.entries(known).map(([suite, names]) => [suite, names.filter((n) => !(books.fixed[suite] ?? []).includes(n))])))
      })
    }
    step()
  }
  const books = Number.isInteger(check.rotation) || check.fixed ? { rotation: check.rotation, fixed: check.fixed } : undefined
  if (ws.lane) {
    const plan = laneRepos(ws.agentsDir, ws.lane)
      .filter(({ repo }) => !landed.includes(repo))
      .map(({ repo, dir }) => ({ repo, dir, main: join(ws.root, repo), head: git(dir, 'rev-parse', 'HEAD') }))
      .filter(({ dir, head }) => Number(git(dir, 'rev-list', '--count', `refs/remotes/origin/main..${head}`)) > 0)
    for (const p of plan) {
      const on = git(p.dir, 'branch', '--show-current')
      if (on !== claim.branch) throw new LaneError(`${p.repo} in lane ${ws.lane} is on ${on || 'a detached HEAD'}, not ${claim.branch}: switch back to it`)
      const branch = git(p.main, 'branch', '--show-current')
      if (branch !== 'main') throw new LaneError(`the ${p.repo} main checkout is on ${branch || 'a detached HEAD'}, not main: nothing was landed. Ask the owner to switch it back to main`)
    }
    for (const p of plan) {
      git(p.main, 'fetch', '--quiet', p.dir, `refs/heads/${claim.branch}`)
      git(p.main, 'cat-file', '-e', `${p.head}^{commit}`)
      try {
        git(p.main, 'merge-base', '--is-ancestor', 'refs/heads/main', p.head)
      } catch {
        throw new LaneError(`main in ${p.repo} has moved since land begin: run land begin again (the turn stays yours), then land check`)
      }
    }
    // Recorded before anything moves, so a lane that takes this over has the final commits, and the app's
    // bookkeeping survives a crash after the app lands.
    const appNow = plan.some((p) => p.repo === APP)
    const current = await updateClaim(ctx, claim.key, (c) => ({
      ...c,
      shas: { ...c.shas, ...Object.fromEntries(plan.map((p) => [p.repo, p.head])) },
      ...(appNow ? { appBooks: books ?? null, booked: false } : {}),
    }))
    const booked = async () => {
      const c = readState(ws.agentsDir, `claims/${claim.key}.json`, null)
      await bookApp(c?.appBooks ?? undefined)
      await updateClaim(ctx, claim.key, (x) => ({ ...x, booked: true }))
    }
    if (landed.includes(APP) && current.booked === false) await booked() // landed before an interruption
    if (landed.includes(SITE)) copySiteRecord(ws) // likewise

    for (const p of plan) {
      let blocked = blockers(p.main, 'refs/heads/main', p.head)
      if (!blocked.length) {
        try {
          git(p.main, 'merge', '--quiet', '--ff-only', '--no-overwrite-ignore', p.head)
        } catch (e) {
          blocked = overwritten(e)
          if (!blocked.length) throw new LaneError(`${p.repo}: the fast-forward was refused: ${reason(e)}`)
        }
      }
      if (blocked.length) {
        const files = blocked.map((f) => `${p.repo}/${f}`)
        await lock(() => {
          const c = readState(ws.agentsDir, `claims/${claim.key}.json`, null)
          if (c) writeClaim(ws.agentsDir, { ...c, state: 'waiting', blockedBy: files, landed })
          freeTurn(ws, owner)
        })
        laneToMain(ws)
        throw new LandExit(
          `${claim.key} waits: the owner has uncommitted edits to ${files.join(', ')}, which this task also changes; nothing of theirs was touched.${landed.length ? ` Landed: ${landed.join(', ')}.` : ''} lane.mjs next offers it again once they are committed or dropped; go on to another task.`,
          3,
        )
      }
      landed.push(p.repo)
      now.push(p.repo)
      await updateClaim(ctx, claim.key, (c) => ({ ...c, landed: [...landed] }))
      step() // one per repository
      if (p.repo === APP) await booked()
      if (p.repo === SITE) {
        copySiteRecord(ws)
        step()
      }
    }
  } else await bookApp(books)

  // Only a landing whose code was tested shows `main` is not broken; bookkeeping alone does not.
  if (check.tested) await lock(() => resetFailures(ws.agentsDir))
  step()
  await lock(() => deleteClaim(ws.agentsDir, claim.key))
  step()
  if (ws.lane) laneToMain(ws)
  else catchUpIdleLanes(ws.agentsDir)
  step()
  await lock(() => freeTurn(ws, owner))
  const unrecorded = now.includes(SITE) && !check.siteTree ? [SITE_UNRECORDED] : []
  return { landed: now, lines: [`${claim.key} landed${now.length ? ` in ${now.join(', ')}` : ''}; the turn is free`, ...unrecorded] }
}

/**
 * `land abort`: give up the turn and keep the work. A stopped rebase is undone, which puts its branch back
 * where it was; squashed work is put back as the rebased commits.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock }} opts
 * @returns {Promise<void>}
 */
export async function landAbort({ workspace: ws, owner, lock }) {
  const turn = await lock(() => {
    const t = readTurn(ws.agentsDir)
    if (!isMine(t, ws, owner)) throw new LaneError(t ? `the landing turn is held by ${describeTurn(t)}, not this session` : 'this session does not hold the landing turn')
    return t
  })
  if (ws.lane) {
    for (const { repo, dir } of laneRepos(ws.agentsDir, ws.lane)) {
      if (rebasing(dir)) {
        git(dir, 'rebase', '--abort')
        continue
      }
      const st = turn.repos?.[repo]
      if (st?.rebased && st.onto !== st.rebased && git(dir, 'rev-parse', 'HEAD') === st.onto) git(dir, 'reset', '--quiet', '--soft', st.rebased)
    }
  }
  await lock(() => freeTurn(ws, owner))
}

/**
 * `ledger`: commit only `paths`, holding the turn for that moment. A session that holds the turn already keeps
 * it. Waits while another session holds it.
 *
 * In a main checkout the commit is made there, by path. In a lane it is bookkeeping with no task to carry it (the
 * Runner Log row or other `owed` edits of a batch that ended without another landing): the edits, made in the
 * lane's clone on `main`, are committed there, moved onto the main checkout's `main` if it has moved, and
 * fast-forwarded into the main checkout, so the main checkout holds them as soon as the command ends. Whatever
 * stops it in a lane, the clone's `main` is left where the main checkout's is, or where it was, with the edits
 * uncommitted again; nothing of the owner's is touched.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock, cwd: string, messageFile: string, paths: string[],
 *   pollMs?: number, log?: (line: string) => void, now?: () => number }} opts `paths` are relative to `cwd`
 * @returns {Promise<string>} the new commit
 */
export async function ledger({ workspace: ws, owner, lock, cwd, messageFile, paths, pollMs = POLL_MS, log = () => {}, now = Date.now }) {
  if (!paths.length) throw new LaneError('name the paths to commit after --')
  const message = resolve(cwd, messageFile)
  if (!existsSync(message)) throw new LaneError(`no message file at ${message}`)
  if (ws.lane) {
    const branch = git(cwd, 'branch', '--show-current')
    if (branch !== 'main') throw new LaneError(`ledger in a lane commits bookkeeping on main, and this clone is on ${branch || 'a detached HEAD'}: a task's edits land with it (land begin, land check, land finish)`)
  }
  const got = await briefTurn({ ws, owner, lock, pollMs, log, now, what: 'ledger' })
  const kept = 'kept' in got && got.kept
  try {
    try {
      git(cwd, 'add', '-A', '--', ...paths)
      git(cwd, 'commit', '--quiet', '-s', '-F', message, '--only', '--', ...paths)
    } catch (e) {
      throw new LaneError(`the commit failed: ${reason(e)}`)
    }
    if (ws.lane) return ledgerToMain(ws, cwd)
    catchUpIdleLanes(ws.agentsDir)
    return git(cwd, 'rev-parse', 'HEAD')
  } finally {
    if (!kept) await endBriefTurn({ ws, owner, lock })
  }
}

/**
 * Bring a lane's ledger commit, the clone's `HEAD` on `main`, into the main checkout: rebase it on the main
 * checkout's `main` when that has moved, then fast-forward the main checkout to it. Run under the turn. On any
 * failure the commit is undone and its edits are left uncommitted in the clone.
 * @param {Workspace} ws a lane
 * @param {string} cwd inside the lane's clone
 * @returns {string} the commit now on the main checkout's `main`
 */
function ledgerToMain(ws, cwd) {
  const dir = git(cwd, 'rev-parse', '--show-toplevel')
  const main = join(ws.root, ws.repo)
  let landed = false
  try {
    const left = uncommitted([{ repo: ws.repo, dir }])
    if (left.length) throw new LaneError(`ledger in a lane needs the clone clean apart from the named paths; also uncommitted: ${left.join(', ')}`)
    const branch = git(main, 'branch', '--show-current')
    if (branch !== 'main') throw new LaneError(`the ${ws.repo} main checkout is on ${branch || 'a detached HEAD'}, not main: nothing was committed. Ask the owner to switch it back to main`)
    git(dir, 'fetch', '--quiet', 'origin')
    const onto = git(dir, 'rev-parse', 'refs/remotes/origin/main')
    if (!isAncestor(dir, onto, 'HEAD')) {
      try {
        git(dir, 'rebase', '--quiet', onto)
      } catch (e) {
        try {
          git(dir, 'rebase', '--abort')
        } catch {
          // nothing to abort
        }
        throw new LaneError(`the edits conflict with main, which moved since this clone last fetched: nothing was committed. Run git merge --ff-only origin/main after git stash, redo the edits on the new main, and run ledger again (${reason(e)})`)
      }
    }
    const head = git(dir, 'rev-parse', 'HEAD')
    git(main, 'fetch', '--quiet', dir, 'refs/heads/main')
    const blocked = blockers(main, 'refs/heads/main', head)
    if (blocked.length) throw new LaneError(`the owner has uncommitted edits to ${blocked.map((f) => `${ws.repo}/${f}`).join(', ')}: nothing was committed. Keep the edits and run ledger again once those files are committed or dropped`)
    try {
      git(main, 'merge', '--quiet', '--ff-only', '--no-overwrite-ignore', head)
    } catch (e) {
      throw new LaneError(`the fast-forward of the ${ws.repo} main checkout was refused: ${reason(e)}`)
    }
    landed = true
    catchUpIdleLanes(ws.agentsDir, ws.lane)
    return head
  } finally {
    // The commit goes; its edits stay in the tree, on top of whichever main the clone is on now.
    if (!landed) git(dir, 'reset', '--quiet', 'HEAD~1')
  }
}

/**
 * @param {string} dir
 * @param {string} a
 * @param {string} b
 * @returns {boolean} whether `a` is an ancestor of `b`
 */
function isAncestor(dir, a, b) {
  try {
    git(dir, 'merge-base', '--is-ancestor', a, b)
    return true
  } catch {
    return false
  }
}

/** How long `fail` waits for the landing turn to mark the roadmap before leaving the mark owed. */
export const FAIL_WAIT_MS = 5 * 60 * 1000

/** The heading of the roadmap section that holds the queue. */
const NEXT_UP = '## Next up — recommended TODOs'

/**
 * Mark a task failed in the roadmap text, as `TODO/BUDGET.md` describes it: its **Next up** row's state becomes
 * `label`; its rows in **All open work** and in **Findings (open rows)** get a leading `⚠`; and the summary row's
 * "N queued" and "N ready for" counts become the number of ready rows left. The result must pass
 * `npm run roadmap:check` (`scripts/roadmap-waits.mjs`) whenever the text did.
 * @param {string} text `TODO/ROADMAP.md`
 * @param {string} id such as `ui-199`
 * @param {string} label such as `⚠ Failed 2026-12-19, branch lane/app-ui-199-1 in lane a2: red`
 * @returns {{ text: string } | { why: string }}
 */
export function markRows(text, id, label) {
  const link = `[\`${id}\`](`
  const next = /^(\|\s*\d+\s*\|)\s*▶ Ready[^|]*\|/
  let found = false
  const lines = text.split('\n').map((line) => {
    if (line.includes(link) && next.test(line)) {
      found = true
      return line.replace(next, `$1 ${label} |`)
    }
    if (line.startsWith(`| ${link}`)) return `| ⚠ ${line.slice(2)}` // All open work
    if (line.startsWith(`| \`${id}\` |`)) return `| ⚠ ${line.slice(2)}` // Findings (open rows)
    return line
  })
  if (!found) return { why: `no ▶ Ready Next up row for ${id}` }
  let marked = lines.join('\n')
  const start = marked.indexOf(NEXT_UP)
  if (start !== -1) {
    const rest = marked.slice(start + NEXT_UP.length).search(/\n#{2,3} /)
    const section = rest === -1 ? marked.slice(start) : marked.slice(start, start + NEXT_UP.length + rest)
    const ready = section.split('\n').filter((l) => /^\|\s*\d+\s*\|\s*▶ Ready[^|]*\|[^|]*\|\s*\[`[a-z]+-\d+[a-z]?`\]/.test(l)).length
    marked = marked
      .split('\n')
      .map((l) => (l.startsWith('| [Findings](#findings-open-rows) |') ? l.replace(/\d+ (queued|ready for)/g, `${ready} $1`) : l))
      .join('\n')
  }
  const problems = (md) => new Set([...staleWaits(md), ...staleCounts(md)])
  const before = problems(text)
  const added = [...problems(marked)].filter((p) => !before.has(p))
  if (added.length) return { why: `the mark would break npm run roadmap:check: ${added[0]}` }
  return { text: marked }
}

/**
 * Mark a website task failed in its `TODO/ROADMAP.md`: its ready **Findings queue** row's state becomes `label`, so
 * the queue (`queue-site.mjs`) no longer offers it, and so does the State cell of its **Open tasks** row, when it has
 * one. The website has no roadmap checker; the result must keep every row's cells and leave every other line as it
 * was.
 * @param {string} text the website's `TODO/ROADMAP.md`
 * @param {string} id such as `build-049`
 * @param {string} label as for `markRows`
 * @returns {{ text: string } | { why: string }}
 */
export function markSiteRow(text, id, label) {
  const lines = text.split('\n')
  const start = lines.findIndex((l) => /^## Findings queue/.test(l))
  const end = start === -1 ? -1 : lines.findIndex((l, i) => i > start && /^## /.test(l))
  const ready = /^(\|\s*\d+\s*\|)\s*▶ Ready[^|]*\|/
  const at = start === -1 ? -1 : lines.findIndex((l, i) => i > start && (end === -1 || i < end) && ready.test(l) && l.includes(`[\`${id}\`](`))
  if (at === -1) return { why: `no ▶ Ready Findings queue row for ${id}` }
  const queued = keepsCells(lines, at, lines[at].replace(ready, `$1 ${label} |`))
  if ('why' in queued) return queued
  const marked = queued.text.split('\n')
  const open = marked.findIndex((l) => /^## Open tasks/.test(l))
  const close = open === -1 ? -1 : marked.findIndex((l, i) => i > open && /^## /.test(l))
  const row = open === -1 ? -1 : marked.findIndex((l, i) => i > open && (close === -1 || i < close) && l.startsWith(`| [\`${id}\`](`))
  if (row === -1) return queued
  // The State cell is the last one.
  return keepsCells(marked, row, marked[row].replace(/\|[^|]*\|\s*$/, `| ${label} |`))
}

/**
 * Mark a step23mf task failed in its `TODO/ROADMAP.md`: its row in the first table gets `**blocked:** <label>` in its
 * Task cell, which step23mf's `/run-todos` and its queue (`queue-step.mjs`) skip. step23mf has no roadmap checker;
 * the result must keep every row's cells and leave every other line as it was.
 * @param {string} text step23mf's `TODO/ROADMAP.md`
 * @param {string} id such as `3mf-002`
 * @param {string} label as for `markRows`
 * @returns {{ text: string } | { why: string }}
 */
export function markStepRow(text, id, label) {
  const lines = text.split('\n')
  const first = lines.findIndex((l) => l.startsWith('|'))
  let at = -1
  for (let i = first + 2; first !== -1 && i < lines.length && lines[i].startsWith('|'); i++) {
    if (lines[i].split('|')[2]?.trim() === id) at = i
  }
  if (at === -1) return { why: `no row for ${id} in the first table` }
  const task = lines[at].replace(/\|\s*$/, '').split('|').at(-1)
  if (/needs user|blocked/i.test(task)) return { why: `the row for ${id} is already marked for the owner` }
  return keepsCells(lines, at, lines[at].replace(/\s*\|\s*$/, ` (**blocked:** ${label}) |`))
}

/**
 * @param {string[]} lines
 * @param {number} at the line to change
 * @param {string} line what it becomes
 * @returns {{ text: string } | { why: string }}
 */
function keepsCells(lines, at, line) {
  const cells = (l) => l.split('|').length
  if (cells(line) !== cells(lines[at])) return { why: 'the mark would change the row\'s cells' }
  return { text: lines.map((l, i) => (i === at ? line : l)).join('\n') }
}

/**
 * The repository whose roadmap lists a claim's task, and how to mark it there: native's tasks are in the app's.
 * @param {Claim} claim
 * @returns {{ repo: string, mark: (text: string, id: string, label: string) => { text: string } | { why: string } }}
 */
function roadmapOf(claim) {
  if (claim.repo === SITE) return { repo: SITE, mark: markSiteRow }
  if (claim.repo === STEP) return { repo: STEP, mark: markStepRow }
  return { repo: APP, mark: markRows }
}

/**
 * Take the landing turn for a moment's commit (a ledger commit or a failure mark): the caller's own turn is kept;
 * another live holder is waited for, until `deadline` when one is given.
 * @param {{ ws: Workspace, owner: Owner, lock: Lock, pollMs: number, log: (line: string) => void, now: () => number,
 *   deadline?: number, what: string }} opts
 * @returns {Promise<{ kept: boolean } | { holder: Turn }>} `holder` when the deadline passed first
 */
async function briefTurn({ ws, owner, lock, pollMs, log, now, deadline = Infinity, what }) {
  let told = ''
  for (;;) {
    const got = await lock(() => {
      const t = readTurn(ws.agentsDir)
      if (t && sameOwner(t.owner, owner)) return { kept: true }
      if (t && isAlive(t.owner)) return { holder: t }
      writeState(ws.agentsDir, TURN, { lane: laneOf(ws), repo: ws.repo, owner, key: null, since: new Date(now()).toISOString() })
      return { kept: false }
    })
    if (!('holder' in got) || now() + pollMs > deadline) return got
    const who = describeTurn(got.holder)
    if (who !== told) log(`${what}: waiting for the landing turn, held by ${who}`)
    told = who
    await sleep(pollMs)
  }
}

/**
 * Free a turn that `briefTurn` took.
 * @param {{ ws: Workspace, owner: Owner, lock: Lock }} ctx
 * @returns {Promise<void>}
 */
function endBriefTurn({ ws, owner, lock }) {
  return lock(() => {
    const t = readTurn(ws.agentsDir)
    if (t && sameOwner(t.owner, owner) && t.key === null) rmSync(join(ws.agentsDir, TURN), { force: true })
  })
}

/**
 * After `lane.mjs fail`: mark the task's roadmap rows `⚠` on the owner's `main`, holding the turn for that moment
 * and waiting for it at most `maxWaitMs`. The roadmap is the one of the task's own repository (`roadmapOf`): never
 * the app's for a website or step23mf task, even when the app has a row with the same id. In a lane the edit is
 * committed in the lane's clone of that repository, on `main`, and fast-forwarded into the main checkout like a
 * landing; in a main checkout it is committed there by path, as `ledger` does. It resets no failure streak. It never throws: whatever stops it, nothing is left changed (no
 * commit on the lane's `main`, no edited file) and the result says the mark is owed.
 * @param {{ workspace: Workspace, owner: Owner, lock: Lock, claim: Claim, why: string, pollMs?: number,
 *   maxWaitMs?: number, log?: (line: string) => void, now?: () => number }} opts
 * @returns {Promise<{ marked: boolean, line: string }>}
 */
export async function markFailed({ workspace: ws, owner, lock, claim, why, pollMs = POLL_MS, maxWaitMs = FAIL_WAIT_MS, log = () => {}, now = Date.now }) {
  const owed = (text) => ({ marked: false, line: `the ⚠ mark for ${claim.id} was not made (${text}): it is owed to the next landing` })
  let got
  try {
    got = await briefTurn({ ws, owner, lock, pollMs, log, now, deadline: now() + maxWaitMs, what: 'fail' })
  } catch (e) {
    return owed(reason(e))
  }
  if ('holder' in got) return owed(`the landing turn stayed with ${describeTurn(got.holder)}`)
  try {
    const date = new Date(now()).toISOString().slice(0, 10)
    const text = why.replace(/[|\n]/g, '/').slice(0, 120)
    const where = ws.lane ? `branch ${claim.branch} in lane ${ws.lane}` : `in the ${ws.repo} main checkout`
    const label = `⚠ Failed ${date}, ${where}: ${text}`
    const message = ['-m', `todo(${claim.id}): mark it failed ${ws.lane ? `in lane ${ws.lane}` : 'in the main checkout'}`, '-m', `${claim.branch ? `Its work stays on ${claim.branch}. ` : ''}${text}`]
    const target = roadmapOf(claim)
    const done = ws.lane ? markInLane(ws, claim, target, label, message) : markInMain(ws, claim, target, label, message)
    if (done) return owed(done)
    catchUpIdleLanes(ws.agentsDir, ws.lane)
    // Best effort: `next` forgets it anyway once it sees the row is no longer ▶ Ready.
    await lock(() => forgetUnmarked(ws.agentsDir, claim.key)).catch(() => {})
    // The session is in the repository whose roadmap this is, so the path is the one the prompts quote.
    return { marked: true, line: `${claim.id} is marked ⚠ in ${ROADMAP} on main${target.repo === SITE ? `\n${SITE_UNRECORDED}` : ''}` }
  } catch (e) {
    return owed(reason(e))
  } finally {
    if (!got.kept) await endBriefTurn({ ws, owner, lock }).catch(() => {})
  }
}

const ROADMAP = 'TODO/ROADMAP.md'

/**
 * Commit the mark in the lane's clone of the roadmap's repository on `main` and fast-forward the main checkout to
 * it. Whatever goes wrong, the clone's `main` ends where it began and its roadmap unedited.
 * @param {Workspace} ws
 * @param {Claim} claim
 * @param {ReturnType<typeof roadmapOf>} target
 * @param {string} label
 * @param {string[]} message `git commit` message flags
 * @returns {string|null} why it was not made, or null
 */
function markInLane(ws, claim, { repo, mark }, label, message) {
  const dir = join(ws.agentsDir, ws.lane, repo)
  const main = join(ws.root, repo)
  if (!existsSync(join(dir, '.git'))) return `lane ${ws.lane} has no ${repo} clone`
  if (git(dir, 'branch', '--show-current') !== 'main' || uncommitted([{ repo, dir }]).length) return `the lane's ${repo} clone is not clean on main`
  if (git(main, 'branch', '--show-current') !== 'main') return `the ${repo} main checkout is not on main`
  git(dir, 'fetch', '--quiet', 'origin')
  git(dir, 'merge', '--quiet', '--ff-only', 'refs/remotes/origin/main')
  const start = git(dir, 'rev-parse', 'HEAD')
  const original = readFileSync(join(dir, ROADMAP), 'utf8')
  const marked = mark(original, claim.id, label)
  if ('why' in marked) return marked.why
  let landed = false
  try {
    writeFileSync(join(dir, ROADMAP), marked.text)
    git(dir, 'commit', '--quiet', '-s', ...message, '--only', '--', ROADMAP)
    const head = git(dir, 'rev-parse', 'HEAD')
    git(main, 'fetch', '--quiet', dir, 'refs/heads/main')
    const blocked = blockers(main, 'refs/heads/main', head)
    if (blocked.length) return `the owner has uncommitted edits to ${blocked.map((f) => `${repo}/${f}`).join(', ')}`
    try {
      git(main, 'merge', '--quiet', '--ff-only', '--no-overwrite-ignore', head)
    } catch (e) {
      return `the fast-forward was refused: ${reason(e)}`
    }
    landed = true
    return null
  } finally {
    if (!landed) {
      // No stray commit and no edit left behind: the clone's main goes back where it began.
      if (git(dir, 'rev-parse', 'HEAD') !== start) git(dir, 'reset', '--quiet', '--keep', start)
      else if (readFileSync(join(dir, ROADMAP), 'utf8') !== original) writeFileSync(join(dir, ROADMAP), original)
    }
  }
}

/**
 * Commit the mark in the main checkout of the roadmap's repository by path, as `ledger` does, when nothing else
 * edits the roadmap there. Whatever goes wrong, the file is put back.
 * @param {Workspace} ws
 * @param {Claim} claim
 * @param {ReturnType<typeof roadmapOf>} target
 * @param {string} label
 * @param {string[]} message `git commit` message flags
 * @returns {string|null} why it was not made, or null
 */
function markInMain(ws, claim, { repo, mark }, label, message) {
  const dir = join(ws.root, repo)
  if (git(dir, 'branch', '--show-current') !== 'main') return `the ${repo} main checkout is not on main`
  if (git(dir, '--no-optional-locks', 'status', '--porcelain', '--', ROADMAP)) return `${repo}/${ROADMAP} has uncommitted edits`
  const original = readFileSync(join(dir, ROADMAP), 'utf8')
  const marked = mark(original, claim.id, label)
  if ('why' in marked) return marked.why
  let committed = false
  try {
    writeFileSync(join(dir, ROADMAP), marked.text)
    git(dir, 'commit', '--quiet', '-s', ...message, '--only', '--', ROADMAP)
    committed = true
    return null
  } finally {
    if (!committed) writeFileSync(join(dir, ROADMAP), original)
  }
}

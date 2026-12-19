// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const HERE = new URL('.', import.meta.url).pathname
const HAS_LOCKF = existsSync('/usr/bin/lockf')

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * @param {number} pid
 * @returns {boolean} true while the process exists
 */
function exists(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Poll until `fn` returns something truthy.
 * @template T
 * @param {() => T} fn
 * @param {number} [ms] give up after this long
 * @returns {Promise<T>}
 */
async function until(fn, ms = 4000) {
  const end = Date.now() + ms
  for (;;) {
    const v = fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out waiting')
    await sleep(20)
  }
}

describe.skipIf(!HAS_LOCKF)('slot', () => {
  let tmp // contains .agents and the lane clone
  let repo // the lane clone: <tmp>/.agents/a1/warpcad
  let agents
  /** @type {import('node:child_process').ChildProcess[]} */
  let started
  /** pid files written by the test's jobs */
  let pidFiles

  /**
   * Copy the slot scripts into a clone at `dir`.
   * @param {string} dir
   * @returns {string} the clone
   */
  function install(dir) {
    const dest = join(dir, 'scripts/agents')
    mkdirSync(dest, { recursive: true })
    for (const f of ['slot.mjs', 'process.mjs', 'workspace.mjs']) cpSync(join(HERE, f), join(dest, f))
    return dir
  }

  /**
   * Start the slot CLI. WARPCAD_SLOT and CI are removed, or the lock would be bypassed.
   * @param {string[]} args
   * @param {{ cwd?: string, env?: Record<string, string> }} [opts]
   * @returns {{ child: import('node:child_process').ChildProcess, out: () => string, err: () => string, done: Promise<number|null> }}
   */
  function run(args, opts = {}) {
    const env = { ...process.env, WARPCAD_SLOT_POLL_MS: '100', ...opts.env }
    delete env.WARPCAD_SLOT
    delete env.CI
    const cwd = opts.cwd ?? repo
    const child = spawn(process.execPath, [join(cwd, 'scripts/agents/slot.mjs'), ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    started.push(child)
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    const done = new Promise((resolve) => child.on('close', (code, sig) => resolve(code ?? (sig ? 128 : null))))
    return { child, out: () => out, err: () => err, done }
  }

  /**
   * A shell job that records its own pid, then runs `rest`.
   * @param {string} name
   * @param {string} rest
   * @returns {string[]} the command, ready to follow `--`
   */
  function job(name, rest) {
    const file = join(tmp, `${name}.pid`)
    pidFiles.push(file)
    return ['sh', '-c', `echo $$ > ${file}; ${rest}`]
  }

  /** @param {string} name */
  const jobPid = (name) =>
    until(() => {
      try {
        return Number(readFileSync(join(tmp, `${name}.pid`), 'utf8').trim()) || 0
      } catch {
        return 0 // the job has not written it yet
      }
    })

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'slot-')))
    repo = install(join(tmp, '.agents/a1/warpcad'))
    agents = join(tmp, '.agents')
    started = []
    pidFiles = []
  })

  afterEach(async () => {
    // Only pids this test started: its wrappers, its jobs and the holder it recorded.
    const pids = started.map((c) => c.pid)
    for (const f of pidFiles) {
      try {
        pids.push(Number(readFileSync(f, 'utf8').trim()))
      } catch {
        // job never started
      }
    }
    try {
      pids.push(JSON.parse(readFileSync(join(agents, 'locks/slot.json'), 'utf8')).pid)
    } catch {
      // no holder
    }
    for (const pid of pids) {
      if (Number.isInteger(pid) && pid > 1 && exists(pid)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // already gone
        }
      }
    }
    await sleep(50)
    rmSync(tmp, { recursive: true, force: true })
  })

  it('runs one command at a time, in the order they asked', async () => {
    const log = join(tmp, 'order.log')
    const runs = []
    for (const n of [1, 2, 3]) {
      runs.push(run(['--', 'sh', '-c', `echo start ${n} >> ${log}; sleep 0.3; echo end ${n} >> ${log}`]))
      await sleep(200)
    }
    await Promise.all(runs.map((r) => r.done))
    expect(readFileSync(log, 'utf8').trim().split('\n')).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3'])
  })

  it('passes the exit code through', async () => {
    expect(await run(['--', 'sh', '-c', 'exit 7']).done).toBe(7)
  })

  it('records the holder while it runs and logs the run on release', async () => {
    const a = run(['--label=e2e', '--', ...job('a', 'exec sleep 30')])
    const pid = await jobPid('a')
    const holder = await until(() => {
      try {
        const h = JSON.parse(readFileSync(join(agents, 'locks/slot.json'), 'utf8'))
        return h.pid === pid ? h : null
      } catch {
        return null
      }
    })
    expect(holder).toMatchObject({ label: 'e2e', lane: 'a1', repo: 'warpcad', pid })
    expect(typeof holder.start).toBe('string')
    expect(Number.isNaN(Date.parse(holder.since))).toBe(false)
    a.child.kill('SIGTERM')
    await a.done
    await until(() => !existsSync(join(agents, 'locks/slot.json')))
    const entry = JSON.parse(readFileSync(join(agents, 'state/slot-log.ndjson'), 'utf8').trim())
    expect(entry).toMatchObject({ label: 'e2e', lane: 'a1', repo: 'warpcad' })
    expect(entry.waitedMs).toBeGreaterThanOrEqual(0)
    expect(entry.heldMs).toBeGreaterThan(0)
  })

  it('does not wait for itself', async () => {
    const inside = join(repo, 'scripts/agents/slot.mjs')
    const r = run(['--', process.execPath, inside, '--', 'sh', '-c', 'echo nested ok'])
    expect(await r.done).toBe(0)
    expect(r.out()).toContain('nested ok')
  })

  it('treats a corrupt holder file as no holder', async () => {
    mkdirSync(join(agents, 'locks'), { recursive: true })
    for (const bad of ['{"pid": 12', '', 'null', '{"pid":"x"}']) {
      rmSync(join(agents, 'locks/slot.json'), { force: true })
      writeFileSync(join(agents, 'locks/slot.json'), bad)
      const r = run(['--', 'sh', '-c', 'echo fine'])
      expect(await r.done).toBe(0)
      expect(r.out()).toContain('fine')
    }
  })

  it('waits for a job whose holder was killed', async () => {
    const log = join(tmp, 'second.log')
    const a = run(['--label=first', '--', ...job('a', 'sleep 2')])
    const pid = await jobPid('a')
    // the job's parent is the inner process, whose parent is lockf
    const ppid = (p) => Number(spawnSyncPs(p))
    const lockfPid = ppid(ppid(pid))
    process.kill(lockfPid, 'SIGKILL')
    const b = run(['--', 'sh', '-c', `echo started > ${log}`])
    await until(() => b.err().includes(`job ${pid}`))
    expect(exists(pid)).toBe(true)
    expect(existsSync(log)).toBe(false) // the second command has not started while the job runs
    expect(await b.done).toBe(0)
    expect(exists(pid)).toBe(false) // it started only after the job ended
    expect(existsSync(log)).toBe(true)
    await a.done
  })

  it('stops the job on SIGTERM', async () => {
    const a = run(['--', ...job('a', 'exec sleep 30')])
    const pid = await jobPid('a')
    a.child.kill('SIGTERM')
    expect(await a.done).not.toBe(0)
    await until(() => !exists(pid), 2000)
  })

  it('runs directly without a workspace', async () => {
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'slot-bare-')))
    try {
      const dir = install(join(bare, 'warpcad'))
      const r = run(['--', 'sh', '-c', 'echo direct; exit 3'], { cwd: dir })
      expect(await r.done).toBe(3)
      expect(r.out()).toContain('direct')
      expect(readdirSync(bare)).toEqual(['warpcad'])
    } finally {
      rmSync(bare, { recursive: true, force: true })
    }
  })

  it('runs with a warning when lockf is missing', async () => {
    const r = run(['--', 'sh', '-c', 'exit 5'], { env: { WARPCAD_LOCKF: '/nonexistent' } })
    expect(await r.done).toBe(5)
    const lines = r.err().trim().split('\n').filter((l) => /lockf/.test(l))
    expect(lines).toHaveLength(1)
  })

  it('says who it is waiting for', async () => {
    const a = run(['--label=e2e', '--', ...job('a', 'exec sleep 30')])
    await jobPid('a')
    await until(() => existsSync(join(agents, 'locks/slot.json')))
    const b = run(['--', 'sh', '-c', 'true'])
    await until(() => b.err().includes('slot: waiting for a1 (e2e, held 0 min)'))
    a.child.kill('SIGTERM')
    expect(await b.done).toBe(0)
  })
})

/**
 * Parent pid of a process.
 * @param {number} pid
 * @returns {string}
 */
function spawnSyncPs(pid) {
  return execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).trim()
}

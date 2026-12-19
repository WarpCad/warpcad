// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawnPlan } from './slot.mjs'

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
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/**
 * Poll until `fn` returns something truthy. Waits for markers, never for a fixed time.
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
  /** @type {string[]} */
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
   * @returns {{ child: import('node:child_process').ChildProcess, out: () => string, err: () => string, done: Promise<number> }}
   */
  function run(args, opts = {}) {
    const env = { ...process.env, WARPCAD_SLOT_POLL_MS: '50', ...opts.env }
    delete env.WARPCAD_SLOT
    delete env.CI
    const cwd = opts.cwd ?? repo
    const script = join(repo, 'scripts/agents/slot.mjs')
    const child = spawn(process.execPath, [script, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    started.push(child)
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    // 'exit', not 'close': a helper that outlives the wrapper must not hold the test open
    const done = new Promise((resolve) => child.on('exit', (code, sig) => resolve(code ?? 128 + (sig === 'SIGKILL' ? 9 : 15))))
    return { child, out: () => out, err: () => err, done }
  }

  /** @param {string} name @returns {string} path of a marker file in the temp folder */
  const f = (name) => join(tmp, name)
  /** @param {string} name */
  const marker = (name) => existsSync(f(name))
  /** @param {string} name */
  const touch = (name) => writeFileSync(f(name), '')

  /**
   * A job that writes `<name>.pid` and `<name>.ready`, waits for `<name>.go`, then writes `<name>.end`.
   * Only absolute commands, so it also runs with an empty PATH. `prelude` runs first (for example a trap).
   * @param {string} name
   * @param {string} [prelude]
   * @returns {string[]} the command, ready to follow `--`
   */
  function gated(name, prelude = '') {
    pidFiles.push(f(`${name}.pid`))
    const q = (n) => `'${f(`${name}.${n}`)}'`
    return ['/bin/sh', '-c', `${prelude}\necho $$ > ${q('pid')}; : > ${q('ready')}; while [ ! -f ${q('go')} ]; do /bin/sleep 0.02; done; : > ${q('end')}`]
  }

  /** @param {string} name */
  const pidOf = (name) => Number(readFileSync(f(`${name}.pid`), 'utf8').trim())
  /** @param {string} name @param {boolean} [isLeader] @returns {Promise<number>} the pid, once the job is running and recorded */
  const running = async (name, isLeader = true) => {
    await until(() => marker(`${name}.ready`))
    const pid = pidOf(name)
    if (!isLeader) return pid // a worker below the job, which is not the recorded process
    // the wrapper records the job just after starting it
    await until(() => {
      try {
        const h = JSON.parse(readFileSync(join(agents, 'locks/slot.json'), 'utf8'))
        return h.pid === pid
      } catch {
        return false
      }
    })
    return pid
  }

  /**
   * A job that records whether `after` had ended when it started.
   * @param {string} name
   * @param {string} after marker name that must already exist
   * @returns {string[]}
   */
  function checks(name, after) {
    return ['/bin/sh', '-c', `if [ -f '${f(after)}' ]; then echo ok > '${f(`${name}.res`)}'; else echo bad > '${f(`${name}.res`)}'; fi`]
  }

  /** @param {string} name */
  const result = async (name) => (await until(() => marker(`${name}.res`)), readFileSync(f(`${name}.res`), 'utf8').trim())

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'slot-')))
    repo = install(join(tmp, '.agents/a1/warpcad'))
    agents = join(tmp, '.agents')
    started = []
    pidFiles = []
  })

  afterEach(async () => {
    // Only what this test started: its wrappers, the jobs it recorded and their groups.
    const pids = started.map((c) => c.pid)
    for (const file of pidFiles) {
      try {
        pids.push(Number(readFileSync(file, 'utf8').trim()))
      } catch {
        // the job never started
      }
    }
    try {
      pids.push(JSON.parse(readFileSync(join(agents, 'locks/slot.json'), 'utf8')).pid)
    } catch {
      // no holder
    }
    for (const pid of pids) {
      if (!Number.isInteger(pid) || pid <= 1) continue
      for (const target of [-pid, pid]) {
        try {
          process.kill(target, 'SIGKILL')
        } catch {
          // already gone
        }
      }
    }
    await sleep(50)
    rmSync(tmp, { recursive: true, force: true })
  })

  it('runs one command at a time, in the order they asked', async () => {
    const log = f('order.log')
    const hold = run(['--', ...gated('hold')])
    await running('hold')
    const runs = []
    for (const n of [1, 2, 3]) {
      const r = run(['--', 'sh', '-c', `echo start ${n} >> ${log}; sleep 0.2; echo end ${n} >> ${log}`])
      await until(() => r.err().includes('slot: waiting for a1'))
      await until(() => lockfOf(r.child.pid)) // lockf is running for it...
      await sleep(150) // ...and has asked for the lock, before the next one starts
      runs.push(r)
    }
    touch('hold.go')
    await Promise.all([hold.done, ...runs.map((r) => r.done)])
    expect(readFileSync(log, 'utf8').trim().split('\n')).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3'])
  })

  it('passes the exit code through', async () => {
    expect(await run(['--', 'sh', '-c', 'exit 7']).done).toBe(7)
  })

  it('records the holder while it runs and logs the run on release', async () => {
    const a = run(['--label=e2e', '--', ...gated('a')])
    const pid = await running('a')
    // the start time is added by a second write, a moment after the record
    const holder = await until(() => {
      const h = JSON.parse(readFileSync(join(agents, 'locks/slot.json'), 'utf8'))
      return h.start ? h : null
    })
    expect(holder).toMatchObject({ label: 'e2e', lane: 'a1', repo: 'warpcad', pid })
    expect(typeof holder.start).toBe('string')
    expect(holder.start.length).toBeGreaterThan(0)
    expect(Number.isNaN(Date.parse(holder.since))).toBe(false)
    touch('a.go')
    expect(await a.done).toBe(0)
    expect(existsSync(join(agents, 'locks/slot.json'))).toBe(false)
    const entry = JSON.parse(readFileSync(join(agents, 'state/slot-log.ndjson'), 'utf8').trim())
    expect(entry).toMatchObject({ label: 'e2e', lane: 'a1', repo: 'warpcad' })
    expect(entry.waitedMs).toBeGreaterThanOrEqual(0)
    expect(entry.heldMs).toBeGreaterThan(0)
  })

  it('sets WARPCAD_SLOT and puts the caller\'s node_modules/.bin first, and records the caller\'s repository', async () => {
    const other = join(repo, '..', 'warpcad-native')
    mkdirSync(join(other, 'node_modules/.bin'), { recursive: true })
    writeFileSync(join(other, 'node_modules/.bin/hello-tool'), '#!/bin/sh\necho "tool $WARPCAD_SLOT"\n')
    chmodSync(join(other, 'node_modules/.bin/hello-tool'), 0o755)
    const r = run(['--', 'hello-tool'], { cwd: other })
    expect(await r.done).toBe(0)
    expect(r.out()).toContain('tool 1')
    const entry = JSON.parse(readFileSync(join(agents, 'state/slot-log.ndjson'), 'utf8').trim())
    expect(entry).toMatchObject({ lane: 'a1', repo: 'warpcad-native' })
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
      writeFileSync(join(agents, 'locks/slot.json'), bad)
      const r = run(['--', 'sh', '-c', 'echo fine'])
      expect(await r.done).toBe(0)
      expect(r.out()).toContain('fine')
    }
  })

  /**
   * The lockf process of a wrapper.
   * @param {number} wrapperPid
   * @returns {number}
   */
  function lockfOf(wrapperPid) {
    const rows = execFileSync('ps', ['-o', 'pid=,ppid=,command=', '-ax'], { encoding: 'utf8' }).split('\n')
    for (const row of rows) {
      const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(row)
      if (m && Number(m[2]) === wrapperPid && m[3].includes('lockf')) return Number(m[1])
    }
    return 0
  }

  it('waits for a job whose lockf was killed', async () => {
    const a = run(['--label=first', '--', ...gated('a')])
    const pid = await running('a')
    const lockf = lockfOf(a.child.pid)
    expect(lockf).toBeGreaterThan(1)
    process.kill(lockf, 'SIGKILL') // a process this test started, through its wrapper
    const b = run(['--', ...checks('b', 'a.end')])
    await until(() => b.err().includes(`job ${pid}`))
    expect(b.err()).toContain(`kill -INT -${pid}`)
    expect(exists(pid)).toBe(true)
    touch('a.go')
    expect(await a.done).toBe(0) // the job kept running without lockf
    expect(await b.done).toBe(0)
    expect(await result('b')).toBe('ok')
  })

  it('frees the lock when the wrapper is killed, and the next job waits for the running job', async () => {
    const a = run(['--', ...gated('a', "trap '' INT TERM")])
    const pid = await running('a')
    process.kill(a.child.pid, 'SIGKILL')
    await a.done
    const b = run(['--', ...checks('b', 'a.end')])
    await until(() => b.err().includes(`job ${pid}`)) // b got the lock, and sees the orphaned job
    expect(exists(pid)).toBe(true)
    expect(marker('b.res')).toBe(false)
    touch('a.go')
    expect(await b.done).toBe(0)
    expect(await result('b')).toBe('ok')
  })

  it('keeps the slot until a helper that ignores the stop signal has finished', async () => {
    // a parent that blocks in spawnSync with no handlers (like e2e-rotate.mjs), and a worker that ignores INT and TERM
    const worker = `trap '' INT TERM; echo $$ > '${f('w.pid')}'; : > '${f('w.ready')}'; while [ ! -f '${f('w.go')}' ]; do /bin/sleep 0.02; done; : > '${f('w.end')}'`
    pidFiles.push(f('w.pid'))
    const parent = `require('child_process').spawnSync('/bin/sh', ['-c', ${JSON.stringify(worker)}], { stdio: 'inherit' })`
    const a = run(['--', process.execPath, '-e', parent], { env: { WARPCAD_SLOT_GRACE_MS: '60000' } })
    const w = await running('w', false)
    const b = run(['--', ...checks('b', 'w.end')])
    await until(() => b.err().includes('slot: waiting for a1'))
    a.child.kill('SIGTERM')
    await Promise.race([a.done, sleep(500)]) // a bug would let a, then b, finish by now
    expect(exists(w)).toBe(true)
    expect(marker('b.res')).toBe(false)
    touch('w.go')
    await until(() => marker('w.end'))
    await a.done
    expect(await b.done).toBe(0)
    expect(await result('b')).toBe('ok')
  })

  it('stops the job when only the wrapper gets SIGINT, and exits after it', async () => {
    const a = run(['--', ...gated('a', "trap 'echo int >> " + f('sigs') + "; : > " + f('a.go') + "' INT")])
    const pid = await running('a')
    a.child.kill('SIGINT')
    expect(await a.done).toBe(0) // the job saw INT, wrote its marker and ended on its own
    expect(readFileSync(f('sigs'), 'utf8').trim()).toBe('int')
    expect(exists(pid)).toBe(false)
  })

  it('ends a job that ignores SIGINT and SIGTERM by escalation, and exits only afterwards', async () => {
    const sigs = f('sigs')
    const a = run(['--', ...gated('a', `trap 'echo int >> '${sigs}'' INT; trap 'echo term >> '${sigs}'' TERM`)], { env: { WARPCAD_SLOT_GRACE_MS: '400' } })
    const pid = await running('a')
    a.child.kill('SIGTERM')
    const code = await a.done
    expect(exists(pid)).toBe(false) // gone by the time the wrapper exits
    expect(code).toBe(137)
    expect(readFileSync(sigs, 'utf8').trim().split('\n')).toEqual(['int', 'term'])
  })

  /** @param {string} file @returns {string[]} the lines a job recorded about the signals it got */
  const sigsIn = (file) => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean) : [])

  it('moves to the next signal at once on a later signal', async () => {
    const sigs = f('sigs')
    const a = run(['--', ...gated('a', `trap 'echo int >> ${sigs}' INT; trap 'echo term >> ${sigs}; exit 0' TERM`)], { env: { WARPCAD_SLOT_GRACE_MS: '60000', WARPCAD_SLOT_REPEAT_MS: '100' } })
    const pid = await running('a')
    a.child.kill('SIGINT')
    await until(() => sigsIn(sigs).includes('int'))
    await sleep(250) // past the window in which a repeat counts as the same request
    expect(exists(pid)).toBe(true) // INT does not end this job
    a.child.kill('SIGINT')
    expect(await a.done).toBe(0) // the later signal sent TERM
    expect(sigsIn(sigs)).toEqual(['int', 'term'])
  })

  it('counts two signals back to back (terminal and npm) as one request', async () => {
    const sigs = f('sigs')
    const a = run(['--', ...gated('a', `trap 'echo int >> ${sigs}' INT; trap 'echo term >> ${sigs}; exit 0' TERM`)], { env: { WARPCAD_SLOT_GRACE_MS: '60000' } })
    const pid = await running('a')
    a.child.kill('SIGINT')
    await until(() => sigsIn(sigs).includes('int')) // npm's copy arrives a moment after the terminal's
    a.child.kill('SIGINT')
    await sleep(300) // time in which a wrongly counted second signal would have sent TERM
    expect(sigsIn(sigs)).toEqual(['int'])
    expect(exists(pid)).toBe(true)
  })

  it('finishes the stop and clears the record when stderr is gone', async () => {
    // the leader ends on INT, a helper that ignores it lingers: the wrapper then writes a line to a dead stderr
    const helper = `(trap '' INT TERM; while [ ! -f '${f('h.go')}' ]; do /bin/sleep 0.02; done; : > '${f('h.end')}') &`
    pidFiles.push(f('a.pid'), f('h.pid'))
    const script = `trap 'exit 0' INT; ${helper} echo $! > '${f('h.pid')}'; echo $$ > '${f('a.pid')}'; : > '${f('a.ready')}'; while :; do /bin/sleep 0.02; done`
    const a = run(['--', '/bin/sh', '-c', script])
    const pid = await running('a')
    await until(() => marker('h.pid'))
    a.child.stderr.destroy() // the reader closes, like a terminal that went away
    a.child.kill('SIGINT')
    await until(() => !exists(pid)) // the leader is gone, the helper is not
    expect(marker('h.end')).toBe(false)
    touch('h.go')
    expect(await a.done).toBe(0)
    expect(marker('h.end')).toBe(true)
    expect(existsSync(join(agents, 'locks/slot.json'))).toBe(false)
  })

  it('ignores a stale record with no start time whose pid now belongs to another process', async () => {
    const other = spawn('/bin/sleep', ['300'], { detached: true, stdio: 'ignore' }) // a group leader that is not a job
    started.push(other)
    mkdirSync(join(agents, 'locks'), { recursive: true })
    const old = new Date(Date.now() - 3600_000).toISOString()
    writeFileSync(join(agents, 'locks/slot.json'), JSON.stringify({ label: 'old', lane: null, repo: 'x', pid: other.pid, start: null, since: old }))
    const r = run(['--', 'sh', '-c', 'echo ran'])
    expect(await r.done).toBe(0)
    expect(r.out()).toContain('ran')
    expect(r.err()).not.toContain(`job ${other.pid}`)
    expect(exists(other.pid)).toBe(true) // left alone
  })

  it('does not end a healthy job or let a second one in when ps fails', async () => {
    const env = { PATH: '/nonexistent' } // ps cannot be found, jobs use absolute paths
    const a = run(['--', ...gated('a')], { env })
    const pid = await running('a')
    const lockf = lockfOf(a.child.pid)
    process.kill(lockf, 'SIGKILL') // force the next one to rely on slot.json alone
    const b = run(['--', ...checks('b', 'a.end')], { env })
    await until(() => b.err().includes(`job ${pid}`))
    expect(exists(pid)).toBe(true)
    expect(marker('b.res')).toBe(false)
    touch('a.go')
    expect(await b.done).toBe(0)
    expect(await result('b')).toBe('ok')
    await a.done
  })

  it('waits for helpers that outlive a job that exited normally', async () => {
    const helper = `(trap '' INT TERM; while [ ! -f '${f('h.go')}' ]; do /bin/sleep 0.02; done; : > '${f('h.end')}') &`
    const a = run(['--', '/bin/sh', '-c', `${helper} echo $! > '${f('h.pid')}'; exit 3`])
    pidFiles.push(f('h.pid'))
    await until(() => marker('h.pid'))
    const b = run(['--', ...checks('b', 'h.end')])
    await until(() => b.err().includes('slot: waiting for a1'))
    await until(() => a.err().includes('waiting for its helper processes')) // the job has ended; its helper has not
    expect(marker('b.res')).toBe(false)
    touch('h.go')
    expect(await a.done).toBe(3)
    expect(await b.done).toBe(0)
    expect(await result('b')).toBe('ok')
  })

  /**
   * A job that waits for `a.go`, then exits and leaves a `sleep` behind in its process group.
   * @returns {string[]}
   */
  function leaves() {
    pidFiles.push(f('a.pid'), f('h.pid'))
    return ['/bin/sh', '-c', `/bin/sleep 300 & echo $! > '${f('h.pid')}'; echo $$ > '${f('a.pid')}'; : > '${f('a.ready')}'; while [ ! -f '${f('a.go')}' ]; do /bin/sleep 0.02; done`]
  }

  /** @param {string} text @param {string} part @returns {number} how often `part` is in `text` */
  const count = (text, part) => text.split(part).length - 1

  /**
   * Both wrappers name the leftover process and how to stop it, once each, however long they wait.
   * @param {number} pid the job's group
   * @param {...{ err: () => string }} wrappers
   */
  async function namesLeftover(pid, ...wrappers) {
    const line = `${pidOf('h')} /bin/sleep 300`
    for (const w of wrappers) await until(() => w.err().includes(line))
    await sleep(300) // several polls
    for (const w of wrappers) {
      expect(count(w.err(), line)).toBe(1)
      expect(w.err()).toContain(`kill -INT -${pid}`)
    }
  }

  it('names the processes left in the group, to the holder and to a queued waiter, once each', async () => {
    const a = run(['--', ...leaves()])
    const pid = await running('a')
    const b = run(['--', 'sh', '-c', 'true'])
    await until(() => b.err().includes('slot: waiting for a1')) // queued while the job was still running
    await sleep(150)
    expect(b.err()).not.toContain('kill -INT')
    touch('a.go')
    await namesLeftover(pid, a, b)
    process.kill(pidOf('h'), 'SIGKILL') // a process this test started, through its job
    expect(await a.done).toBe(0)
    expect(await b.done).toBe(0)
  })

  it('names them to the next in line when the wrapper is gone', async () => {
    const a = run(['--', ...leaves()])
    const pid = await running('a')
    process.kill(a.child.pid, 'SIGKILL')
    await a.done
    const b = run(['--', 'sh', '-c', 'true'])
    await until(() => b.err().includes(`job ${pid}`))
    touch('a.go')
    await namesLeftover(pid, b)
    process.kill(pidOf('h'), 'SIGKILL')
    expect(await b.done).toBe(0)
  })

  it('still says how to stop the group when ps fails', async () => {
    const a = run(['--', ...leaves()], { env: { PATH: '/nonexistent' } })
    const pid = await running('a')
    touch('a.go')
    await until(() => a.err().includes(`kill -INT -${pid}`))
    process.kill(pidOf('h'), 'SIGKILL')
    expect(await a.done).toBe(0)
  })

  it('ends a waiting wrapper on a signal without starting its job or touching the holder', async () => {
    const a = run(['--', ...gated('a')])
    const pid = await running('a')
    const b = run(['--', ...checks('b', 'a.end')])
    await until(() => b.err().includes('slot: waiting for a1'))
    await sleep(300)
    const lockf = lockfOf(b.child.pid)
    b.child.kill('SIGTERM')
    expect(await b.done).toBe(143)
    await until(() => !exists(lockf))
    expect(exists(pid)).toBe(true)
    expect(marker('b.res')).toBe(false)
    touch('a.go')
    expect(await a.done).toBe(0)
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

  it('runs with a warning when lockf is missing, and still sets WARPCAD_SLOT', async () => {
    const r = run(['--', 'sh', '-c', 'echo slot=$WARPCAD_SLOT; exit 5'], { env: { WARPCAD_LOCKF: '/nonexistent' } })
    expect(await r.done).toBe(5)
    expect(r.out()).toContain('slot=1')
    const lines = r.err().trim().split('\n').filter((l) => /lockf/.test(l))
    expect(lines).toHaveLength(1)
  })

  it('says who it is waiting for', async () => {
    const a = run(['--label=e2e', '--', ...gated('a')])
    await running('a')
    const b = run(['--', 'sh', '-c', 'true'])
    await until(() => b.err().includes('slot: waiting for a1 (e2e, held 0 min)'))
    touch('a.go')
    expect(await b.done).toBe(0)
    await a.done
  })
})

describe('spawnPlan', () => {
  const dir = 'C:\\repo\\node_modules\\.bin'
  const env = { Path: `C:\\node;${dir}`, PATHEXT: '.EXE;.CMD', ComSpec: 'C:\\Windows\\cmd.exe' }
  const files = new Set(['C:\\node\\node.exe', `${dir}\\vite.cmd`])
  const found = (f) => files.has(f)

  it('spawns as given off Windows', () => {
    expect(spawnPlan(['vite', 'build', 'a b'], 'darwin', env, found)).toEqual({ file: 'vite', args: ['build', 'a b'], options: {} })
  })
  it('runs a .cmd shim through cmd.exe with every argument escaped twice', () => {
    expect(spawnPlan(['vite', 'build', 'a b', 'x&y'], 'win32', env, found)).toEqual({
      file: 'C:\\Windows\\cmd.exe',
      args: ['/d', '/s', '/c', `"${dir}\\vite.cmd ^^^"build^^^" ^^^"a^^^ b^^^" ^^^"x^^^&y^^^""`],
      options: { windowsVerbatimArguments: true },
    })
  })
  it('keeps quotes and trailing backslashes inside their argument', () => {
    const { args } = spawnPlan(['vite', 'say "hi"', 'dir\\'], 'win32', env, found)
    expect(args[3]).toBe(`"${dir}\\vite.cmd ^^^"say^^^ \\^^^"hi\\^^^"^^^" ^^^"dir\\\\^^^""`)
  })
  it('spawns an .exe directly, so Node does the quoting', () => {
    expect(spawnPlan(['node', 'a b'], 'win32', env, found)).toEqual({ file: 'C:\\node\\node.exe', args: ['a b'], options: {} })
  })
  it('leaves an unknown command for spawn to report', () => {
    expect(spawnPlan(['nope'], 'win32', env, found)).toEqual({ file: 'nope', args: [], options: {} })
  })
})

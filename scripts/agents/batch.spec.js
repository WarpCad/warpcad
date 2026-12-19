// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { changeBatch, parseBatch, readBatch } from './batch.mjs'
import { isolateGit, makeRepos } from './testRepos.js'

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))

let tmp
let restore
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'batch-')))
  restore = isolateGit(tmp)
})
afterEach(() => {
  restore()
  rmSync(tmp, { recursive: true, force: true })
})

/** @param {string[]} args @returns {object} the batch after one action */
const act = (args, now = Date.parse('2026-12-19T10:00:00Z')) => changeBatch({ agentsDir: join(tmp, '.agents'), lane: 'a2', ...parseBatch(args), now })

describe('a lane batch', () => {
  it('records a batch from start to end', () => {
    expect(readBatch(join(tmp, '.agents'), 'a2')).toBeNull()
    act(['start', '--size=3', '--cap-hours=3'])
    act(['waiting', '--id=io-063'])
    act(['done', '--id=ui-201'])
    act(['failed', '--id=ui-199', '--why=red | twice', '--branch=lane/app-ui-199-1'])
    act(['done', '--id=io-063']) // landed later: no longer waiting
    act(['owe', '--what=Runner Log row for lane a2'])
    const ended = act(['end', '--because=batch size reached'], Date.parse('2026-12-19T13:00:00Z'))
    expect(ended).toEqual({
      lane: 'a2',
      startedAt: '2026-12-19T10:00:00.000Z',
      size: 3,
      capHours: 3,
      done: ['ui-201', 'io-063'],
      waiting: [],
      failed: [{ id: 'ui-199', why: 'red | twice', branch: 'lane/app-ui-199-1' }],
      owed: ['Runner Log row for lane a2'],
      endedBecause: 'batch size reached',
      endedAt: '2026-12-19T13:00:00.000Z',
    })
  })

  it('carries what is owed into the next batch, and refuses a second open one', () => {
    act(['start', '--size=3', '--cap-hours=3'])
    act(['owe', '--what=ui-199: mark it'])
    expect(() => act(['start', '--size=3', '--cap-hours=3'])).toThrow('still open')
    act(['end', '--because=cap'])
    expect(act(['start', '--size=2', '--cap-hours=1'])).toMatchObject({ size: 2, done: [], owed: ['ui-199: mark it'], endedBecause: null })
    expect(act(['paid']).owed).toEqual([])
  })

  it('takes only its own flags and values', () => {
    expect(() => parseBatch(['rm'])).toThrow('batch takes one of')
    expect(() => parseBatch(['done'])).toThrow('needs --id=')
    expect(() => parseBatch(['done', '--id=x', '--why=y'])).toThrow('takes --id=')
    expect(() => act(['start', '--size=0', '--cap-hours=3'])).toThrow('whole --size')
    act(['start', '--size=1', '--cap-hours=3'])
    expect(() => act(['done', '--id=../../x'])).toThrow('not a task id')
  })

  it('is kept under .agents by the command, for the caller lane', () => {
    makeRepos(tmp, { lfs: false, repos: ['warpcad'] })
    const env = { ...process.env }
    for (const key of ['CI', 'WARPCAD_SLOT', 'CLAUDE_PID']) delete env[key]
    const run = (...args) => JSON.parse(execFileSync(process.execPath, [CLI, 'batch', ...args], { cwd: join(tmp, 'warpcad'), env, encoding: 'utf8' }))
    expect(run('start', '--size=3', '--cap-hours=3')).toMatchObject({ lane: 'main', size: 3 })
    expect(run()).toMatchObject({ lane: 'main', done: [] })
    expect(readBatch(join(tmp, '.agents'), 'main')).toMatchObject({ size: 3 })
  })
})

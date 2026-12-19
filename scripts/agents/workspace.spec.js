// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findWorkspace } from './workspace.mjs'

describe('findWorkspace', () => {
  let tmp
  let bare
  beforeEach(() => {
    // macOS temporary folders are symlinked, so compare against the resolved path.
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ws-')))
    bare = realpathSync(mkdtempSync(join(tmpdir(), 'ws-bare-')))
    mkdirSync(join(tmp, 'warpcad'))
    mkdirSync(join(tmp, '.agents/a1/warpcad'), { recursive: true })
    mkdirSync(join(bare, 'warpcad'))
  })
  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
  })

  it('finds the workspace from a main checkout', () => {
    expect(findWorkspace(join(tmp, 'warpcad'), {})).toEqual({ agentsDir: join(tmp, '.agents'), root: tmp, lane: null, repo: 'warpcad' })
  })

  it('finds the workspace and lane from a lane clone', () => {
    expect(findWorkspace(join(tmp, '.agents/a1/warpcad'), {})).toEqual({ agentsDir: join(tmp, '.agents'), root: tmp, lane: 'a1', repo: 'warpcad' })
  })

  it('returns null when CI is set to a non-empty value', () => {
    expect(findWorkspace(join(tmp, 'warpcad'), { CI: 'true' })).toBeNull()
  })

  it('ignores an empty CI value', () => {
    expect(findWorkspace(join(tmp, 'warpcad'), { CI: '' })).not.toBeNull()
  })

  it('returns null without an .agents folder', () => {
    expect(findWorkspace(join(bare, 'warpcad'), {})).toBeNull()
  })

  it('returns null when .agents is a file', () => {
    writeFileSync(join(bare, '.agents'), '')
    expect(findWorkspace(join(bare, 'warpcad'), {})).toBeNull()
  })

  it('resolves symlinks first', () => {
    // a symlink elsewhere that points at the lane clone still reports the lane
    const link = join(bare, 'link')
    symlinkSync(join(tmp, '.agents/a1/warpcad'), link)
    expect(findWorkspace(link, {})?.lane).toBe('a1')
  })
})

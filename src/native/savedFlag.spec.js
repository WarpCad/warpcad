// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck
import { describe, expect, it, vi } from 'vitest'

import { readSavedBeforeFlag, writeSavedBeforeFlag } from './savedFlag.js'

const bridge = (invoke) => ({ __TAURI_INTERNALS__: { invoke } })

describe('the native saved-before flag (io-064)', () => {
  it('reads true only when the shell says true', async () => {
    const yes = vi.fn(async () => true)
    expect(await readSavedBeforeFlag(bridge(yes))).toBe(true)
    expect(yes).toHaveBeenCalledWith('saved_before_get', {})
    expect(await readSavedBeforeFlag(bridge(async () => false))).toBe(false)
    expect(await readSavedBeforeFlag(bridge(async () => 'true'))).toBe(false)
  })

  it('writes with a command that carries no path', async () => {
    const invoke = vi.fn(async () => null)
    await writeSavedBeforeFlag(bridge(invoke))
    expect(invoke).toHaveBeenCalledWith('saved_before_set', {})
  })

  it('never throws: no bridge, or a shell without the commands', async () => {
    const missing = bridge(async (cmd) => {
      throw new Error(`Command ${cmd} not found`)
    })
    for (const global of [{}, missing]) {
      expect(await readSavedBeforeFlag(global)).toBe(false)
      await expect(writeSavedBeforeFlag(global)).resolves.toBeUndefined()
    }
  })
})

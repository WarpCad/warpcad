// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useFileMenuStore } from '../../stores/fileMenu.js'
import { setPersistenceDependencies } from '../../stores/persistence.js'
import ReplaceConfirmDialog from './ReplaceConfirmDialog.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-190`: the Replace dialog's wording follows where the page runs. The button says **Save** wherever
 * Save writes a file (`canSaveInPlace`: the File System Access API and the native app), **Download** elsewhere,
 * and the sentences name "this app" in the native shell.
 */

const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)
const text = (id) => q(id).textContent.replace(/\s+/g, ' ').trim()

const MODES = [
  { mode: 'fallback', canSaveInPlace: false, native: false, button: 'Download yours first', keeper: 'browser' },
  { mode: 'native', canSaveInPlace: true, native: false, button: 'Save yours first', keeper: 'browser' },
  { mode: 'native-app', canSaveInPlace: true, native: true, button: 'Save yours first', keeper: 'app' },
]

describe.each(MODES)('in $mode mode', ({ mode, canSaveInPlace, native, button, keeper }) => {
  beforeEach(() => {
    if (native) globalThis.__TAURI_INTERNALS__ = {}
    setActivePinia(createPinia())
    setPersistenceDependencies({
      backend: { load: async () => null, save: async () => {}, keepUnreadable: async () => {} },
      files: {
        capabilities: { mode, canSaveInPlace, saveLabel: 'Save', saveAsLabel: null, openLabel: 'Open…' },
        save: async () => ({ ok: true, mode, name: 'a.warpcad' }),
        open: async () => ({ ok: false, cancelled: true }),
        adopt() {},
        forgetHandle() {},
      },
    })
  })

  afterEach(() => {
    setPersistenceDependencies(null)
    delete globalThis.__TAURI_INTERNALS__
  })

  async function ask(kind) {
    mount(ReplaceConfirmDialog, { attachTo: document.body })
    useFileMenuStore().confirm = kind
    await nextTick()
    await nextTick()
  }

  it(`the shared copy question offers "${button}" and names this ${keeper}`, async () => {
    await ask('share')
    expect(text('file-open-confirm-save')).toBe(button)
    expect(text('file-open-confirm')).toContain(`the project this ${keeper} has open`)
  })

  it(`New says the copy this ${keeper} keeps is replaced too`, async () => {
    await ask('new')
    expect(text('file-open-confirm')).toContain(`the copy this ${keeper} keeps is replaced too`)
  })
})

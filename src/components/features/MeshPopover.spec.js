// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

import MeshPopover from './MeshPopover.vue'
import { recordsForDrop } from '../../core/library.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

enableAutoUnmount(afterEach)

describe('MeshPopover: a refused Mesh (TODO/ui-197)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('says so in plain words, as an alert', async () => {
    const documentStore = useDocumentStore()
    const ids = [0, 60].map((x) => {
      const records = recordsForDrop('gear.spur', { x, y: 0 }, documentStore.raw, {})
      documentStore.appendAll(records, { origin: 'local' })
      return String(records[0].id)
    })
    useSelectionStore().selectMany(ids)
    const wrapper = mount(MeshPopover)
    vi.spyOn(documentStore, 'appendAll').mockImplementation(() => {
      throw new Error('document.append: group.mesh could not be applied — primitive.cylinder: height must be a positive number of millimetres, got 0')
    })
    await wrapper.get('[data-testid="mesh-commit"]').trigger('click')
    const error = wrapper.get('[data-testid="mesh-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toBe('Height must be more than 0 mm.')
  })
})

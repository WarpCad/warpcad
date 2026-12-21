// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

enableAutoUnmount(afterEach)

import MirrorPopover from './MirrorPopover.vue'
import { useSelectedOperands } from '../../composables/useSelectedBody.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

/** The Mirror popover on its own (`TODO/ui-201`); the toolbar's gates are `OperationsToolbar.spec.js`'s. Every length is millimetres, Z-up. */
describe('MirrorPopover (TODO/ui-201)', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
    documentStore.append(
      { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 20, 30], center: [0, 0, 15] } },
      { origin: 'local' },
    )
    selection.select('cube-1')
  })

  /** The operand the toolbar would hand the popover for the selection. */
  function operand() {
    return useSelectedOperands().value[0]
  }

  function open() {
    return mount(MirrorPopover, { props: { operand: operand() } })
  }

  it('commit appends a mirror record for the operand, selects the new copy and emits close', async () => {
    const wrapper = open()
    const append = vi.spyOn(documentStore, 'append')

    await wrapper.get('[data-testid="mirror-axis"]').setValue('y')
    await wrapper.get('[data-testid="mirror-plane"]').setValue(7)
    await wrapper.get('[data-testid="mirror-commit"]').trigger('click')

    const [record, transaction] = append.mock.calls[0]
    expect(record).toMatchObject({ op: 'transform.mirror', target: 'cube-1' })
    expect(record).not.toHaveProperty('supersedes')
    expect(record.params).toMatchObject({ axis: 'y', pointMm: [0, 7, 0] })
    expect(transaction).toEqual({ origin: 'local' })
    expect(selection.ids).toEqual([record.id])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('a refused commit shows the reason and stays open', async () => {
    const wrapper = open()
    vi.spyOn(documentStore, 'append').mockImplementation(() => {
      throw new Error('the mirror was refused')
    })
    await wrapper.get('[data-testid="mirror-commit"]').trigger('click')

    const error = wrapper.get('[data-testid="mirror-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toContain('the mirror was refused')
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('Cancel emits close', async () => {
    const wrapper = open()
    await wrapper.get('[data-testid="mirror-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

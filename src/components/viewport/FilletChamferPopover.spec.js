// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

enableAutoUnmount(afterEach)

import FilletChamferPopover from './FilletChamferPopover.vue'
import { useSelectedOperands } from '../../composables/useSelectedBody.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

/** The Fillet/Chamfer popover on its own (`TODO/ui-201`); the toolbar's gates are `OperationsToolbar.spec.js`'s. Every length is millimetres, Z-up. */
describe('FilletChamferPopover (TODO/ui-201)', () => {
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

  /** @param {'modify.filletRim' | 'modify.chamferRim'} op */
  function open(op) {
    return mount(FilletChamferPopover, { props: { op, operand: operand() } })
  }

  it.each([
    ['modify.filletRim', 'Fillet', 'Rounds the whole rim'],
    ['modify.chamferRim', 'Chamfer', 'Bevels the whole rim'],
  ])('%s is titled and worded as a face operation', (op, label, note) => {
    const wrapper = open(/** @type {'modify.filletRim' | 'modify.chamferRim'} */ (op))
    const frame = wrapper.get('[data-testid="fillet-chamfer-popover"]')
    expect(frame.attributes('data-op')).toBe(op)
    expect(frame.attributes('aria-label')).toBe(label)
    expect(frame.text()).toContain(note)
    expect(wrapper.get('[data-testid="fillet-chamfer-commit"]').text()).toBe(label)
  })

  it('commit appends the in-place record on the operand it was given, reselects it and emits close', async () => {
    const wrapper = open('modify.chamferRim')
    const append = vi.spyOn(documentStore, 'append')
    const commit = wrapper.get('[data-testid="fillet-chamfer-commit"]')
    expect(commit.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="fillet-chamfer-face"]').setValue('z+')
    await wrapper.get('[data-testid="fillet-chamfer-radius"]').setValue(3)
    await commit.trigger('click')

    expect(append).toHaveBeenCalledTimes(1)
    const [record, transaction] = append.mock.calls[0]
    expect(record).toMatchObject({ op: 'modify.chamferRim', target: 'cube-1', supersedes: 'cube-1' })
    expect(record.params).toEqual({ radius: 3, orientation: 'z+' })
    expect(transaction).toEqual({ origin: 'local' })
    expect(selection.ids).toEqual(['cube-1'])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('a radius the kernel refuses shows the reason and stays open', async () => {
    const wrapper = open('modify.filletRim')
    await wrapper.get('[data-testid="fillet-chamfer-radius"]').setValue(40)
    await wrapper.get('[data-testid="fillet-chamfer-commit"]').trigger('click')

    const error = wrapper.get('[data-testid="fillet-chamfer-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toMatch(/radius/i)
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('Cancel emits close and appends nothing', async () => {
    const wrapper = open('modify.filletRim')
    const append = vi.spyOn(documentStore, 'append')
    await wrapper.get('[data-testid="fillet-chamfer-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(append).not.toHaveBeenCalled()
  })
})

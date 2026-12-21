// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

enableAutoUnmount(afterEach)

import ResizeBisectPopover from './ResizeBisectPopover.vue'
import { useSelectedOperands } from '../../composables/useSelectedBody.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

/** The Enlarge/Fit/Bisect popover on its own (`TODO/ui-201`); the toolbar's gates are `OperationsToolbar.spec.js`'s. Every length is millimetres, Z-up. */
describe('ResizeBisectPopover (TODO/ui-201)', () => {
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

  /** @param {'modify.enlarge' | 'modify.fit' | 'modify.bisect'} op */
  function open(op) {
    return mount(ResizeBisectPopover, { props: { op, operand: operand() } })
  }

  /** @param {ReturnType<typeof open>} wrapper @param {string} testid */
  const field = (wrapper, testid) => wrapper.get(`[data-testid="${testid}"]`)
  /** @param {ReturnType<typeof open>} wrapper @param {string} testid @returns {string} */
  const typed = (wrapper, testid) => /** @type {HTMLInputElement} */ (field(wrapper, testid).element).value

  it('Enlarge commits a per-axis delta in place, only once one axis is non-zero', async () => {
    const wrapper = open('modify.enlarge')
    const append = vi.spyOn(documentStore, 'append')
    expect(field(wrapper, 'resize-commit').attributes('disabled')).toBeDefined()
    expect(field(wrapper, 'resize-commit').text()).toBe('Enlarge')

    await field(wrapper, 'resize-enlarge-dy').setValue(4)
    await field(wrapper, 'resize-commit').trigger('click')

    const [record, transaction] = append.mock.calls[0]
    expect(record).toMatchObject({ op: 'modify.enlarge', target: 'cube-1', supersedes: 'cube-1' })
    expect(record.params).toEqual({ deltaMm: [0, 4, 0] })
    expect(transaction).toEqual({ origin: 'local' })
    expect(selection.ids).toEqual(['cube-1'])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('Fit opens at the body’s own size and commits the target size with Keep aspect ratio', async () => {
    const wrapper = open('modify.fit')
    const append = vi.spyOn(documentStore, 'append')
    expect(typed(wrapper, 'resize-fit-x')).toBe('10')
    expect(typed(wrapper, 'resize-fit-y')).toBe('20')
    expect(typed(wrapper, 'resize-fit-z')).toBe('30')
    expect(field(wrapper, 'resize-commit').attributes('disabled')).toBeDefined()

    await field(wrapper, 'resize-fit-x').setValue(15)
    await field(wrapper, 'resize-commit').trigger('click')

    expect(append.mock.calls[0][0]).toMatchObject({ op: 'modify.fit', supersedes: 'cube-1' })
    expect(append.mock.calls[0][0].params).toEqual({ sizeMm: [15, 20, 30], keepAspectRatio: false })
  })

  it('Bisect needs an offset, and a zero Angle commits the straight cut’s two params', async () => {
    const wrapper = open('modify.bisect')
    const append = vi.spyOn(documentStore, 'append')
    expect(field(wrapper, 'resize-commit').attributes('disabled')).toBeDefined()

    await field(wrapper, 'resize-bisect-axis').setValue('z')
    await field(wrapper, 'resize-bisect-offset').setValue(12)
    await field(wrapper, 'resize-commit').trigger('click')

    expect(append.mock.calls[0][0]).toMatchObject({ op: 'modify.bisect', supersedes: 'cube-1' })
    expect(append.mock.calls[0][0].params).toEqual({ axis: 'z', offsetMm: 12 })
  })

  it('a change the kernel refuses shows the reason and stays open', async () => {
    const wrapper = open('modify.enlarge')
    await field(wrapper, 'resize-enlarge-dx').setValue(-50)
    await field(wrapper, 'resize-commit').trigger('click')

    const error = field(wrapper, 'resize-error')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text().length).toBeGreaterThan(0)
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('Cancel emits close', async () => {
    const wrapper = open('modify.fit')
    await field(wrapper, 'resize-cancel').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

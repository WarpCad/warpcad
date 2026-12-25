// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — a hand-built row view; the component is typechecked.
import { createPinia, setActivePinia } from 'pinia'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

enableAutoUnmount(afterEach)

import { useDocumentStore } from '../../stores/document.js'
import { useTimelineStore } from '../../stores/timeline.js'
import TimelineRow from './TimelineRow.vue'

/**
 * `TODO/ui-220` — a row with more operands than the limit reads short, and lists them all
 * under itself only while it is selected.
 */

/** A union of `count` cubes, as the History row view of its last step. */
function unionRow(count) {
  setActivePinia(createPinia())
  const documentStore = useDocumentStore()
  const ids = Array.from({ length: count }, (_, i) => `c${i + 1}`)
  ids.forEach((id, i) => {
    documentStore.raw.append(
      { id, op: 'primitive.cuboid', name: `Cube ${i + 1}`, params: { size: [10, 10, 10], center: [i * 5, 0, 5] } },
      { origin: 'local' },
    )
  })
  documentStore.raw.append(
    { id: 'u', op: 'boolean.union', target: ids[0], operands: ids.slice(1), consumes: ids },
    { origin: 'local' },
  )
  documentStore.version += 1
  return useTimelineStore().rows.at(-1)
}

const LIST = '[data-testid="timeline-all-names"]'

describe('TimelineRow — the full operand list', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => {}
  })

  it('shows every name under the selected row, in a block a keyboard can scroll', async () => {
    const wrapper = mount(TimelineRow, { props: { row: unionRow(6), selected: false } })
    expect(wrapper.find(LIST).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Cube 6')
    await wrapper.setProps({ selected: true })
    const list = wrapper.find(LIST)
    expect(list.text()).toBe('Union Cube 1 + Cube 2 + Cube 3 + Cube 4 + Cube 5 + Cube 6')
    expect(list.attributes('tabindex')).toBe('0')
    expect(list.attributes('aria-label')).toBe('Every name in this step')
    await wrapper.setProps({ selected: false })
    expect(wrapper.find(LIST).exists()).toBe(false)
  })

  it('adds no block to a selected row that already names everything', () => {
    const wrapper = mount(TimelineRow, { props: { row: unionRow(2), selected: true } })
    expect(wrapper.find(LIST).exists()).toBe(false)
  })
})
